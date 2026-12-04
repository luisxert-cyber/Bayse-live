'use client';
import { FormButton } from '@/components/ui/FormButton';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { joinClass } from '@/app/(member)/live/actions';
import { Wordmark } from '@/components/ui/Wordmark';
import { ClassChat } from '@/components/live/ClassChat';
import { REFUSAL_TEXT, HOST_REFUSAL_TEXT, donePath, type ChatMessage, type JoinRefusal, type HostRefusal } from '@/lib/live/session';
import { TRANSLATED_LINES, joiningLines, lineAt } from '@/lib/live/joining-lines';
import { useI18n } from '@/lib/i18n/client';
import { tx } from '@/lib/i18n/translate';
import { holdingText, isHoldingScreen, roomClock, stageSize, wantsEmbeddedView } from '@/lib/live/room';
import { BURST_MAX, QUIET_KEY, REACTIONS, burst, hereLabel, reactionEmoji, type ReactionKind, type RoomState } from '@/lib/live/extras';

/**
 * The live class room, in three parts:
 * - Before class: a lobby with the BAYSE header (logo, class name, countdown), who is teaching, a short
 *   "Get ready" row and one large Enter class button fixed at the bottom.
 * - Going in: a brief BAYSE screen while the video connects, so members never see a raw loading page.
 * - In class: the BAYSE bar (logo, time left, Leave) with the Zoom meeting under it and the BAYSE class chat.
 * Leaving goes to the finish screen (see the room page).
 *
 * The same room is the instructor's room (the `host` prop, see app/(room)/live/host): the lobby says
 * "Start class", joining starts the meeting as its host, the People button and Zoom's host controls stay,
 * the class chat can remove messages, and the bar's button ends the class for everyone.
 *
 * On a laptop or desktop the video sits inside this page (Zoom's Component View), under the BAYSE bar.
 * On phones and tablets Zoom only supports its full-window Client View, so there the member gets the
 * branded "ready" screen and then the class fills the screen. See lib/live/room.ts for the rule.
 *
 * How it loads: the SDK is added to the page in the browser, from Zoom's own servers, only after the member
 * taps Join. It is not part of the Next.js bundle and never runs on the server. Zoom's Client View needs
 * React 18 and brings its own copy, which stays separate from the React 19 this app runs on.
 */

// Zoom Meeting SDK for Web. Update the number to upgrade; Zoom retires old versions on a published schedule.
// https://developers.zoom.us/changelog/meeting-sdk/web/
const SDK_VERSION = '6.10.0';
const SDK_BASE = `https://source.zoom.us/${SDK_VERSION}/lib`;
const SDK_VENDOR = [
  `${SDK_BASE}/vendor/react.min.js`,
  `${SDK_BASE}/vendor/react-dom.min.js`,
  `${SDK_BASE}/vendor/redux.min.js`,
  `${SDK_BASE}/vendor/redux-thunk.min.js`,
  `${SDK_BASE}/vendor/react-redux.min.js`,
  `${SDK_BASE}/vendor/lodash.min.js`,
];
const SDK_CLIENT_VIEW = `https://source.zoom.us/zoom-meeting-${SDK_VERSION}.min.js`;
const SDK_COMPONENT_VIEW = `https://source.zoom.us/zoom-meeting-embedded-${SDK_VERSION}.min.js`;

type ZoomError = { errorCode?: number; errorMessage?: string; method?: string; result?: unknown; reason?: string; type?: string } | undefined;
type JoinData = { signature: string; sdkKey: string; meetingNumber: string; passWord: string; userName: string; zak?: string };
type ZoomMtgApi = {
  setZoomJSLib: (path: string, dir: string) => void;
  preLoadWasm: () => void;
  prepareWebSDK: () => void;
  init: (o: { leaveUrl: string; isSupportChat?: boolean; patchJsMedia?: boolean; leaveOnPageUnload?: boolean; disableInvite?: boolean; disableRecord?: boolean; success: () => void; error: (e: ZoomError) => void }) => void;
  join: (o: JoinData & { success: () => void; error: (e: ZoomError) => void }) => void;
  endMeeting?: (o: Record<string, never>) => void;
};
// Component View: the meeting renders inside an element of ours. Promise-based, and the passcode is `password`.
type ZoomEmbeddedClient = {
  init: (o: {
    zoomAppRoot: HTMLElement; language: string; patchJsMedia?: boolean; leaveOnPageUnload?: boolean; isSupportChat?: boolean;
    customize?: { video?: { isResizable?: boolean; viewSizes?: { default?: { width: number; height: number } }; popper?: { disableDraggable?: boolean } } };
  }) => Promise<unknown>;
  join: (o: Omit<JoinData, 'passWord'> & { password: string }) => Promise<unknown>;
  leaveMeeting: () => Promise<unknown> | void;
  endMeeting?: () => Promise<unknown> | void;
  on: (event: string, handler: (payload: { state?: string } | undefined) => void) => void;
};
declare global { interface Window { ZoomMtg?: ZoomMtgApi; ZoomMtgEmbedded?: { createClient: () => ZoomEmbeddedClient } } }

type Problem = { title: string; body: string; detail?: string; retry: boolean; reason: string; app: boolean; href?: string; hrefLabel?: string };
type Phase = 'ready' | 'checking' | 'loading' | 'connecting' | 'in' | 'problem';

/** Space the class chat takes beside the video on a laptop. */
const CHAT_WIDTH = 320;
/** How long a new message shows over the video on a phone while the chat is shut. */
const CHAT_PEEK_MS = 7000;
/** How far the phone chat sheet has to be pulled down before letting go shuts it. */
const CHAT_PULL_TO_CLOSE = 60;
/** How long a shout-out from BAYSE stays over the video. */
const SHOUT_MS = 6000;
/** How long a reaction takes to float up and fade (matches live-room-float in globals.css). */
const FLOAT_MS = 2300;

