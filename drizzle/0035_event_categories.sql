CREATE TABLE event_categories (
  id TEXT PRIMARY KEY NOT NULL,
  label TEXT NOT NULL,
  label_key TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
