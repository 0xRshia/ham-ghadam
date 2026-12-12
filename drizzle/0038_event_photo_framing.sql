-- Admin-controlled event photo presentation. card_image is an optional cover made
-- for card frames (for example an extended poster); without it, cards use image.
-- Each framing column holds {"x":0-100,"y":0-100,"zoom":1-4}: the focal point
-- kept in view and the zoom applied when the photo fills a frame.
ALTER TABLE events ADD COLUMN card_image TEXT;
--> statement-breakpoint
ALTER TABLE events ADD COLUMN card_framing TEXT;
--> statement-breakpoint
ALTER TABLE events ADD COLUMN poster_framing TEXT;
