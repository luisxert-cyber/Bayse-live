'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { joinClass } from '@/app/(member)/live/actions';
import { REFUSAL_TEXT, type JoinRefusal } from '@/lib/live/session';

/**
 * The live class room. Shows a short "ready?" screen, then opens the Zoom meeting right here using
 * Zoom's Web Meeting SDK (Client View), so members never leave the Club.
 *
 * How it loads: the SDK is added to the page in the browser, from Zoom's own servers, only after the member
 * taps Join. It is not part of the Next.js bundle and never runs on the server. Zoom's Client View needs
 * React 18 and brings its own copy, which stays separate from the React 19 this app runs on.
 */

// Zoom Meeting SDK for Web. Update the number to upgrade; Zoom retires old versions on a published schedule.
// https://developers.zoom.us/changelog/meeting-sdk/web/
const SDK_VERSION = '6.10.0';
const SDK_BASE = `https://source.zoom.us/${SDK_VERSION}/lib`;
const SDK_SCRIPTS = [
  `${SDK_BASE}/vendor/react.min.js`,
  `${SDK_BASE}/vendor/react-dom.min.js`,
  `${SDK_BASE}/vendor/redux.min.js`,
  `${SDK_BASE}/vendor/redux-thunk.min.js`,
  `${SDK_BASE}/vendor/react-redux.min.js`,
  `${SDK_BASE}/vendor/lodash.min.js`,
  `https://source.zoom.us/zoom-meeting-${SDK_VERSION}.min.js`,
];

type ZoomError = { errorCode?: number; errorMessage?: string; method?: string; result?: unknown } | undefined;
type ZoomMtgApi = {
  setZoomJSLib: (path: string, dir: string) => void;
  preLoadWasm: () => void;
  prepareWebSDK: () => void;
  init: (o: { leaveUrl: string; patchJsMedia?: boolean; leaveOnPageUnload?: boolean; disableInvite?: boolean; disableRecord?: boolean; success: () => void; error: (e: ZoomError) => void }) => void;
  join: (o: { signature: string; sdkKey: string; meetingNumber: string; passWord: string; userName: string; success: () => void; error: (e: ZoomError) => void }) => void;
};
declare global { interface Window { ZoomMtg?: ZoomMtgApi } }

type JoinData = { signature: string; sdkKey: string; meetingNumber: string; passWord: string; userName: string };
type Problem = { title: string; body: string; retry: boolean; reason: string; app: boolean; href?: string; hrefLabel?: string };
type Phase = 'ready' | 'checking' | 'loading' | 'connecting' | 'in' | 'problem';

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
  const detail = code ? ` (Zoom code ${code})` : '';
  if (code === 3008) return { title: 'Your instructor has not opened the room yet', body: 'Give it a moment, then tap Try again.', retry: true, app: false, reason: `zoom-${code}` };
  return {
    title: 'We could not connect you to the class',
    body: `Check your connection and tap Try again. If it keeps happening, open the class in the Zoom app instead.${detail}`,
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
  const busy = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    setNow(Date.now());
    return () => clearInterval(id);
  }, []);

  const fail = useCallback((p: Problem) => {
    showZoom(false);
    busy.current = false;
    setProblem(p);
    setPhase('problem');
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

    // 2. Load Zoom in the browser.
    setPhase('loading');
    try {
      for (const src of SDK_SCRIPTS) await loadScript(src);
      if (!window.ZoomMtg) throw new Error('sdk-missing');
    } catch {
      return fail({ title: 'Zoom did not load', body: 'Your connection, or a content blocker, stopped the class from loading. Tap Try again, or open the class in the Zoom app instead.', retry: true, app: true, reason: 'sdk-load' });
    }

    // 3. Open the meeting, as a participant.
    const ZoomMtg = window.ZoomMtg;
    setPhase('connecting');
    try {
      ZoomMtg.setZoomJSLib(SDK_BASE, '/av');
      ZoomMtg.preLoadWasm();
      ZoomMtg.prepareWebSDK();
      showZoom(true);
      ZoomMtg.init({
        leaveUrl: `${window.location.origin}/live?ok=left`,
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
      fail({ title: 'This browser could not open the class', body: 'Try the latest Safari or Chrome, or open the class in the Zoom app instead.', retry: true, app: true, reason: 'sdk-init' });
    }
  }, [session, fail]);

  // Zoom covers the whole window once the member is in; nothing of ours needs to show.
  if (phase === 'in') return <div data-live-room="in" />;

  const working = phase === 'checking' || phase === 'loading' || phase === 'connecting';
  const ended = now >= startsAt + minutes * 60_000;
  const status = now >= startsAt ? 'On now' : `Starts ${clock(startsAt)} · room open`;
  const button = 'inline-flex min-h-[48px] w-full items-center justify-center border-[1.5px] border-ink px-6 text-[14px] font-bold uppercase tracking-[0.02em] disabled:opacity-50';

  return (
    <main className="warm flex min-h-dvh items-center justify-center p-5" style={{ paddingTop: 'max(1.25rem, env(safe-area-inset-top))', paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }} data-live-room={phase} data-reason={problem?.reason}>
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
              <button className={`${button} bg-transparent text-ink`}>Open in the Zoom app instead</button>
            </form>
          )}
          {/* A plain link on purpose: a full page load clears anything Zoom added to this window. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/live" className="inline-block px-2 py-2 text-sm text-muted underline">Back to Live</a>
        </div>
      </div>
    </main>
  );
}
