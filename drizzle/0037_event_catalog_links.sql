-- Events imported from the data panel's crawled catalogue (Davvvat, Jabama).
-- revision records the event revision the importer last wrote; a different
-- current revision means an admin edited the event and owns it from then on.
CREATE TABLE event_catalog_links (
  external_id TEXT PRIMARY KEY NOT NULL,
  event_id TEXT NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  source_url TEXT NOT NULL,
  image_url TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  revision INTEGER NOT NULL,
  imported_at INTEGER NOT NULL
);
