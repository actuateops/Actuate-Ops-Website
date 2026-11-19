-- Email alerts (worker/notify.ts): when each message was emailed to the
-- owner's inbox. NULL means it hasn't been yet, because email wasn't set up
-- or the send failed; the hourly run retries those for 14 days.
ALTER TABLE applications ADD COLUMN notified_at TEXT;
