import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { ScheduleRow } from '@/lib/daily/countdown';

export type LiveScheduleSlot = ScheduleRow & { booked: number };

// The same timetable is needed by the member layout and pages. Share the signed-in read within each request.
export const getLiveSchedule = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('live_schedule', { p_days: 14 });
  return { slots: (data ?? []) as LiveScheduleSlot[], error };
});
