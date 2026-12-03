'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { joinClass } from '@/app/(member)/live/actions';
import { Wordmark } from '@/components/ui/Wordmark';
import { REFUSAL_TEXT, type JoinRefusal } from '@/lib/live/session';
import { roomClock, stageSize, wantsEmbeddedView } from '@/lib/live/room';

/**
 * The live class room: a BAYSE page with the class name, a live clock and the Zoom meeting.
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
type ZoomMtgApi = {
  setZoomJSLib: (path: string, dir: string) => void;
  preLoadWasm: () => void;
  prepareWebSDK: () => void;
  init: (o: { leaveUrl: string; patchJsMedia?: boolean; leaveOnPageUnload?: boolean; disableInvite?: boolean; disableRecord?: boolean; success: () => void; error: (e: ZoomError) => void }) => void;
  join: (o: { signature: string; sdkKey: string; meetingNumber: string; passWord: string; userName: string; success: () => void; error: (e: ZoomError) => void }) => void;
};
// Component View: the meeting renders inside an element of ours. Promise-based, and the passcode is `password`.
type ZoomEmbeddedClient = {
  init: (o: {
    zoomAppRoot: HTMLElement; language: string; patchJsMedia?: boolean; leaveOnPageUnload?: boolean;
    customize?: { video?: { isResizable?: boolean; viewSizes?: { default?: { width: number; height: number } }; popper?: { disableDraggable?: boolean } } };
  }) => Promise<unknown>;
  join: (o: { signature: string; sdkKey: string; meetingNumber: string; password: string; userName: string }) => Promise<unknown>;
  leaveMeeting: () => Promise<unknown> | void;
  on: (event: string, handler: (payload: { state?: string } | undefined) => void) => void;
};
declare global { interface Window { ZoomMtg?: ZoomMtgApi; ZoomMtgEmbedded?: { createClient: () => ZoomEmbeddedClient } } }

type JoinData = { signature: string; sdkKey: string; meetingNumber: string; passWord: string; userName: string };
type Problem = { title: string; body: string; retry: boolean; reason: string; app: boolean; href?: string; hrefLabel?: string };
type Phase = 'ready' | 'checking' | 'loading' | 'connecting' | 'in' | 'problem';

const LEFT_URL = '/live?ok=left';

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
  if (code === 3008) return { title: 'Your instructor has not opened the room yet', body: 'Give it a moment, then tap Try again.', retry: true, app: false, reason: `zoom-${code}` };
  return {
    title: 'We could not connect you to the class',
    body: `Check your connection and tap Try again. If it keeps happening, open the class another way.${detail}`,
    retry: true, app: true, reason: `zoom-${code ?? 'unknown'}`,
  };
}

const REFUSAL_LINK: Partial<Record<JoinRefusal, { href: string; label: string }>> = {
  signed_out: { href: '/sign-in?next=/live', label: 'Sign in' },
  no_account: { href: '/start/account', label: 'Finish my account' },
  device_limit: { href: '/devices', label: 'Manage devices' },
  health_check: { href: '/you/health?next=/live', label: 'Complete health check' },
  not_entitled: { href: '/join', label: 'See membership' },
  not_booked: { href: '/live', label: 'Book on the Live tab' },
};

const clock = (ms: number) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms)).replace(':00', '').replace(' ', '');

export function LiveRoom({ session, classId, classDate, name, minutes, startsAt, serverNow }: { session: string; classId: string; classDate: string; name: string; minutes: number; startsAt: number; serverNow: number }) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [now, setNow] = useState(serverNow);
  // Decided in the browser once the page is showing: the video inside this page, or Zoom's full-window view.
  const [embedded, setEmbedded] = useState(false);
  const busy = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  const client = useRef<ZoomEmbeddedClient | null>(null);
  const clientReady = useRef(false);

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

  const fail = useCallback((p: Problem) => {
    showZoom(false);
    busy.current = false;
    setProblem(p);
    setPhase('problem');
  }, []);

  const leave = useCallback(async () => {
    try { await client.current?.leaveMeeting(); } catch { /* already out */ }
    // A full page load on purpose: it clears anything Zoom added to this window.
    window.location.assign(LEFT_URL);
  }, []);

  const join = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setProblem(null);

    // 1. Ask the Club for permission to join. It checks sign-in, membership and the booking, then signs a token.
    setPhase('checking');
    let data: JoinData;
    try {
      const res = await fetch('/api/live/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session }),
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const json = (await res.json().catch(() => null)) as ({ ok?: boolean; reason?: JoinRefusal } & Partial<JoinData>) | null;
      if (!res.ok || !json?.ok || !json.signature || !json.meetingNumber || !json.sdkKey) {
        const reason: JoinRefusal = json?.reason && json.reason in REFUSAL_TEXT ? json.reason : 'unavailable';
        const link = REFUSAL_LINK[reason];
        return fail({ ...REFUSAL_TEXT[reason], retry: reason === 'unavailable' || reason === 'no_meeting' || reason === 'not_open', app: reason === 'unavailable', reason, href: link?.href, hrefLabel: link?.label });
      }
      data = { signature: json.signature, sdkKey: json.sdkKey, meetingNumber: json.meetingNumber, passWord: json.passWord ?? '', userName: json.userName ?? 'BAYSE member' };
    } catch {
      return fail({ title: 'You seem to be offline', body: 'We could not reach the Club. Check your connection and tap Try again.', retry: true, app: false, reason: 'network' });
    }

    // 2. Load Zoom in the browser: the shared parts, then the view this screen uses.
    const root = stage.current;
    const inPage = embedded && !!root;
    setPhase('loading');
    try {
      for (const src of [...SDK_VENDOR, inPage ? SDK_COMPONENT_VIEW : SDK_CLIENT_VIEW]) await loadScript(src);
      if (inPage ? !window.ZoomMtgEmbedded : !window.ZoomMtg) throw new Error('sdk-missing');
    } catch {
      return fail({ title: 'The class did not load', body: 'Your connection, or a content blocker, stopped the class from loading. Tap Try again, or open the class another way.', retry: true, app: true, reason: 'sdk-load' });
    }

    // 3a. Laptop or desktop: open the meeting inside this page, as a participant.
    setPhase('connecting');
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
            customize: { video: { isResizable: false, viewSizes: { default: stageSize(root.clientWidth, root.clientHeight) }, popper: { disableDraggable: true } } },
          });
          // The instructor ending the class, or the member leaving from Zoom's own button, goes back to Live.
          zoom.on('connection-change', (payload) => { if (payload?.state === 'Closed') window.location.assign(LEFT_URL); });
          clientReady.current = true;
        }
        await zoom.join({ signature: data.signature, sdkKey: data.sdkKey, meetingNumber: data.meetingNumber, password: data.passWord, userName: data.userName });
        busy.current = false;
        setPhase('in');
      } catch (e) {
        const known = typeof e === 'object' && e !== null && 'errorCode' in e;
        fail(known ? zoomProblem(e as ZoomError) : { title: 'This browser could not open the class', body: 'Try the latest Chrome, Edge or Safari, or open the class another way.', retry: true, app: true, reason: 'sdk-init' });
      }
      return;
    }

    // 3b. Phone or tablet: Zoom's full-window view.
    const ZoomMtg = window.ZoomMtg;
    if (!ZoomMtg) return fail({ title: 'The class did not load', body: 'Tap Try again, or open the class another way.', retry: true, app: true, reason: 'sdk-missing' });
    try {
      ZoomMtg.setZoomJSLib(SDK_BASE, '/av');
      ZoomMtg.preLoadWasm();
      ZoomMtg.prepareWebSDK();
      showZoom(true);
      ZoomMtg.init({
        leaveUrl: `${window.location.origin}${LEFT_URL}`,
        patchJsMedia: true,
        leaveOnPageUnload: true,
        disableInvite: true,
        disableRecord: true,
        success: () => {
          ZoomMtg.join({
            ...data,
            success: () => { busy.current = false; setPhase('in'); },
            error: (e) => fail(zoomProblem(e)),
          });
        },
        error: (e) => fail(zoomProblem(e)),
      });
    } catch {
      fail({ title: 'This browser could not open the class', body: 'Try the latest Safari or Chrome, or open the class another way.', retry: true, app: true, reason: 'sdk-init' });
    }
  }, [session, fail, embedded]);

  const working = phase === 'checking' || phase === 'loading' || phase === 'connecting';
  const endsAt = startsAt + minutes * 60_000;
  const time = roomClock(now, startsAt, endsAt);
  const ended = time.phase === 'finished';
  const inClass = phase === 'in';
  const status = time.phase === 'on' ? 'On now' : `Starts ${clock(startsAt)} · room open`;
  const button = 'inline-flex min-h-[48px] w-full items-center justify-center border-[1.5px] border-ink px-6 text-[14px] font-bold uppercase tracking-[0.02em] disabled:opacity-50';

  // The BAYSE bar: logo, class, clock. A div, not a header: framed previews hide page headers.
  const bar = (
    <div className="flex h-[52px] shrink-0 items-center gap-3 border-b border-stone px-4 sm:gap-4 sm:px-6" data-live-bar>
      <Wordmark className="h-4 sm:h-5" />
      {/* No class name here: the member knows which class they joined, and it is on the ready card. */}
      <p className="min-w-0 flex-1 truncate text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
        {time.phase === 'on' && <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-clay align-middle" aria-hidden />}
        {ended ? 'Finished' : time.phase === 'on' ? 'Live now' : 'Live class'}
      </p>
      {!ended && (
        <div className="shrink-0 text-right" role="timer" aria-label={`${time.label} ${time.value}`} data-live-clock={time.phase}>
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{time.label}</p>
          <p className="text-lg font-semibold leading-none tabular-nums" suppressHydrationWarning>{time.value}</p>
        </div>
      )}
      {inClass ? (
        <button type="button" onClick={leave} className="inline-flex min-h-[36px] shrink-0 items-center border border-stone px-3 text-xs font-bold uppercase tracking-[0.04em]" data-leave-live>Leave</button>
      ) : (
        // A plain link on purpose: a full page load clears anything Zoom added to this window.
        // eslint-disable-next-line @next/next/no-html-link-for-pages
        <a href="/live" className="hidden shrink-0 text-xs text-muted underline sm:inline">Back to Live</a>
      )}
    </div>
  );
  // How far through the class we are.
  const progress = <div className="h-0.5 shrink-0 bg-stone" aria-hidden><div className="h-full bg-ink transition-[width] duration-1000 ease-linear" style={{ width: `${Math.round(time.progress * 1000) / 10}%` }} /></div>;

  // Phone or tablet, in the class: Zoom's full-window view, moved down so the BAYSE bar stays on top of it.
  // Zoom draws into #zmmtg-root, which normally covers the whole window; the rules below start it under the bar.
  // The transform keeps Zoom's own fixed-position parts inside that box instead of sliding under our bar.
  if (inClass && !embedded) {
    return (
      <div data-live-room="in" data-live-view="window">
        <style>{HIDE_PEOPLE_CSS}</style>
        <style>{`
          :root { --live-bar: calc(54px + env(safe-area-inset-top)); }
          #zmmtg-root { top: var(--live-bar) !important; height: calc(100% - var(--live-bar)) !important; transform: translateZ(0); overflow: hidden; }
        `}</style>
        <div className="warm fixed inset-x-0 top-0 flex flex-col" style={{ zIndex: 2147483000, height: 'var(--live-bar)', paddingTop: 'env(safe-area-inset-top)' }}>
          {bar}
          {progress}
        </div>
      </div>
    );
  }

  return (
    <main className="warm flex h-dvh min-h-dvh flex-col" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }} data-live-room={phase} data-live-view={embedded ? 'page' : 'window'} data-reason={problem?.reason}>
      <style>{HIDE_PEOPLE_CSS}</style>
      {bar}
      {progress}

      <div className="relative min-h-0 flex-1">
        {/* The stage. On a laptop or desktop Zoom draws the class in here; our React never puts anything inside it. */}
        <div ref={stage} className={`absolute inset-0 items-center justify-center overflow-auto ${embedded ? 'flex' : 'hidden'}`} data-live-stage />

        {!inClass && (
          <div className="absolute inset-0 flex items-center justify-center overflow-auto bg-bg p-5">
            <div className="w-full max-w-md border border-stone bg-surface p-6 text-center">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{ended ? 'Finished' : status} · {minutes} min</p>
              <h1 className="mt-2 text-2xl leading-tight">{name}</h1>

              {problem ? (
                <div role="alert" className="mt-4 border border-clay/40 bg-clay/10 p-4 text-left">
                  <p className="font-semibold">{problem.title}</p>
                  <p className="mt-1 text-sm text-muted">{problem.body}</p>
                </div>
              ) : (
                <p className="mt-2 text-muted" aria-live="polite">
                  {phase === 'checking' ? 'Checking your booking…'
                    : phase === 'loading' ? 'Loading the class…'
                    : phase === 'connecting' ? 'Connecting you to your instructor…'
                    : 'Your class opens here, in the Club. Allow your camera and microphone when asked: camera on for pointers, or keep it off.'}
                </p>
              )}

              <div className="mt-5 space-y-2">
                {(!problem || problem.retry) && !ended && (
                  <button type="button" onClick={join} disabled={working} className={`${button} bg-ink text-bg`} data-join-live>
                    {working ? 'Joining…' : problem ? 'Try again' : 'Join live class'}
                  </button>
                )}
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                {problem?.href && <a href={problem.href} className={`${button} bg-ink text-bg`}>{problem.hrefLabel}</a>}
                {problem?.app && !ended && (
                  // The way members joined before: the Club hands over the Zoom link under the same rules and Zoom opens.
                  <form action={joinClass}>
                    <input type="hidden" name="class_id" value={classId} />
                    <input type="hidden" name="class_date" value={classDate} />
                    <button className={`${button} bg-transparent text-ink`}>Open the class another way</button>
                  </form>
                )}
                {/* A plain link on purpose: a full page load clears anything Zoom added to this window. */}
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a href="/live" className="inline-block px-2 py-2 text-sm text-muted underline">Back to Live</a>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
