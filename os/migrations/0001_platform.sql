-- Actuate Ops platform: one database per client install (Dental OS, CA OS or Event OS).
-- Conventions: TEXT ids, ISO 8601 timestamps (UTC), local dates as
-- YYYY-MM-DD and local times as YYYY-MM-DDTHH:MM in the install's time zone,
-- money as whole paise, no IP addresses stored.

-- Install-wide settings: product, brand, business details, modules, AI
-- modes, message templates. One JSON value per key.
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Staff who can sign in. Patients, clients and guests never sign in.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',  -- active, invited, disabled
  phone TEXT NOT NULL DEFAULT '',
  link_id TEXT,                           -- e.g. the dentist record this user is
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

-- Sessions: the cookie holds a random token; only its SHA-256 is stored.
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

-- One-time sign-in codes, hashed, valid for 10 minutes, 5 attempts.
CREATE TABLE login_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);

-- Every business record (patients, appointments, clients, documents,
-- events, guests, invoices...) as JSON, with the columns most queries need
-- pulled out. The entity definitions in shared/entities say which.
CREATE TABLE records (
  id TEXT PRIMARY KEY,
  entity TEXT NOT NULL,
  parent_id TEXT,
  ref_id TEXT,
  status TEXT,
  title TEXT NOT NULL DEFAULT '',
  day TEXT,
  start_at TEXT,
  end_at TEXT,
  amount INTEGER,
  search TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by TEXT,
  deleted_at TEXT
);
CREATE INDEX records_entity ON records (entity, deleted_at, updated_at);
CREATE INDEX records_parent ON records (entity, parent_id);
CREATE INDEX records_ref ON records (entity, ref_id);
CREATE INDEX records_day ON records (entity, day);
CREATE INDEX records_start ON records (entity, start_at);
CREATE INDEX records_status ON records (entity, status);

-- Who changed what, and when.
CREATE TABLE audit (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  user_id TEXT,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  summary TEXT NOT NULL DEFAULT ''
);
CREATE INDEX audit_at ON audit (at);
CREATE INDEX audit_entity ON audit (entity, entity_id);

-- Uploaded files (X-rays, bills, contracts, logos). The bytes are in R2.
CREATE TABLE files (
  id TEXT PRIMARY KEY,
  r2_key TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  size INTEGER NOT NULL,
  entity TEXT,
  entity_id TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX files_entity ON files (entity, entity_id);

-- Numbering (invoices, receipts, proposals) per financial year.
CREATE TABLE counters (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);

-- "Needs a person": drafts to approve, urgent messages, documents to check,
-- exceptions. One queue across the product.
CREATE TABLE queue (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  urgent INTEGER NOT NULL DEFAULT 0,
  entity TEXT,
  entity_id TEXT,
  conversation_id TEXT,
  payload TEXT,
  status TEXT NOT NULL DEFAULT 'open',    -- open, done, dismissed
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT,
  outcome TEXT
);
CREATE INDEX queue_status ON queue (status, created_at);

-- WhatsApp conversations and messages (simulated until WhatsApp is connected).
CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  entity TEXT,
  entity_id TEXT,
  last_at TEXT NOT NULL,
  last_text TEXT NOT NULL DEFAULT '',
  unread INTEGER NOT NULL DEFAULT 0,
  state TEXT
);
CREATE INDEX conversations_last ON conversations (last_at);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  direction TEXT NOT NULL,                -- in, out
  kind TEXT NOT NULL DEFAULT 'text',      -- text, image, audio, document, template
  body TEXT NOT NULL DEFAULT '',
  file_id TEXT,
  status TEXT NOT NULL,                   -- received, draft, sent, delivered, read, failed, discarded
  wa_id TEXT,
  meta TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX messages_conversation ON messages (conversation_id, created_at);
CREATE INDEX messages_wa ON messages (wa_id);

-- Each AI call: which task, which model, how long, whether its answer passed
-- the checks. Never the text itself.
CREATE TABLE ai_runs (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  task TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT,
  ms INTEGER NOT NULL,
  ok INTEGER NOT NULL,
  retried INTEGER NOT NULL DEFAULT 0,
  reason TEXT
);
CREATE INDEX ai_runs_at ON ai_runs (at);

-- Hashed per-hour counters for public forms and sign-in codes.
CREATE TABLE rate_limits (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL DEFAULT 1,
  expires_at INTEGER NOT NULL
);
