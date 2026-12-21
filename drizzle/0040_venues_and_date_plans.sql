CREATE TABLE community_venues (
  id TEXT PRIMARY KEY NOT NULL,
  creator_id TEXT NOT NULL REFERENCES users(id),
  details TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
-- IDs can refer to either the imported catalogue or a community submission.
CREATE TABLE venue_reviews (
  venue_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (venue_id, user_id),
  CHECK (rating IS NOT NULL OR length(comment) > 0)
);
--> statement-breakpoint
CREATE INDEX venue_reviews_recent ON venue_reviews(venue_id, updated_at);
--> statement-breakpoint
CREATE TABLE venue_lists (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, name)
);
--> statement-breakpoint
CREATE TABLE venue_list_items (
  list_id TEXT NOT NULL REFERENCES venue_lists(id) ON DELETE CASCADE,
  venue_id TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (list_id, venue_id)
);
--> statement-breakpoint
CREATE TABLE date_plans (
  id TEXT PRIMARY KEY NOT NULL,
  host_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  banner TEXT NOT NULL,
  stops TEXT NOT NULL,
  invite_token TEXT UNIQUE NOT NULL,
  cancelled_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX date_plans_host_time ON date_plans(host_id, starts_at);
--> statement-breakpoint
CREATE TABLE date_responses (
  plan_id TEXT NOT NULL REFERENCES date_plans(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('invited','accepted','declined')),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (plan_id, user_id)
);
--> statement-breakpoint
CREATE INDEX date_responses_user ON date_responses(user_id, status);
