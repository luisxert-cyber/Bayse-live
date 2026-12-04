'use client';
import { FormButton } from '@/components/ui/FormButton';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatMessage } from '@/lib/live/session';
import { PIN_MAX, QUICK_REPLIES, SHOUT_MAX, type RoomState } from '@/lib/live/extras';
import { useI18n } from '@/lib/i18n/client';
import { tx } from '@/lib/i18n/translate';

/**
 * The BAYSE class chat: what members type during a class, and what BAYSE says back.
 * Used in the member's room and on the BAYSE side (instructor and staff). It checks for new messages every few
 * seconds; who may read, post and remove is decided by the server, not here.
 *
 * On a phone it sits in a sheet that slides up over the video. The sheet keeps this mounted while it is shut
 * (open = false) so new messages are still noticed: onNew tells the room, which shows them over the video.
 *
 * Each check also brings the room's extras (pinned line, reactions, shout-outs, how many are in); onRoom hands
 * them to the room. The pinned line shows at the top of the chat. The BAYSE side (canModerate) also gets
 * one-tap quick replies, suggested shout-outs, and can send what they type as a shout-out or pin it.
 */
const REFRESH_MS = 3000;
const WHY: Record<string, string> = {
  slow: tx('Give it a moment before sending more.'),
  closed: tx('The chat has closed.'),
  not_allowed: tx('This chat is for members booked on the class.'),
  signed_out: tx('Your sign-in has run out. Sign in again to chat.'),
  invalid: tx('Messages are 1 to 300 characters.'),
};

// Colours are set on the elements themselves: in class the video's own stylesheet is on the page too, and it
// was turning our grey text (the Close link, names, the hint) almost black on the dark sheet.
const INK = { color: 'rgb(var(--ink))' };
const MUTED = { color: 'rgb(var(--muted))' };
const BLUSH = 'rgb(var(--blush, 255 255 255))';

type Mode = 'message' | 'shout' | 'pin';
const MODES: { mode: Mode; label: string; hint: string; max: number }[] = [
  { mode: 'message', label: tx('Message'), hint: tx('Message the class'), max: 300 },
  { mode: 'shout', label: tx('Shout-out'), hint: tx('Well done, Sarah'), max: SHOUT_MAX },
  { mode: 'pin', label: tx('Pin'), hint: tx('Pin a line to the top of the chat'), max: PIN_MAX },
];

