-- The contact form now asks only for name, email, business and the task.
-- City, team size and work mode are optional (stored as '' when empty), and
-- visitors may leave a phone or WhatsApp number.
ALTER TABLE applications ADD COLUMN phone TEXT NOT NULL DEFAULT '';
