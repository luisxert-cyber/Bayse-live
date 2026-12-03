'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatMessage } from '@/lib/live/session';

/**
 * The BAYSE class chat: what members type during a class, and what BAYSE says back.
 * Used in the member's room and on the BAYSE side (instructor and staff). It checks for new messages every few
 * seconds; who may read, post and remove is decided by the server, not here.
 *
 * On a phone it sits in a sheet that slides up over the video. The sheet keeps this mounted while it is shut
 * (open = false) so new messages are still noticed: onNew tells the room, which shows them over the video.
 */
const REFRESH_MS = 3000;
const WHY: Record<string, string> = {
  slow: 'Give it a moment before sending more.',
  closed: 'The chat has closed.',
  not_allowed: 'This chat is for members booked on the class.',
  signed_out: 'Your sign-in has run out. Sign in again to chat.',
  invalid: 'Messages are 1 to 300 characters.',
};

// Colours are set on the elements themselves: in class the video's own stylesheet is on the page too, and it
// was turning our grey text (the Close link, names, the hint) almost black on the dark sheet.
const INK = { color: 'rgb(var(--ink))' };
const MUTED = { color: 'rgb(var(--muted))' };
const BLUSH = 'rgb(var(--blush, 255 255 255))';

export function ClassChat({ session, canModerate = false, onClose, onNew, open = true, className = '' }: {
  session: string;
  canModerate?: boolean;
  onClose?: () => void;
  /** Called when messages from other people arrive: the newest one, and how many came in together. */
  onNew?: (latest: ChatMessage, count: number) => void;
  /** False while the phone sheet is shut. Messages are still checked. */
  open?: boolean;
  className?: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const count = useRef(0);
  // Message ids already shown, so only real arrivals are announced. Null until the first load.
  const seen = useRef<Set<string> | null>(null);
  const announce = useRef(onNew);
  useEffect(() => { announce.current = onNew; }, [onNew]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/live/chat?session=${encodeURIComponent(session)}`, { cache: 'no-store', credentials: 'same-origin' });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; reason?: string; messages?: ChatMessage[] } | null;
      if (res.ok && json?.ok && json.messages) {
        const before = seen.current;
        const fresh = before ? json.messages.filter((m) => !before.has(m.id) && !m.mine) : [];
        seen.current = new Set(json.messages.map((m) => m.id));
        setMessages(json.messages);
        if (fresh.length) announce.current?.(fresh[fresh.length - 1], fresh.length);
      } else if (json?.reason === 'closed') setNote(WHY.closed);
    } catch { /* offline for a moment: the next check will catch up */ }
  }, [session]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  // Keep the newest message in view when one arrives, and when the sheet is opened.
  useEffect(() => {
    if (messages.length !== count.current && list.current) list.current.scrollTop = list.current.scrollHeight;
    count.current = messages.length;
  }, [messages]);
  useEffect(() => {
    if (open && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [open]);

  const send = useCallback(async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setNote(null);
    try {
      const res = await fetch('/api/live/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session, body }), credentials: 'same-origin' });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; reason?: string } | null;
      if (res.ok && json?.ok) { setText(''); await load(); }
      else setNote(WHY[json?.reason ?? ''] ?? 'That did not send. Try again.');
    } catch { setNote('That did not send. Check your connection and try again.'); }
    setSending(false);
  }, [text, sending, session, load]);

  const remove = useCallback(async (id: string) => {
    try {
      await fetch('/api/live/chat', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }), credentials: 'same-origin' });
      await load();
    } catch { /* stays until the next try */ }
  }, [load]);

  const canSend = !sending && !!text.trim();

  return (
    <div className={`flex min-h-0 flex-col bg-surface ${className}`} style={INK} data-class-chat>
      <div className="flex shrink-0 items-center justify-between border-b border-stone py-1.5 pl-4 pr-2">
        <p className="py-2 text-[11px] font-bold uppercase tracking-[0.12em]" style={MUTED}>Class chat</p>
        {onClose && (
          // A proper button, big enough for a thumb, instead of a small text link.
          <button type="button" onClick={onClose} aria-label="Close chat" className="flex h-11 w-11 shrink-0 items-center justify-center" data-chat-close>
            <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ background: 'rgb(var(--stone))' }}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="rgb(var(--ink))" strokeWidth="2.5" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
            </span>
          </button>
        )}
      </div>
      <div ref={list} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3" aria-live="polite">
        {messages.length === 0 && <p className="text-sm" style={MUTED}>Say hello. Your instructor and the BAYSE team can see this.</p>}
        {messages.map((m) => {
          // Your own messages sit on the right; BAYSE and everyone else on the left.
          const own = m.mine && !m.from_bayse;
          return (
            <div key={m.id} className={`flex flex-col ${own ? 'items-end' : 'items-start'}`} data-from-bayse={m.from_bayse || undefined} data-mine={own || undefined}>
              <p className={`mb-1 text-[11px] ${m.from_bayse ? 'font-bold uppercase tracking-[0.1em]' : ''}`} style={m.from_bayse ? { color: BLUSH } : MUTED}>
                {own ? 'You' : m.author}
                {(canModerate || m.mine) && <button type="button" onClick={() => void remove(m.id)} className="ml-2 font-normal normal-case tracking-normal underline" style={MUTED}>Remove</button>}
              </p>
              <p
                className="max-w-[85%] break-words rounded-2xl px-3.5 py-2 text-[15px] leading-snug"
                style={m.from_bayse
                  ? { background: 'rgb(var(--blush, 255 255 255) / 0.14)', border: '1px solid rgb(var(--blush, 255 255 255) / 0.4)', color: 'rgb(var(--ink))', borderTopLeftRadius: 4 }
                  : own
                    ? { background: BLUSH, color: 'rgb(var(--bg))', borderTopRightRadius: 4 }
                    : { background: 'rgb(var(--stone))', color: 'rgb(var(--ink))', borderTopLeftRadius: 4 }}
              >
                {m.body}
              </p>
            </div>
          );
        })}
      </div>
      {note && <p role="status" className="shrink-0 px-4 pb-1 text-xs" style={MUTED}>{note}</p>}
      <form onSubmit={send} className="flex shrink-0 gap-2 border-t border-stone p-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        {/* 16px text: anything smaller makes an iPhone zoom the whole page in when the box is tapped. */}
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder={canModerate ? 'Message the class' : 'Say something'} aria-label="Message" enterKeyHint="send" className="min-h-[44px] min-w-0 flex-1 rounded-full border border-stone bg-transparent px-4 text-base placeholder:text-muted" style={INK} />
        <button disabled={!canSend} className="min-h-[44px] shrink-0 rounded-full px-5 text-xs font-bold uppercase tracking-[0.04em]" style={canSend ? { background: BLUSH, color: 'rgb(var(--bg))' } : { background: 'rgb(var(--stone))', color: 'rgb(var(--muted))' }}>Send</button>
      </form>
    </div>
  );
}
