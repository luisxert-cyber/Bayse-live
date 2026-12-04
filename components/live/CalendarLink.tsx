import { sessionId } from '@/lib/live/session';

export function CalendarLink({ classId, date, label }: { classId: string; date: string; label: string }) {
  return (
    <a href={`/live/calendar/${sessionId(classId, date)}`} download className="inline-flex min-h-tap items-center gap-2 text-sm font-medium underline underline-offset-4 hover:text-muted">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4 shrink-0" aria-hidden>
        <rect x="3" y="5" width="18" height="16" rx="1" /><path d="M3 10h18M8 3v4m8-4v4m-7 9h6m-3-3v6" strokeLinecap="round" />
      </svg>
      {label}
    </a>
  );
}
