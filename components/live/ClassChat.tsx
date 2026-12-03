'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatMessage } from '@/lib/live/session';

/**
 * The BAYSE class chat: what members type during a class, and what BAYSE says back.
 * Used in the member's room and on the BAYSE side (instructor and staff). It checks for new messages every few
 * seconds; who may read, post and remove is decided by the server, not here.
 */
const REFRESH_MS = 3000;
const WHY: Record<string, string> = {
  slow: 'Give it a moment before sending more.',
  closed: 'The chat has closed.',
  not_allowed: 'This chat is for members booked on the class.',
  signed_out: 'Your sign-in has run out. Sign in again to chat.',
  invalid: 'Messages are 1 to 300 characters.',
};

export function ClassChat({ session, canModerate = false, onClose, className = '' }: { session: string; canModerate?: boolean; onClose?: () => void; className?: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const count = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/live/chat?session=${encodeURIComponent(session)}`, { cache: 'no-store', credentials: 'same-origin' });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; reason?: string; messages?: ChatMessage[] } | null;
      if (res.ok && json?.ok && json.messages) setMessages(json.messages);
      else if (json?.reason === 'closed') setNote(WHY.closed);
    } catch { /* offline for a moment: the next check will catch up */ }
  }, [session]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  // Keep the newest message in view when one arrives.
  useEffect(() => {
    if (messages.length !== count.current && list.current) list.current.scrollTop = list.current.scrollHeight;
    count.current = messages.length;
  }, [messages]);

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

  return (
    <div className={`flex min-h-0 flex-col bg-surface ${className}`} data-class-chat>
      <div className="flex shrink-0 items-center justify-between border-b border-stone px-4 py-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Class chat</p>
        {onClose && <button type="button" onClick={onClose} className="text-xs text-muted underline">Close</button>}
      </div>
      <div ref={list} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3" aria-live="polite">
        {messages.length === 0 && <p className="text-sm text-muted">Say hello. Your instructor and the BAYSE team can see this.</p>}
        {messages.map((m) => (
          <div key={m.id} className={m.from_bayse ? 'border-l-2 border-[rgb(var(--blush,255_255_255))] pl-3' : ''} data-from-bayse={m.from_bayse || undefined}>
            <p className={`text-[11px] ${m.from_bayse ? 'font-bold uppercase tracking-[0.1em] text-[rgb(var(--blush,255_255_255))]' : 'text-muted'}`}>
              {m.author}{m.mine && !m.from_bayse ? ' (you)' : ''}
              {(canModerate || m.mine) && <button type="button" onClick={() => void remove(m.id)} className="ml-2 font-normal normal-case tracking-normal text-muted underline">Remove</button>}
            </p>
            <p className="break-words text-sm leading-snug">{m.body}</p>
          </div>
        ))}
      </div>
      {note && <p role="status" className="shrink-0 px-4 pb-1 text-xs text-muted">{note}</p>}
      <form onSubmit={send} className="flex shrink-0 gap-2 border-t border-stone p-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder={canModerate ? 'Message the class' : 'Say something'} aria-label="Message" className="min-h-[44px] min-w-0 flex-1 border border-stone bg-transparent px-3 text-sm text-ink placeholder:text-muted" />
        <button disabled={sending || !text.trim()} className="min-h-[44px] shrink-0 bg-ink px-4 text-xs font-bold uppercase text-bg disabled:opacity-50">Send</button>
      </form>
    </div>
  );
}
