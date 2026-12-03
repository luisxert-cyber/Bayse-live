-- Single live class is £9.99 (owner decision, 3 Dec 2026; first built at £14.99). The amount charged is set by
-- the server (lib/live/drop-in.ts) and stored on each purchase, so nothing else changes here: this only
-- corrects the wording an administrator reads before switching single-class sales on.
update public.feature_flags
   set description = 'Sell a single live class for £9.99 on the website timetable and the Live tab. Takes real payments.'
 where key = 'single_class_sales';
