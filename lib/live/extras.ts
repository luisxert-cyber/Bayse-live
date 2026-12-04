// The extras in a live class room: quick reactions, the pinned BAYSE line, shout-outs, the "in class" count,
// quick replies for the BAYSE side, and what the finish screen says about points.
// Pure logic (no React, no database) so it can be unit tested and used in the browser and on the server.
import { weekIndex } from '../daily/progress';
import { makeT, tx, type Translate } from '../i18n/translate';

export const REACTIONS = [
  { kind: 'heart', emoji: '❤️', label: tx('Send love') },
  { kind: 'fire', emoji: '🔥', label: tx('Send fire') },
  { kind: 'clap', emoji: '👏', label: tx('Send a clap') },
] as const;
export type ReactionKind = (typeof REACTIONS)[number]['kind'];
const KINDS: readonly string[] = REACTIONS.map((r) => r.kind);
export const isReaction = (v: unknown): v is ReactionKind => typeof v === 'string' && KINDS.includes(v);
export const reactionEmoji = (kind: ReactionKind) => REACTIONS.find((r) => r.kind === kind)?.emoji ?? '';

export const SHOUT_MAX = 80;
export const PIN_MAX = 140;
/** Most reactions drawn from one check, however many came in: a busy class should sparkle, not flood. */
export const BURST_MAX = 12;

/** What the room knows besides the chat messages. Comes from live_room_state in the database. */
export type RoomState = {
  now: string;
  role: 'bayse' | 'member';
  here: number;
  pin: string | null;
  reactions: Partial<Record<ReactionKind, number>>;
  shout: { id: string; body: string } | null;
  suggestions: { about: string; text: string }[] | null;
};

/** The database's answer, checked field by field. null when it is not a room state at all. */
export function parseRoomState(v: unknown): RoomState | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.now !== 'string' || (o.role !== 'bayse' && o.role !== 'member')) return null;
  const reactions: Partial<Record<ReactionKind, number>> = {};
  if (o.reactions && typeof o.reactions === 'object') {
    for (const [k, n] of Object.entries(o.reactions as Record<string, unknown>)) {
      if (isReaction(k) && typeof n === 'number' && n > 0) reactions[k] = Math.min(BURST_MAX, Math.floor(n));
    }
  }
  const s = o.shout as { id?: unknown; body?: unknown } | null | undefined;
  const suggestions = Array.isArray(o.suggestions)
    ? (o.suggestions as { about?: unknown; text?: unknown }[])
      .filter((x) => x && typeof x.about === 'string' && typeof x.text === 'string')
      .map((x) => ({ about: x.about as string, text: (x.text as string).slice(0, SHOUT_MAX) }))
    : null;
  return {
    now: o.now,
    role: o.role,
    here: typeof o.here === 'number' && o.here > 0 ? Math.floor(o.here) : 0,
    pin: typeof o.pin === 'string' && o.pin.trim() ? o.pin : null,
    reactions,
    shout: s && typeof s.id === 'string' && typeof s.body === 'string' ? { id: s.id, body: s.body } : null,
    suggestions,
  };
}

/** The reactions to draw for one check: the counts spread into a list, mixed, never more than BURST_MAX. */
export function burst(reactions: Partial<Record<ReactionKind, number>>): ReactionKind[] {
  const out: ReactionKind[] = [];
  const left = REACTIONS.map((r) => ({ kind: r.kind, n: Math.max(0, Math.floor(reactions[r.kind] ?? 0)) }));
  while (out.length < BURST_MAX && left.some((l) => l.n > 0)) {
    for (const l of left) {
      if (l.n > 0 && out.length < BURST_MAX) { out.push(l.kind); l.n -= 1; }
    }
  }
  return out;
}

/**
 * The little "in class" line over the video. Members see it once there is company (a room of one is not
 * worth announcing); the BAYSE side always sees the number.
 */
export function hereLabel(here: number, bayse: boolean, t: Translate = makeT(null)): string | null {
  if (bayse) return here === 0 ? t('No one in yet') : t('{n} in class', { n: here });
  return here >= 2 ? t('{n} in class with you', { n: here }) : null;
}

/** One-tap lines for whoever is running the chat for BAYSE. Friendly, and right for any class. */
export const QUICK_REPLIES = [
  'You are doing brilliantly',
  'Keep breathing',
  'Shoulders down, ribs soft',
  'Take the option that suits you today',
  'Slow and controlled',
  'Nearly there, stay with it',
  'Last few, finish strong',
  'Grab some water',
  'Lovely work, everyone',
  'Well done for showing up',
] as const;

/** Where a member's choice to switch the pop-ups off is remembered, on their own device. */
export const QUIET_KEY = 'bayse_live_quiet';

export type LiveAttendance = { class_date: string; joined_at: string | null };

/** For the finish screen: did they join this class, how many live classes this week, and how many ever. */
export function classSummary(rows: LiveAttendance[], date: string, now = new Date()) {
  const joined = rows.filter((r): r is { class_date: string; joined_at: string } => !!r.joined_at);
  const week = weekIndex(now);
  return {
    joined: joined.some((r) => r.class_date === date),
    weekCount: joined.filter((r) => weekIndex(new Date(r.joined_at)) === week).length,
    total: joined.length,
  };
}

/** What goes out when a member shares a class they have just finished. */
export const shareText = (className: string, t: Translate = makeT(null)) => t('I just finished {name} with The BAYSE Club.', { name: className });