export function ClassChat({ session, canModerate = false, onClose, onNew, onRoom, quiet, onQuiet, open = true, className = '' }: {
  session: string;
  canModerate?: boolean;
  onClose?: () => void;
  /** Called when messages from other people arrive: the newest one, and how many came in together. */
  onNew?: (latest: ChatMessage, count: number) => void;
  /** Called on every check with the room's extras. */
  onRoom?: (room: RoomState) => void;
  /** Members: whether pop-ups over the video are switched off, and the switch. Shown when onQuiet is given. */
  quiet?: boolean;
  onQuiet?: () => void;
  /** False while the phone sheet is shut. Messages are still checked. */
  open?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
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
  const [room, setRoom] = useState<RoomState | null>(null);
  const tellRoom = useRef(onRoom);
  useEffect(() => { tellRoom.current = onRoom; }, [onRoom]);
  // The time of the last answer, so each check only brings reactions that are new.
  const since = useRef<string | null>(null);
  // BAYSE side: what the message box sends.
  const [mode, setMode] = useState<Mode>('message');
  const [usedSuggestions, setUsedSuggestions] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/live/chat?session=${encodeURIComponent(session)}${since.current ? `&since=${encodeURIComponent(since.current)}` : ''}`, { cache: 'no-store', credentials: 'same-origin' });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; reason?: string; messages?: ChatMessage[]; room?: RoomState | null } | null;
      if (res.ok && json?.ok && json.room) {
        since.current = json.room.now;
        setRoom(json.room);
        tellRoom.current?.(json.room);
      }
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

  // Sends a chat message, or (BAYSE side) a shout-out or a pinned line. True when it went.
  const post = useCallback(async (kind: Mode, body: string, about?: string): Promise<boolean> => {
    setSending(true);
    setNote(null);
    let sent = false;
    try {
      const res = kind === 'message'
        ? await fetch('/api/live/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session, body }), credentials: 'same-origin' })
        : await fetch('/api/live/room', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session, action: kind, body, about }), credentials: 'same-origin' });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; reason?: string } | null;
      sent = res.ok && !!json?.ok;
      if (sent) {
        if (kind === 'shout') setNote(tx('Shout-out sent to the class.'));
        await load();
      } else setNote(WHY[json?.reason ?? ''] ?? tx('That did not send. Try again.'));
    } catch { setNote(tx('That did not send. Check your connection and try again.')); }
    setSending(false);
    return sent;
  }, [session, load]);

  const send = useCallback(async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    if (await post(mode, body)) { setText(''); setMode('message'); }
  }, [text, sending, mode, post]);

  const remove = useCallback(async (id: string) => {
    try {
      await fetch('/api/live/chat', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }), credentials: 'same-origin' });
      await load();
    } catch { /* stays until the next try */ }
  }, [load]);

  const canSend = !sending && !!text.trim();
  const current = MODES.find((m) => m.mode === mode) ?? MODES[0];
  const suggestions = canModerate ? (room?.suggestions ?? []).filter((x) => !usedSuggestions.includes(x.about)) : [];
  const chip = 'shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs';

  return (
    <div className={`flex min-h-0 flex-col bg-surface ${className}`} style={INK} data-class-chat>
      <div className="flex shrink-0 items-center justify-between border-b border-stone py-1.5 pl-4 pr-2">
        <p className="py-2 text-[11px] font-bold uppercase tracking-[0.12em]" style={MUTED}>{t('Class chat')}</p>
        {onQuiet && (
          // Members who want no distraction can switch off everything that pops up over the video.
          <button type="button" onClick={onQuiet} aria-pressed={!quiet} className="ml-auto mr-1 min-h-[36px] shrink-0 rounded-full px-3 text-[11px] font-bold uppercase tracking-[0.06em]" style={quiet ? { border: '1px solid rgb(var(--stone))', color: 'rgb(var(--muted))' } : { background: 'rgb(var(--blush, 255 255 255) / 0.16)', color: BLUSH }} data-quiet-toggle={quiet ? 'off' : 'on'}>
            Pop-ups {quiet ? 'off' : 'on'}
          </button>
        )}
        {onClose && (
          // A proper button, big enough for a thumb, instead of a small text link.
          <button type="button" onClick={onClose} aria-label={t('Close chat')} className="flex h-11 w-11 shrink-0 items-center justify-center" data-chat-close>
            <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ background: 'rgb(var(--stone))' }}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="rgb(var(--ink))" strokeWidth="2.5" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
            </span>
          </button>
        )}
      </div>
      {room?.pin && (
        <div className="flex shrink-0 items-start gap-2.5 border-b border-stone px-4 py-2.5" style={{ background: 'rgb(var(--blush, 255 255 255) / 0.1)' }} data-chat-pin>
          <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke={BLUSH} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 17v5M8 3h8l-1 6 3 4H6l3-4z" /></svg>
          <p className="min-w-0 flex-1 break-words text-sm leading-snug" style={INK}><span className="sr-only">{t('Pinned by BAYSE:')} </span>{room.pin}</p>
          {canModerate && <button type="button" onClick={() => void post('pin', '')} className="shrink-0 text-xs underline" style={MUTED}>{t('Unpin')}</button>}
        </div>
      )}
      <div ref={list} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3" aria-live="polite">
        {messages.length === 0 && <p className="text-sm" style={MUTED}>{t('Say hello. Your instructor and the BAYSE team can see this.')}</p>}
        {messages.map((m) => {
          // Your own messages sit on the right; BAYSE and everyone else on the left.
          const own = m.mine && !m.from_bayse;
          return (
            <div key={m.id} className={`flex flex-col ${own ? 'items-end' : 'items-start'}`} data-from-bayse={m.from_bayse || undefined} data-mine={own || undefined}>
              <p className={`mb-1 text-[11px] ${m.from_bayse ? 'font-bold uppercase tracking-[0.1em]' : ''}`} style={m.from_bayse ? { color: BLUSH } : MUTED}>
                {own ? t('You') : m.author}
                {(canModerate || m.mine) && <button type="button" onClick={() => void remove(m.id)} className="ml-2 font-normal normal-case tracking-normal underline" style={MUTED}>{t('Remove')}</button>}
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
      {note && <p role="status" className="shrink-0 px-4 pb-1 text-xs" style={MUTED}>{t(note)}</p>}
      {canModerate && (
        <div className="shrink-0 space-y-2 border-t border-stone px-3 pt-2.5" data-chat-tools>
          {suggestions.length > 0 && (
            // Members in this class on a milestone: one tap sends the shout-out to everyone.
            <div className="flex gap-2 overflow-x-auto pb-0.5">
              {suggestions.map((x) => (
                <button key={x.about} type="button" disabled={sending} onClick={() => { setUsedSuggestions((u) => [...u, x.about]); void post('shout', x.text, x.about); }} className={chip} style={{ background: BLUSH, color: 'rgb(var(--bg))' }} data-shout-suggestion>
                  Shout: {x.text}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2 overflow-x-auto pb-0.5" aria-label={t('Quick replies')}>
            {QUICK_REPLIES.map((line) => (
              <button key={line} type="button" disabled={sending} onClick={() => void post('message', line)} className={chip} style={{ border: '1px solid rgb(var(--stone))', color: 'rgb(var(--ink))' }} data-quick-reply>{line}</button>
            ))}
          </div>
          <div className="flex items-center gap-1.5" role="group" aria-label={t('Send as')}>
            {MODES.map((m) => (
              <button key={m.mode} type="button" onClick={() => setMode(m.mode)} aria-pressed={mode === m.mode} className="rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.06em]" style={mode === m.mode ? { background: 'rgb(var(--ink))', color: 'rgb(var(--bg))' } : MUTED} data-chat-mode={m.mode}>{t(m.label)}</button>
            ))}
            {mode !== 'message' && <span className="ml-1 text-[11px]" style={MUTED}>{mode === 'shout' ? t('Shows over the video for everyone') : t('Stays at the top of the chat')}</span>}
          </div>
        </div>
      )}
      <form onSubmit={send} className={`flex shrink-0 gap-2 p-3 ${canModerate ? '' : 'border-t border-stone'}`} style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        {/* 16px text: anything smaller makes an iPhone zoom the whole page in when the box is tapped. */}
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={canModerate ? current.max : 300} placeholder={canModerate ? t(current.hint) : t('Say something')} aria-label={t('Message')} enterKeyHint="send" className="min-h-[44px] min-w-0 flex-1 rounded-full border border-stone bg-transparent px-4 text-base placeholder:text-muted" style={INK} />
        <FormButton disabled={!canSend} className="min-h-[44px] shrink-0 rounded-full px-5 text-xs font-bold uppercase tracking-[0.04em]" style={canSend ? { background: BLUSH, color: 'rgb(var(--bg))' } : { background: 'rgb(var(--stone))', color: 'rgb(var(--muted))' }}>{mode === 'pin' ? t('Pin') : mode === 'shout' ? t('Shout') : t('Send')}</FormButton>
      </form>
    </div>
  );
}
