-- actuateops-web: what the site keeps.
-- Conventions: TEXT UUID ids, ISO 8601 UTC timestamps, no IP addresses.

-- Hourly request counters for rate limits. `bucket` is an HMAC of the
-- visitor's address, the action and the hour, with a key that changes daily,
-- so it can't be turned back into an address. Rows expire after two hours.
CREATE TABLE rate_limits (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL DEFAULT 1,
  expires_at INTEGER NOT NULL
);
CREATE INDEX rate_limits_expiry ON rate_limits (expires_at);

-- Founding-sprint applications. Kept for 12 months, then deleted by the
-- scheduled clean-up.
CREATE TABLE applications (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  business TEXT NOT NULL,
  city TEXT NOT NULL,
  team_size TEXT NOT NULL,
  task TEXT NOT NULL,
  mode TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  xray_json TEXT,
  status TEXT NOT NULL DEFAULT 'new'
);
CREATE INDEX applications_created ON applications (created_at);

-- Site-wide X-ray count per UTC day, for the daily cap.
CREATE TABLE usage_daily (
  day TEXT PRIMARY KEY,
  xrays INTEGER NOT NULL DEFAULT 0
);

-- One row per X-ray: how it went, never what was typed. Kept 90 days.
CREATE TABLE xray_runs (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  source TEXT NOT NULL,          -- 'model' or 'sample'
  model TEXT,
  ms INTEGER NOT NULL,
  valid INTEGER NOT NULL,        -- 1 when the model's answer passed the checks
  retried INTEGER NOT NULL,      -- 1 when a second attempt was needed
  reason TEXT                    -- why a sample was shown, if it was
);
CREATE INDEX xray_runs_created ON xray_runs (created_at);