type Floater = { id: number; kind: ReactionKind; drift: number; delay: number };
/** If the video has not said it is ready by now, show it anyway: it may be waiting on the member. */
const REVEAL_AFTER_MS = 8000;
/** How often we look at what the video's own screen says (see isHoldingScreen). */
const HOLDING_CHECK_MS = 500;

// Members do not need the list of who else is in the class. Zoom has no setting to remove its People button
// (its own advice is to hide it with CSS), so these rules hide it in both views. Zoom can rename its buttons
// in a new SDK version: check this still works whenever SDK_VERSION changes.
const HIDE_PEOPLE_CSS = `
  #zmmtg-root button[aria-label*="participants list" i],
  [data-live-stage] button[title="Participants" i],
  [data-live-stage] button[aria-label*="participants" i] { display: none !important; }
`;

/** Adds one script and waits for it. Scripts run in order, each after the one before. */
function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-zoom-sdk="${src}"]`);
    if (existing?.dataset.loaded === '1') return resolve();
    existing?.remove(); // a half-loaded or failed copy from an earlier try
    const el = document.createElement('script');
    el.src = src;
    el.async = false;
    el.dataset.zoomSdk = src;
    el.onload = () => { el.dataset.loaded = '1'; resolve(); };
    el.onerror = () => { el.remove(); reject(new Error('sdk-load')); };
    document.head.appendChild(el);
  });
}

const zoomRoot = () => document.getElementById('zmmtg-root');
const showZoom = (on: boolean) => { const r = zoomRoot(); if (r) r.style.display = on ? 'block' : 'none'; };

/** Zoom's own reason, in plain words, for the failures members are most likely to meet. */
function zoomProblem(e: ZoomError): Problem {
  const code = e?.errorCode;
  const detail = code ? ` (code ${code})` : '';
  if (code === 3008) return { title: tx('Your instructor has not opened the room yet'), body: tx('Give it a moment, then tap Try again.'), retry: true, app: false, reason: `zoom-${code}` };
  return {
    title: tx('We could not connect you to the class'),
    body: tx('Check your connection and tap Try again. If it keeps happening, open the class another way.'), detail,
    retry: true, app: true, reason: `zoom-${code ?? 'unknown'}`,
  };
}

const REFUSAL_LINK: Partial<Record<JoinRefusal, { href: string; label: string }>> = {
  signed_out: { href: '/sign-in?next=/live', label: tx('Sign in') },
  no_account: { href: '/start/account', label: tx('Finish my account') },
  device_limit: { href: '/devices', label: tx('Manage devices') },
  health_check: { href: '/you/health?next=/live', label: tx('Complete health check') },
  not_entitled: { href: '/join', label: tx('See membership') },
  not_booked: { href: '/live', label: tx('Book on the Live tab') },
};

/** The start time as each language writes it: "7pm" in English, "19:00" elsewhere. Always UK time. */
const clock = (ms: number, locale = 'en') => locale === 'en'
  ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms)).replace(':00', '').replace(' ', '')
  : new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));

const GET_READY = [tx('Mat'), tx('Water'), tx('Grip socks')];
/** How long a joining step shows before the next one in the same stage ticks. */
const STEP_NUDGE_MS = 1400;
const HOST_READY = [tx('Camera on'), tx('Microphone on'), tx('Space clear')];

/** A small line drawing for each "Get ready" item, so the row reads as a checklist and not as buttons. */
const READY_ICON: Record<string, ReactNode> = {
  Mat: <><path d="M3 10h14M3 16h14M3 10v6" /><circle cx="17" cy="13" r="3" /></>,
  Water: <><path d="M10 3h4v3l2 3v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9l2-3z" /><path d="M8 13h8" /></>,
  'Grip socks': <><path d="M9 3h6v9l-4.5 4.5a3.2 3.2 0 0 1-4.5-4.5L9 9z" /><path d="M9 6h6" /></>,
  'Camera on': <><rect x="3" y="7" width="12" height="10" rx="2" /><path d="m15 11 6-3v8l-6-3" /></>,
  'Microphone on': <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  'Space clear': <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
};

/** Where the instructor's room sits, and what it needs that the member's room does not. */
export type HostMode = { backHref: string; zoomUrl: string | null; chatOnlyHref: string };

type Instructor = { name: string; photo: string | null };

export function LiveRoom({ session, classId, classDate, name, minutes, startsAt, serverNow, instructor, classType = null, host = null }: { classType?: string | null; session: string; classId: string; classDate: string; name: string; minutes: number; startsAt: number; serverNow: number; instructor: Instructor | null; host?: HostMode | null }) {
  const { t, locale } = useI18n();
  const [phase, setPhase] = useState<Phase>('ready');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [now, setNow] = useState(serverNow);
  // Decided in the browser once the page is showing: the video inside this page, or Zoom's full-window view.
  const [embedded, setEmbedded] = useState(false);
  // The BAYSE class chat is used when the server has it; otherwise the video's own chat stays on.
  const [chatOn, setChatOn] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  // Phones, chat shut: how many messages have come in since, and the newest one to show over the video.
  const [unread, setUnread] = useState(0);
  const [peek, setPeek] = useState<ChatMessage | null>(null);
  // Phones: how far the chat sheet is being pulled down by its handle (null when it is not being pulled).
  const [pull, setPull] = useState<number | null>(null);
  const pullFrom = useRef<number | null>(null);
  const chatIsOpen = useRef(false);
  // The room's extras, from the same check as the chat: how many are in, the pinned line, reactions, shout-outs.
  const [room, setRoom] = useState<RoomState | null>(null);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const floaterId = useRef(0);
  const [shout, setShout] = useState<{ id: string; body: string } | null>(null);
  const shoutSeen = useRef<string | null>(null);
  const pinSeen = useRef<string | null>(null);
  // A member's own choice, kept on their device: nothing pops up over the video.
  const [quiet, setQuiet] = useState(false);
  const isQuiet = useRef(false);
  // The BAYSE screen shown while the video connects. It stays a moment after, then fades.
  const [veil, setVeil] = useState(false);
  // True while the video's own screen says "waiting for the host" or similar. The BAYSE waiting screen covers it.
  const [holding, setHolding] = useState(false);
  const [watching, setWatching] = useState(false);
  const busy = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  const client = useRef<ZoomEmbeddedClient | null>(null);
  const clientReady = useRef(false);
  // Members land on the finish screen; an instructor goes back to their classes.
  const leftUrl = host ? host.backHref : donePath(session);
  const homeUrl = host ? host.backHref : '/today';
  const [ending, setEnding] = useState(false);

  const openChat = useCallback(() => { chatIsOpen.current = true; setChatOpen(true); setUnread(0); setPeek(null); }, []);
  const closeChat = useCallback(() => { chatIsOpen.current = false; setChatOpen(false); setPull(null); pullFrom.current = null; }, []);
  // A message arrived. With the chat shut on a phone, count it on the Chat button; members also see what BAYSE
  // says over the video for a few seconds (the instructor sees what anyone says).
  const isHost = !!host;
  const onChatNew = useCallback((latest: ChatMessage, count: number) => {
    if (chatIsOpen.current) return;
    setUnread((n) => n + count);
    if ((isHost || latest.from_bayse) && !isQuiet.current) setPeek(latest);
  }, [isHost]);
  useEffect(() => {
    if (!peek) return;
    const id = setTimeout(() => setPeek(null), CHAT_PEEK_MS);
    return () => clearTimeout(id);
  }, [peek]);

  useEffect(() => {
    try { const off = window.localStorage.getItem(QUIET_KEY) === '1'; isQuiet.current = off; setQuiet(off); } catch { /* private browsing: pop-ups stay on */ }
  }, []);
  const toggleQuiet = useCallback(() => {
    const off = !isQuiet.current;
    isQuiet.current = off;
    setQuiet(off);
    if (off) { setPeek(null); setShout(null); setFloaters([]); }
    try { window.localStorage.setItem(QUIET_KEY, off ? '1' : '0'); } catch { /* not remembered, still applies now */ }
  }, []);

  // Reactions float up the side of the video and remove themselves.
  const float = useCallback((kinds: ReactionKind[]) => {
    if (!kinds.length) return;
    const added = kinds.map((kind, i) => ({ id: ++floaterId.current, kind, drift: Math.round(Math.random() * 44 - 22), delay: i * 110 }));
    setFloaters((f) => [...f, ...added].slice(-BURST_MAX * 3));
    const ids = new Set(added.map((a) => a.id));
    setTimeout(() => setFloaters((f) => f.filter((x) => !ids.has(x.id))), FLOAT_MS + kinds.length * 110);
  }, []);
  const react = useCallback((kind: ReactionKind) => {
    float([kind]); // straight away, so the tap feels instant; everyone else sees it on their next check
    void fetch('/api/live/room', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session, action: 'react', kind }), credentials: 'same-origin' }).catch(() => undefined);
  }, [float, session]);

  const onRoom = useCallback((next: RoomState) => {
    setRoom(next);
    const pin = next.pin;
    const newPin = pin !== pinSeen.current;
    pinSeen.current = pin;
    const newShout = next.shout && next.shout.id !== shoutSeen.current ? next.shout : null;
    if (next.shout) shoutSeen.current = next.shout.id;
    if (isQuiet.current) return;
    float(burst(next.reactions));
    if (newShout) setShout(newShout);
    // A freshly pinned line is shown over the video too, for members who have the chat shut.
    if (newPin && pin && !chatIsOpen.current) setPeek({ id: `pin-${next.now}`, body: pin, from_bayse: true, author: 'BAYSE · pinned', mine: false, created_at: next.now });
  }, [float]);
  useEffect(() => {
    if (!shout) return;
    const id = setTimeout(() => setShout(null), SHOUT_MS);
    return () => clearTimeout(id);
  }, [shout]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    setNow(Date.now());
    setEmbedded(wantsEmbeddedView(window.innerWidth, window.matchMedia('(pointer: fine)').matches));
    return () => clearInterval(id);
  }, []);

  // Leaving the page by any route also leaves the class.
  useEffect(() => {
    const held = client;
    return () => { try { void held.current?.leaveMeeting(); } catch { /* already out */ } };
  }, []);

  // From the moment the member taps Enter class, keep an eye on what the video's own screen says. If the
  // instructor has not started yet (or members are being let in), that screen is the video provider's, with
  // its branding, so ours stays on top until the class is really showing.
  useEffect(() => {
    if (!watching) return;
    const check = () => {
      const el = embedded ? stage.current : zoomRoot();
      setHolding(isHoldingScreen(el?.textContent));
    };
    check();
    const id = setInterval(check, HOLDING_CHECK_MS);
    return () => clearInterval(id);
  }, [watching, embedded]);

  // Members see five joining steps over three real stages, so two of the stages tick a second step after a moment.
  const [nudge, setNudge] = useState(0);
  useEffect(() => {
    setNudge(0);
    if (phase !== 'loading' && phase !== 'connecting') return;
    const id = setTimeout(() => setNudge(1), STEP_NUDGE_MS);
    return () => clearTimeout(id);
  }, [phase]);

  // Once in, the connecting screen fades away.
  useEffect(() => {
    if (phase !== 'in' || !veil) return;
    const id = setTimeout(() => setVeil(false), 900);
    return () => clearTimeout(id);
  }, [phase, veil]);

  const fail = useCallback((p: Problem) => {
    showZoom(false);
    busy.current = false;
    setVeil(false);
    setWatching(false);
    setHolding(false);
    setProblem(p);
    setPhase('problem');
  }, []);

  const leave = useCallback(async () => {
    try { await client.current?.leaveMeeting(); } catch { /* already out */ }
    // A full page load on purpose: it clears anything Zoom added to this window.
    window.location.assign(leftUrl);
  }, [leftUrl]);

  // Leaving before the class has opened: back to the member's home, not the finish screen.
  const leaveWaiting = useCallback(async () => {
    try { await client.current?.leaveMeeting(); } catch { /* never got in */ }
    // A full page load on purpose: it also drops the connection that was waiting for the class to open.
    window.location.assign(homeUrl);
  }, [homeUrl]);

  // The instructor ending the class: it ends for everyone, then back to their classes.
  const endClass = useCallback(async () => {
    try {
      if (client.current?.endMeeting) await client.current.endMeeting();
      else if (window.ZoomMtg?.endMeeting) { window.ZoomMtg.endMeeting({}); await new Promise((r) => setTimeout(r, 1200)); }
      else await client.current?.leaveMeeting();
    } catch { /* already closed */ }
    window.location.assign(leftUrl);
  }, [leftUrl]);

  const join = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setProblem(null);
    setVeil(true);

    // 1. Ask the Club for permission to join. It checks sign-in, membership and the booking, then signs a token.
    setPhase('checking');
    let data: JoinData;
    try {
      const res = await fetch(host ? '/api/live/host' : '/api/live/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session }),
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const json = (await res.json().catch(() => null)) as ({ ok?: boolean; reason?: JoinRefusal } & Partial<JoinData>) | null;
      if (host && (!res.ok || !json?.ok || !json.signature || !json.meetingNumber || !json.sdkKey || typeof json.zak !== 'string' || !json.zak)) {
        const said = json?.reason as string | undefined;
        const reason: HostRefusal = said && said in HOST_REFUSAL_TEXT ? (said as HostRefusal) : 'unavailable';
        const again = reason === 'unavailable' || reason === 'no_meeting' || reason === 'not_open';
        return fail({ ...HOST_REFUSAL_TEXT[reason], retry: again, app: again, reason, ...(reason === 'signed_out' ? { href: '/staff', hrefLabel: tx('Sign in') } : {}) });
      }
      if (!res.ok || !json?.ok || !json.signature || !json.meetingNumber || !json.sdkKey) {
        const reason: JoinRefusal = json?.reason && json.reason in REFUSAL_TEXT ? json.reason : 'unavailable';
        const link = REFUSAL_LINK[reason];
        return fail({ ...REFUSAL_TEXT[reason], retry: reason === 'unavailable' || reason === 'no_meeting' || reason === 'not_open', app: reason === 'unavailable', reason, href: link?.href, hrefLabel: link?.label });
      }
      data = {
        signature: json.signature,
        sdkKey: json.sdkKey,
        meetingNumber: json.meetingNumber,
        passWord: json.passWord ?? '',
        userName: json.userName ?? (host ? 'BAYSE' : 'BAYSE member'),
        ...(host ? { zak: json.zak } : {}),
      };
    } catch {
      return fail({ title: tx('You seem to be offline'), body: tx('We could not reach the Club. Check your connection and tap Try again.'), retry: true, app: !!host, reason: 'network' });
    }

    // Is the BAYSE class chat there for this class? If so it replaces the video's own chat; if not, that one stays.
    const ownChat = await fetch(`/api/live/chat?session=${encodeURIComponent(session)}`, { cache: 'no-store', credentials: 'same-origin' }).then((r) => r.ok).catch(() => false);
    setChatOn(ownChat);

    // 2. Load Zoom in the browser: the shared parts, then the view this screen uses.
    const root = stage.current;
    const inPage = embedded && !!root;
    setPhase('loading');
    try {
      for (const src of [...SDK_VENDOR, inPage ? SDK_COMPONENT_VIEW : SDK_CLIENT_VIEW]) await loadScript(src);
      if (inPage ? !window.ZoomMtgEmbedded : !window.ZoomMtg) throw new Error('sdk-missing');
    } catch {
      return fail({ title: tx('The class did not load'), body: tx('Your connection, or a content blocker, stopped the class from loading. Tap Try again, or open the class another way.'), retry: true, app: true, reason: 'sdk-load' });
    }

    // 3a. Laptop or desktop: open the meeting inside this page.
    setPhase('connecting');
    // Members may be held outside until the class starts. The instructor is the one who starts it.
    if (!host) setWatching(true);
    if (inPage && root && window.ZoomMtgEmbedded) {
      try {
        const zoom = client.current ?? window.ZoomMtgEmbedded.createClient();
        client.current = zoom;
        if (!clientReady.current) {
          await zoom.init({
            zoomAppRoot: root,
            language: 'en-US',
            patchJsMedia: true,
            leaveOnPageUnload: true,
            ...(ownChat ? { isSupportChat: false } : {}),
            // The chat sits beside the video, so leave room for it.
            customize: { video: { isResizable: false, viewSizes: { default: stageSize(root.clientWidth - (ownChat ? CHAT_WIDTH : 0), root.clientHeight) }, popper: { disableDraggable: true } } },
          });
          // The instructor ending the class, or the member leaving from Zoom's own button, goes to the finish screen.
          zoom.on('connection-change', (payload) => { if (payload?.state === 'Closed') window.location.assign(leftUrl); });
          clientReady.current = true;
        }
        const { passWord: password, ...joinOptions } = data;
        await zoom.join({ ...joinOptions, password });
        busy.current = false;
        setPhase('in');
      } catch (e) {
        const known = typeof e === 'object' && e !== null && 'errorCode' in e;
        fail(known ? zoomProblem(e as ZoomError) : { title: tx('This browser could not open the class'), body: tx('Try the latest Chrome, Edge or Safari, or open the class another way.'), retry: true, app: true, reason: 'sdk-init' });
      }
      return;
    }

    // 3b. Phone or tablet: Zoom's full-window view. It stays hidden behind the BAYSE screen until it is in.
    const ZoomMtg = window.ZoomMtg;
    if (!ZoomMtg) return fail({ title: tx('The class did not load'), body: tx('Tap Try again, or open the class another way.'), retry: true, app: true, reason: 'sdk-missing' });
    try {
      let shown = false;
      // Check the holding screen right now too, so the provider's own waiting screen never flashes up first.
      const reveal = () => { if (shown) return; shown = true; busy.current = false; setHolding(isHoldingScreen(zoomRoot()?.textContent)); showZoom(true); setPhase('in'); };
      // Zoom may be waiting on the member (a permission prompt, or the instructor letting people in): do not hide that for long.
      const fallback = setTimeout(reveal, REVEAL_AFTER_MS);
      const stop = (e: ZoomError) => { clearTimeout(fallback); if (!shown) fail(zoomProblem(e)); };
      ZoomMtg.setZoomJSLib(SDK_BASE, '/av');
      ZoomMtg.preLoadWasm();
      ZoomMtg.prepareWebSDK();
      ZoomMtg.init({
        leaveUrl: `${window.location.origin}${leftUrl}`,
        isSupportChat: !ownChat,
        patchJsMedia: true,
        leaveOnPageUnload: true,
        disableInvite: true,
        disableRecord: !host,
        success: () => {
          ZoomMtg.join({
            ...data,
            success: () => { clearTimeout(fallback); reveal(); },
            error: stop,
          });
        },
        error: stop,
      });
    } catch {
      fail({ title: tx('This browser could not open the class'), body: tx('Try the latest Safari or Chrome, or open the class another way.'), retry: true, app: true, reason: 'sdk-init' });
    }
  }, [session, fail, embedded, leftUrl, host]);

  const working = phase === 'checking' || phase === 'loading' || phase === 'connecting';
  const endsAt = startsAt + minutes * 60_000;
  const time = roomClock(now, startsAt, endsAt);
  const ended = time.phase === 'finished';
  const inClass = phase === 'in';
  const blush = 'rgb(var(--blush))';
  // Colours here are set on the elements themselves: once the video has loaded, its own stylesheet is on the
  // page too and was turning our grey text almost black.
  const ink = { color: 'rgb(var(--ink))' };
  const muted = { color: 'rgb(var(--muted))' };

  // One clean header. Before class: logo, class name, countdown. In class: logo, live, time left, Chat (phones), Leave.
  // A div, not a header element: framed previews hide page headers.
  const bar = (
    <div className="flex h-[56px] shrink-0 items-center gap-3 border-b border-stone px-4 sm:gap-4 sm:px-6" data-live-bar>
      <Wordmark className="h-4 sm:h-5" />
      {inClass ? (
        <p className="min-w-0 flex-1 truncate text-[11px] font-bold uppercase tracking-[0.12em]" style={muted}>
          {time.phase === 'on' && <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ background: blush }} aria-hidden />}
          {/* Short on purpose: on a phone the bar also holds the clock, Chat and Leave. */}
          {ended ? t('Finished') : t('Live')}
        </p>
      ) : (
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</p>
      )}
      {!ended && (
        <div className="shrink-0 text-right" role="timer" aria-label={`${t(time.label)} ${time.value}`} data-live-clock={time.phase}>
          <p className="text-[10px] font-bold uppercase tracking-[0.12em]" style={muted}>{t(time.label)}</p>
          <p className="text-lg font-semibold leading-none tabular-nums" suppressHydrationWarning>{time.value}</p>
        </div>
      )}
      {inClass && chatOn && !embedded && (
        <button type="button" onClick={chatOpen ? closeChat : openChat} aria-expanded={chatOpen} aria-label={unread && !chatOpen ? t('Chat, {n} new', { n: unread }) : t('Chat')} className="relative inline-flex min-h-[36px] shrink-0 items-center px-3 text-xs font-bold uppercase tracking-[0.04em]" style={chatOpen ? { background: blush, color: 'rgb(var(--bg))' } : { border: '1px solid rgb(var(--stone))', color: 'rgb(var(--ink))' }} data-chat-toggle>
          {t('Chat')}
          {unread > 0 && !chatOpen && <span className="live-room-dot absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full" style={{ background: blush }} aria-hidden data-chat-unread />}
        </button>
      )}
      {inClass && !host && <button type="button" onClick={leave} className="inline-flex min-h-[36px] shrink-0 items-center border border-stone px-3 text-xs font-bold uppercase tracking-[0.04em]" style={ink} data-leave-live>{t('Leave')}</button>}
      {inClass && host && !ending && <button type="button" onClick={() => setEnding(true)} className="inline-flex min-h-[36px] shrink-0 items-center border border-stone px-3 text-xs font-bold uppercase tracking-[0.04em]" data-end-live>{t('End class')}</button>}
      {inClass && host && ending && (
        <>
          <button type="button" onClick={endClass} className="inline-flex min-h-[36px] shrink-0 items-center px-3 text-xs font-bold uppercase tracking-[0.04em]" style={{ background: blush, color: 'rgb(var(--bg))' }} data-end-live-confirm>{t('End for everyone')}</button>
          <button type="button" onClick={() => setEnding(false)} className="inline-flex min-h-[36px] shrink-0 items-center px-1 text-xs text-muted underline">{t('Keep going')}</button>
        </>
      )}
    </div>
  );
  // How far through the class we are.
  const progress = <div className="h-0.5 shrink-0 bg-stone" aria-hidden><div className="h-full transition-[width] duration-1000 ease-linear" style={{ width: `${Math.round(time.progress * 1000) / 10}%`, background: blush }} /></div>;

  // The BAYSE screen over the video: brief while it connects, and for as long as the instructor has not opened
  // the room. Members wait here, on our screen, and go straight in when the class starts.
  const wait = holding ? holdingText(time, instructor ? instructor.name.split(' ')[0] : null, t) : null;
  const covered = veil || !!wait;
  const first = instructor ? instructor.name.split(' ')[0] : null;
  // The three things that happen after tapping Enter class, shown as steps so the wait has a visible end.
  const steps = host
    ? [t('Checking your class'), t('Setting up the room'), t('Opening the room')]
    // Members get a lighter touch: the same three stages, said the way a studio would say them.
    : [t('Finding your name on the list'), t('Rolling out your mat'), t('Filling your water bottle'), t('Dimming the lights'), first ? t('Saving you a spot near {name}', { name: first }) : t('Saving you the best spot')];
  const stepAt = inClass ? steps.length : host
    ? (phase === 'checking' ? 0 : phase === 'loading' ? 1 : 2)
    : phase === 'checking' ? 0 : phase === 'loading' ? 1 + nudge : 3 + nudge;
  const connecting = covered && (
    <div className={`live-room fixed inset-0 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-700 ${inClass && !wait ? 'pointer-events-none opacity-0' : 'opacity-100'}`} style={{ zIndex: 2147483600, paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)', backgroundImage: 'radial-gradient(90% 55% at 50% 0%, rgb(var(--blush) / 0.12), transparent 70%)' }} role="status" data-live-veil={wait ? 'waiting' : 'connecting'}>
      <Wordmark className="h-9" />
      <div className="mt-6 h-px w-40 overflow-hidden"><div className="live-room-pulse h-full w-full" style={{ background: blush }} /></div>
      {wait ? (
        <>
          <p className="mt-8 text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: blush }}>{t('You are in the right place')}</p>
          <h1 className="mt-3 text-3xl leading-tight tabular-nums" style={ink} suppressHydrationWarning>{wait.title}</h1>
          <p className="mx-auto mt-3 max-w-xs text-base" style={muted}>{wait.body}</p>
          <button type="button" onClick={leaveWaiting} className="mt-10 inline-flex min-h-[44px] items-center px-2 text-sm underline" style={muted} data-leave-waiting>{t('Back to home')}</button>
        </>
      ) : (
        <>
          <h1 className="mt-8 text-2xl leading-tight" style={ink}>{host ? t('Opening your class') : t('Nearly mat time')}</h1>
          <ol className="mt-6 w-full max-w-[300px] space-y-3 text-left">
            {steps.map((label, i) => (
              <li key={label} className="flex items-center gap-3 text-base" style={i <= stepAt ? ink : muted} data-live-step={i < stepAt ? 'done' : i === stepAt ? 'now' : 'next'}>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${i === stepAt ? 'live-room-dot' : ''}`} style={i < stepAt ? { background: blush } : { border: `1.5px solid ${i === stepAt ? blush : 'rgb(var(--stone))'}` }} aria-hidden>
                  {i < stepAt && <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="rgb(var(--bg))" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>}
                </span>
                {label}
              </li>
            ))}
          </ol>
          <p className="mx-auto mt-8 max-w-[260px] text-sm" style={muted} suppressHydrationWarning>{host ? t('This only takes a few seconds.') : locale === 'en' ? lineAt(joiningLines(classType), now) : t(lineAt(TRANSLATED_LINES, now))}</p>
        </>
      )}
    </div>
  );

  // Over the video in class: how many are in, a shout-out from BAYSE, and the reactions. On a phone these are
  // pinned to the window (Zoom fills it); on a laptop they sit over the stage. Switched off by "Pop-ups off",
  // apart from the count, which stays put and is small.
  const here = room ? hereLabel(room.here, !!host, t) : null;
  const extras = (pin: 'window' | 'stage') => {
    const at = pin === 'window' ? 'fixed' : 'absolute';
    const z = pin === 'window' ? 2147483040 : 1000;
    const top = pin === 'window' ? 'calc(var(--live-bar) + 10px)' : '10px';
    const bottom = pin === 'window' ? 'calc(env(safe-area-inset-bottom) + 104px)' : '20px';
    return (
      <>
        {here && (
          <p className={`live-room ${at} left-3 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em]`} style={{ zIndex: z, top, background: 'rgb(var(--bg) / 0.82)', color: 'rgb(var(--ink))', pointerEvents: 'none' }} data-live-here>
            <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ background: blush }} aria-hidden />{here}
          </p>
        )}
        {shout && !quiet && (
          <div className={`live-room ${at} inset-x-0 flex justify-center px-4`} style={{ background: 'transparent', zIndex: z + 1, top: pin === 'window' ? 'calc(var(--live-bar) + 46px)' : '46px', pointerEvents: 'none' }} role="status" data-live-shout>
            <div className="live-room-rise max-w-md rounded-2xl px-5 py-3 text-center" style={{ background: blush, color: 'rgb(var(--bg))', boxShadow: '0 10px 34px rgb(0 0 0 / 0.5)' }}>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: 'rgb(var(--bg) / 0.7)' }}>{t('From BAYSE')}</p>
              <p className="mt-0.5 break-words text-lg font-semibold leading-snug" style={{ color: 'rgb(var(--bg))' }}>{shout.body}</p>
            </div>
          </div>
        )}
        {!quiet && (
          <div className={`live-room ${at} right-2 flex flex-col items-center gap-2`} style={{ background: 'transparent', zIndex: z, bottom }} data-live-reactions>
            <div className="pointer-events-none absolute bottom-full right-0 h-0 w-11" aria-hidden>
              {floaters.map((f) => (
                <span key={f.id} className="live-room-float absolute bottom-0 left-1/2 text-2xl" style={{ '--drift': `${f.drift}px`, animationDelay: `${f.delay}ms` } as CSSProperties}>{reactionEmoji(f.kind)}</span>
              ))}
            </div>
            {REACTIONS.map((r) => (
              <button key={r.kind} type="button" onClick={() => react(r.kind)} aria-label={t(r.label)} className="flex h-11 w-11 items-center justify-center rounded-full text-xl active:scale-90" style={{ background: 'rgb(var(--bg) / 0.78)', border: '1px solid rgb(var(--stone))', transition: 'transform 120ms' }} data-react={r.kind}>
                <span aria-hidden>{r.emoji}</span>
              </button>
            ))}
          </div>
        )}
      </>
    );
  };

  // Before class: the lobby, with one large button fixed at the bottom, in easy reach of a thumb.
  const lobby = (
    <div className="flex h-full min-h-0 flex-col" style={{ backgroundImage: 'radial-gradient(90% 45% at 50% 0%, rgb(var(--blush) / 0.12), transparent 70%)' }} data-live-lobby>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Centred in the space above the button, so a tall phone does not leave a blank gap under the content. */}
        <div className="mx-auto flex min-h-full w-full max-w-xl flex-col justify-center px-6 py-8 sm:py-14">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: blush }}>
            {time.phase === 'on' && <span className="live-room-dot inline-block h-2 w-2 rounded-full" style={{ background: blush }} aria-hidden />}
            {host ? t('You are teaching') : time.phase === 'on' ? t('Live now') : t('Live class')} · {t('{n} min', { n: minutes })}
          </p>
          {ended ? (
            <h1 className="mt-4 text-4xl leading-tight">{t('This class has finished')}</h1>
          ) : time.phase === 'on' ? (
            <h1 className="mt-4 text-5xl leading-[1.05]">{host ? t('Your class should be live') : t('Your class is live')}</h1>
          ) : (
            <h1 className="mt-4 text-4xl leading-[1.1]">{t('Your class starts in')}<span className="block text-6xl tabular-nums sm:text-7xl" style={{ color: blush }} suppressHydrationWarning>{time.value}</span></h1>
          )}
          {/* The class name is already in the header, so this line says something new. */}
          {!ended && (
            <p className="mt-4 text-lg text-muted" suppressHydrationWarning>
              {time.phase === 'on'
                ? (host ? t('Started at {time}. Members may already be waiting.', { time: clock(startsAt, locale) }) : t('Started at {time}. Come straight in, there is plenty of class left.', { time: clock(startsAt, locale) }))
                : `${first && !host ? t('{time} today with {name}.', { time: clock(startsAt, locale), name: first }) : t('{time} today.', { time: clock(startsAt, locale) })} ${host ? t('You can open the room now.') : t('The room is open, so come in and settle.')}`}
            </p>
          )}

          {instructor && (
            <div className="mt-8 flex items-center gap-4 border border-stone p-4" data-live-instructor>
              {instructor.photo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={instructor.photo} alt="" className="h-16 w-16 rounded-full object-cover" />
                : <span className="flex h-16 w-16 items-center justify-center rounded-full bg-surface text-2xl font-semibold" aria-hidden>{instructor.name[0]}</span>}
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{t('Your instructor')}</p>
                <p className="text-lg font-semibold">{instructor.name}</p>
              </div>
            </div>
          )}

          {!ended && (
            <div className="mt-10">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{host ? t('Before you start') : t('Get ready')}</p>
              <ul className="mt-4 grid grid-cols-3 gap-3">
                {(host ? HOST_READY : GET_READY).map((item) => (
                  <li key={item} className="flex flex-col items-center gap-3 border border-stone px-2 py-5 text-center text-sm font-semibold">
                    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke={blush} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{READY_ICON[item]}</svg>
                    {t(item)}
                  </li>
                ))}
              </ul>
              {host ? (
                <>
                  <p className="mt-5 text-sm text-muted">{t('Starting opens the room for members and lets in anyone already waiting. Allow your camera and microphone when asked. Members join muted and you can see who is in from People.')}</p>
                  <p className="mt-2 text-sm text-muted">{t('The class chat sits beside the video (the Chat button on a phone). Your messages show as BAYSE and you can remove any message. From there you can also send one-tap quick replies, a shout-out that shows over everyone’s video, and pin a line to the top.')}</p>
                </>
              ) : (
                <dl className="mt-8 divide-y divide-stone border-y border-stone text-base">
                  <div className="flex items-baseline justify-between gap-4 py-3.5"><dt className="font-semibold">{t('Camera')}</dt><dd className="text-right text-muted">{t('Your choice. On for pointers.')}</dd></div>
                  <div className="flex items-baseline justify-between gap-4 py-3.5"><dt className="font-semibold">{t('Microphone')}</dt><dd className="text-right text-muted">{t('Muted for everyone.')}</dd></div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="font-semibold">{t('Pop-ups')}<span className="block text-sm font-normal text-muted">{t('Reactions and messages over the video.')}</span></dt>
                    <dd><button type="button" onClick={toggleQuiet} aria-pressed={!quiet} className="min-h-[40px] min-w-[64px] rounded-full px-4 text-xs font-bold uppercase tracking-[0.06em]" style={quiet ? { border: '1px solid rgb(var(--stone))', color: 'rgb(var(--muted))' } : { background: blush, color: 'rgb(var(--bg))' }} data-quiet-lobby={quiet ? 'off' : 'on'}>{quiet ? t('Off') : t('On')}</button></dd>
                  </div>
                </dl>
              )}
            </div>
          )}

          {problem && (
            <div role="alert" className="mt-8 bg-surface p-5" style={{ borderLeft: `2px solid ${blush}` }}>
              <p className="font-semibold">{t(problem.title)}</p>
              <p className="mt-1 text-sm text-muted">{t(problem.body)}{problem.detail ?? ''}</p>
              {problem.app && host?.zoomUrl && (
                <a href={host.zoomUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm underline">{t('Open the class in Zoom instead')}</a>
              )}
              {problem.app && !host && !ended && (
                // The way members joined before: the Club hands over the class link under the same rules.
                <form action={joinClass} className="mt-3">
                  <input type="hidden" name="class_id" value={classId} />
                  <input type="hidden" name="class_date" value={classDate} />
                  <FormButton className="text-sm underline">{t('Open the class another way')}</FormButton>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-stone bg-bg px-5 pt-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto w-full max-w-xl">
          {problem?.href ? (
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a href={problem.href} className="flex min-h-[60px] w-full items-center justify-center text-base font-bold uppercase tracking-[0.06em]" style={{ background: blush, color: 'rgb(var(--bg))' }}>{problem.hrefLabel ? t(problem.hrefLabel) : ''}</a>
          ) : (!problem || problem.retry) && (host ? now < endsAt + 15 * 60_000 : !ended) ? (
            <button type="button" onClick={join} disabled={working} className="flex min-h-[60px] w-full items-center justify-center text-base font-bold uppercase tracking-[0.06em] disabled:opacity-60" style={{ background: blush, color: 'rgb(var(--bg))' }} data-join-live>
              {host ? (working ? t('Starting…') : problem ? t('Try again') : t('Start class')) : working ? t('Entering…') : problem ? t('Try again') : t('Enter class')}
            </button>
          ) : null}
          {/* A plain link on purpose: a full page load clears anything Zoom added to this window. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href={homeUrl} className="block py-3 text-center text-sm text-muted underline">{host ? t('Back to my classes') : t('Back to home')}</a>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          {host && <a href={host.chatOnlyHref} className="block pb-3 text-center text-sm text-muted underline">{t('Class chat only')}</a>}
        </div>
      </div>
    </div>
  );

  // Phone or tablet, in the class: Zoom's full-window view, moved down so the BAYSE bar stays on top of it.
  // Zoom draws into #zmmtg-root, which normally covers the whole window; the rules below start it under the bar.
  // The transform keeps Zoom's own fixed-position parts inside that box instead of sliding under our bar.
  if (inClass && !embedded) {
    return (
      <div data-live-room="in" data-live-view="window">
        {!host && <style>{HIDE_PEOPLE_CSS}</style>}
        <style>{`
          :root { --live-bar: calc(58px + env(safe-area-inset-top)); }
          #zmmtg-root { top: var(--live-bar) !important; height: calc(100% - var(--live-bar)) !important; transform: translateZ(0); overflow: hidden; }
        `}</style>
        <div className="live-room fixed inset-x-0 top-0 flex flex-col" style={{ zIndex: 2147483000, height: 'var(--live-bar)', paddingTop: 'env(safe-area-inset-top)' }}>
          {bar}
          {progress}
        </div>
        {chatOn && (
          <>
            {/* Chat shut: the newest message shows over the video for a few seconds. Tapping it opens the chat. */}
            {peek && !chatOpen && (
              <button type="button" onClick={openChat} className="live-room fixed left-3 flex max-w-[78vw] flex-col items-start rounded-2xl px-3.5 py-2.5 text-left" style={{ zIndex: 2147483050, bottom: 'calc(env(safe-area-inset-bottom) + 96px)', background: 'rgb(var(--surface) / 0.94)', border: '1px solid rgb(var(--blush) / 0.45)', borderBottomLeftRadius: 4, boxShadow: '0 8px 30px rgb(0 0 0 / 0.45)' }} data-chat-peek>
                <span className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: blush }}>{peek.author}</span>
                <span className="mt-0.5 break-words text-[15px] leading-snug" style={{ ...ink, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{peek.body}</span>
              </button>
            )}
            {/* Chat open: tapping the video above the sheet shuts it. */}
            {chatOpen && <button type="button" onClick={closeChat} aria-label={t('Close chat')} className="fixed inset-x-0 bottom-0" style={{ zIndex: 2147483090, top: 'var(--live-bar)', background: 'transparent' }} data-chat-backdrop />}
            {/* The chat sheet. It stays on the page while shut (slid off the bottom) so new messages are still noticed. */}
            <div
              className="live-room fixed inset-x-0 bottom-0 flex flex-col overflow-hidden"
              role="dialog"
              aria-label={t('Class chat')}
              aria-hidden={!chatOpen}
              style={{
                zIndex: 2147483100,
                height: 'min(52dvh, 480px)',
                background: 'rgb(var(--surface))',
                borderRadius: '18px 18px 0 0',
                borderTop: '1px solid rgb(var(--stone))',
                boxShadow: '0 -14px 40px rgb(0 0 0 / 0.5)',
                transform: chatOpen ? `translateY(${pull ?? 0}px)` : 'translateY(105%)',
                visibility: chatOpen ? 'visible' : 'hidden',
                transition: pull === null ? 'transform 260ms cubic-bezier(0.2, 0.8, 0.2, 1), visibility 260ms' : 'none',
              }}
              data-chat-sheet={chatOpen ? 'open' : 'shut'}
            >
              {/* The handle: pull it down, or tap it, to shut the chat. */}
              <div
                className="flex shrink-0 cursor-grab justify-center pb-1.5 pt-2.5"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pullFrom.current = e.clientY; setPull(0); }}
                onPointerMove={(e) => { if (pullFrom.current !== null) setPull(Math.max(0, e.clientY - pullFrom.current)); }}
                onPointerUp={() => { const far = pull ?? 0; pullFrom.current = null; setPull(null); if (far > CHAT_PULL_TO_CLOSE || far < 4) closeChat(); }}
                onPointerCancel={() => { pullFrom.current = null; setPull(null); }}
                data-chat-handle
              >
                <span className="h-1 w-10 rounded-full" style={{ background: 'rgb(var(--muted) / 0.6)' }} aria-hidden />
              </div>
              <ClassChat session={session} canModerate={!!host} open={chatOpen} onNew={onChatNew} onRoom={onRoom} quiet={quiet} onQuiet={host ? undefined : toggleQuiet} onClose={closeChat} className="min-h-0 flex-1" />
            </div>
            {extras('window')}
          </>
        )}
        {connecting}
      </div>
    );
  }

  return (
    <main className="live-room flex h-dvh min-h-dvh flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }} data-live-room={phase} data-live-view={embedded ? 'page' : 'window'} data-reason={problem?.reason}>
      {!host && <style>{HIDE_PEOPLE_CSS}</style>}
      {bar}
      {progress}

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          {/* The stage. On a laptop or desktop Zoom draws the class in here; our React never puts anything inside it. */}
          <div ref={stage} className={`absolute inset-0 items-center justify-center overflow-auto ${embedded ? 'flex' : 'hidden'}`} data-live-stage />
          {!inClass && <div className="absolute inset-0 bg-bg">{lobby}</div>}
          {inClass && embedded && chatOn && extras('stage')}
        </div>
        {inClass && embedded && chatOn && (
          <aside className="flex shrink-0 flex-col border-l border-stone" style={{ width: CHAT_WIDTH }}>
            <ClassChat session={session} canModerate={!!host} onRoom={onRoom} quiet={quiet} onQuiet={host ? undefined : toggleQuiet} className="flex-1" />
          </aside>
        )}
      </div>
      {connecting}
    </main>
  );
}
