CREATE TABLE IF NOT EXISTS wedding_rsvps (
  id TEXT PRIMARY KEY,
  submission_key TEXT NOT NULL UNIQUE,
  guest_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  attendance TEXT NOT NULL CHECK(attendance IN ('yes','no','maybe')),
  party_size INTEGER NOT NULL CHECK(party_size BETWEEN 0 AND 30),
  events TEXT NOT NULL DEFAULT '[]',
  arrival_date TEXT NOT NULL DEFAULT '',
  arrival_time TEXT NOT NULL DEFAULT '',
  arrival_place TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_wedding_rsvp_attendance ON wedding_rsvps(attendance);
CREATE INDEX IF NOT EXISTS idx_wedding_rsvp_arrival ON wedding_rsvps(arrival_date,arrival_time);
CREATE TABLE IF NOT EXISTS wedding_rate_limits (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL DEFAULT 1,
  expires INTEGER NOT NULL
);
