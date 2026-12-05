CREATE TABLE ops_workspace (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL,
  payload TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE ops_tracking_events (
  event_id TEXT PRIMARY KEY NOT NULL,
  day TEXT NOT NULL,
  happened_at TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  name TEXT NOT NULL,
  channel TEXT NOT NULL,
  event_key TEXT NOT NULL,
  detail TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX idx_ops_tracking_events_day ON ops_tracking_events(day);
