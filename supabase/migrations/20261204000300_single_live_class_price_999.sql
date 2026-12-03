-- Keep the admin switch description aligned with the single-class launch price.
update public.feature_flags
set description = 'Sell a single live class for £9.99 on the website timetable and the Live tab. Takes real payments.'
where key = 'single_class_sales';
