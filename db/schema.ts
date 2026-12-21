import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  phone: text("phone").notNull().unique(),
  name: text("name").notNull().default(""),
  created_at: integer("created_at").notNull(),
});
export const organizers = sqliteTable("organizers", {
  id: text("id").primaryKey(),
  user_id: text("user_id").unique().references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  instagram_handle: text("instagram_handle").unique(),
  created_at: integer("created_at").notNull(),
});
export const organizerMedia = sqliteTable("organizer_media", {
  id: text("id").primaryKey(),
  organizer_id: text("organizer_id").notNull().unique().references(() => organizers.id, { onDelete: "cascade" }),
  storage_key: text("storage_key").notNull().unique(),
  content_type: text("content_type").notNull(),
  byte_size: integer("byte_size").notNull(),
  source: text("source", { enum: ["upload", "instagram"] }).notNull(),
  instagram_handle: text("instagram_handle"),
  created_at: integer("created_at").notNull(),
});
export const sessions = sqliteTable(
  "sessions",
  {
    hash: text("hash").primaryKey(),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id),
    expires_at: integer("expires_at").notNull(),
  },
  (t) => [index("idx_sessions_expiry").on(t.expires_at)],
);
export const challenges = sqliteTable("challenges", {
  id: text("id").primaryKey(),
  phone: text("phone").notNull(),
  hash: text("hash").notNull(),
  expires_at: integer("expires_at").notNull(),
  attempts: integer("attempts").notNull().default(0),
  consumed: integer("consumed").notNull().default(0),
});
export const limits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resets_at: integer("resets_at").notNull(),
  last_at: integer("last_at").notNull(),
});
export const events = sqliteTable(
  "events",
  {
    id: text("id").primaryKey(),
    host_id: text("host_id"),
    organizer_id: text("organizer_id").references(() => organizers.id),
    organizer_name: text("organizer_name"),
    instagram_url: text("instagram_url"),
    teaser_url: text("teaser_url"),
    external_booking_url: text("external_booking_url"),
    card_image: text("card_image"),
    card_framing: text("card_framing"),
    poster_framing: text("poster_framing"),
    title: text("title").notNull(),
    description: text("description").notNull(),
    category: text("category").notNull(),
    venue: text("venue").notNull(),
    address: text("address").notNull(),
    city: text("city").notNull(),
    lat: real("lat"),
    lng: real("lng"),
    maps_url: text("maps_url"),
    starts_at: integer("starts_at"),
    ends_at: integer("ends_at"),
    schedule_json: text("schedule_json"),
    registration_ends_at: integer("registration_ends_at"),
    price: integer("price").notNull(),
    original_price: integer("original_price"),
    capacity: integer("capacity"),
    image: text("image"),
    published: integer("published").notNull().default(1),
    sample: integer("sample").notNull().default(0),
    created_at: integer("created_at"),
    revision: integer("revision").notNull().default(1),
  },
  (t) => [
    index("idx_events_city_start").on(t.city, t.starts_at),
    index("idx_events_host").on(t.host_id),
    index("idx_events_organizer").on(t.organizer_id),
  ],
);
export const eventCategories = sqliteTable("event_categories", {
  id: text("id").primaryKey().notNull(),
  label: text("label").notNull(),
  label_key: text("label_key").notNull().unique(),
  created_at: integer("created_at").notNull(),
});
export const fastSessions = sqliteTable("fast_sessions", {
  hash: text("hash").primaryKey(),
  credential_fingerprint: text("credential_fingerprint").notNull(),
  expires_at: integer("expires_at").notNull(),
}, t => [index("idx_fast_sessions_expiry").on(t.expires_at)]);
export const eventSeries = sqliteTable("event_series", {
  id: text("id").primaryKey(),
  host_id: text("host_id").notNull(),
  title: text("title").notNull(),
  created_at: integer("created_at").notNull(),
}, (t) => [index("idx_event_series_host").on(t.host_id)]);
export const eventPrograms = sqliteTable("event_programs", {
  event_id: text("event_id").primaryKey().references(() => events.id, { onDelete: "cascade" }),
  series_id: text("series_id").references(() => eventSeries.id, { onDelete: "set null" }),
  video_url: text("video_url"),
  agenda_json: text("agenda_json").notNull().default("[]"),
  revision: integer("revision").notNull().default(1),
}, (t) => [index("idx_event_programs_series").on(t.series_id)]);
export const eventMedia = sqliteTable("event_media", {
  id: text("id").primaryKey(),
  event_id: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["cover", "gallery", "card"] }).notNull(),
  position: integer("position").notNull(),
  storage_key: text("storage_key").notNull().unique(),
  content_type: text("content_type").notNull(),
  byte_size: integer("byte_size").notNull(),
  created_at: integer("created_at").notNull(),
}, (t) => [uniqueIndex("idx_event_media_position").on(t.event_id, t.role, t.position)]);
export const reservations = sqliteTable(
  "reservations",
  {
    id: text("id").primaryKey(),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id),
    event_id: text("event_id")
      .notNull()
      .references(() => events.id),
    quantity: integer("quantity").notNull(),
    total: integer("total").notNull(),
    amount_rial: integer("amount_rial").notNull(),
    status: text("status").notNull(),
    request_key: text("request_key").notNull(),
    created_at: integer("created_at").notNull(),
    expires_at: integer("expires_at"),
    authority: text("authority"),
    reference: text("reference"),
    payment_state: text("payment_state").notNull().default("none"),
    attendee_name: text("attendee_name"),
    attendee_phone: text("attendee_phone"),
    attendee_email: text("attendee_email"),
    squirrel_coupon_code: text("squirrel_coupon_code").references(() => squirrelRewardCoupons.code),
    squirrel_coupon_discount: integer("squirrel_coupon_discount").notNull().default(0),
  },
  (t) => [
    uniqueIndex("idx_reservations_request").on(t.user_id, t.request_key),
    uniqueIndex("idx_reservations_authority").on(t.authority),
    index("idx_reservations_event_status").on(
      t.event_id,
      t.status,
      t.expires_at,
    ),
    index("idx_reservations_user_created").on(t.user_id, t.created_at),
    uniqueIndex("idx_reservations_squirrel_coupon").on(t.squirrel_coupon_code).where(sql`
      ${t.squirrel_coupon_code} IS NOT NULL AND ${t.status} != 'cancelled' AND NOT (${t.status}='failed' AND ${t.authority} IS NULL)`),
  ],
);
export const tickets = sqliteTable(
  "tickets",
  {
    id: text("id").primaryKey(),
    reservation_id: text("reservation_id").notNull().references(() => reservations.id, { onDelete: "cascade" }),
    ordinal: integer("ordinal").notNull(),
    token: text("token").notNull(),
    created_at: integer("created_at").notNull(),
    checked_in_at: integer("checked_in_at"),
  },
  (t) => [
    uniqueIndex("idx_tickets_reservation_ordinal").on(t.reservation_id, t.ordinal),
    uniqueIndex("idx_tickets_token").on(t.token),
  ],
);
export const eventScanners = sqliteTable("event_scanners", {
  event_id: text("event_id").primaryKey().references(() => events.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  created_at: integer("created_at").notNull(),
});
export const eventSyncSettings = sqliteTable("event_sync_settings", {
  id: integer("id").primaryKey(), sheet_url: text("sheet_url").notNull(), persian_year: integer("persian_year").notNull(),
  revision: integer("revision").notNull().default(1), next_scheduled_at: integer("next_scheduled_at").notNull().default(0), heartbeat_at: integer("heartbeat_at"),
});
export const eventSyncRuns = sqliteTable("event_sync_runs", {
  id: text("id").primaryKey(), settings_revision: integer("settings_revision").notNull(), sheet_url: text("sheet_url").notNull(),
  persian_year: integer("persian_year").notNull(), trigger: text("trigger").notNull(), status: text("status").notNull(), active: integer("active").unique(),
  lease_token: text("lease_token").notNull().default(""), lease_until: integer("lease_until").notNull().default(0), created_at: integer("created_at").notNull(),
  finished_at: integer("finished_at"), total: integer("total").notNull().default(0), unpublished: integer("unpublished").notNull().default(0), error: text("error"),
});
export const eventSyncItems = sqliteTable("event_sync_items", {
  run_id: text("run_id").notNull().references(() => eventSyncRuns.id, { onDelete: "cascade" }), row_number: integer("row_number").notNull(),
  external_id: text("external_id").notNull(), payload_json: text("payload_json").notNull(), status: text("status").notNull().default("pending"), error: text("error"),
}, t => [primaryKey({ columns: [t.run_id,t.row_number] }), uniqueIndex("idx_event_sync_items_external").on(t.run_id,t.external_id), index("idx_event_sync_items_status").on(t.run_id,t.status,t.row_number)]);
export const eventSheetLinks = sqliteTable("event_sheet_links", {
  external_id: text("external_id").primaryKey(), event_id: text("event_id").notNull().unique().references(() => events.id, { onDelete: "cascade" }),
  image_hash: text("image_hash").notNull(), source_hash: text("source_hash").notNull(), last_run_id: text("last_run_id").notNull(),
});
export const eventCatalogLinks = sqliteTable("event_catalog_links", {
  external_id: text("external_id").primaryKey(), event_id: text("event_id").notNull().unique().references(() => events.id, { onDelete: "cascade" }),
  source: text("source").notNull(), source_url: text("source_url").notNull(), image_url: text("image_url").notNull(),
  source_hash: text("source_hash").notNull(), revision: integer("revision").notNull(), imported_at: integer("imported_at").notNull(),
});

export const articles = sqliteTable("articles", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  excerpt: text("excerpt").notNull().default(""),
  body: text("body").notNull(),
  category: text("category").notNull().default(""),
  author_name: text("author_name").notNull(),
  status: text("status").notNull().default("draft"),
  published_at: integer("published_at"),
  created_at: integer("created_at").notNull(),
  updated_at: integer("updated_at").notNull(),
  updated_by: text("updated_by").references(() => users.id),
}, (t) => [index("idx_articles_status_published").on(t.status, t.published_at)]);

export const articleMedia = sqliteTable("article_media", {
  id: text("id").primaryKey(),
  article_id: text("article_id").notNull().unique().references(() => articles.id, { onDelete: "cascade" }),
  storage_key: text("storage_key").notNull().unique(),
  content_type: text("content_type").notNull(),
  byte_size: integer("byte_size").notNull(),
  created_at: integer("created_at").notNull(),
});

export const siteContent = sqliteTable("site_content", {
  key: text("key").primaryKey(),
  content: text("content").notNull(),
  updated_at: integer("updated_at").notNull(),
  updated_by: text("updated_by").references(() => users.id),
});

export const contactMessages = sqliteTable("contact_messages", {
  id: text("id").primaryKey(),
  user_id: text("user_id").references(() => users.id),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  subject: text("subject").notNull(),
  message: text("message").notNull(),
  status: text("status").notNull().default("new"),
  created_at: integer("created_at").notNull(),
  updated_at: integer("updated_at").notNull(),
}, (t) => [index("idx_contact_status_created").on(t.status, t.created_at)]);

export const hostCustomerMetadata = sqliteTable("host_customer_metadata", {
  host_id: text("host_id").notNull().references(() => users.id),
  user_id: text("user_id").notNull().references(() => users.id),
  notes: text("notes").notNull().default(""),
  tags: text("tags").notNull().default("[]"),
  updated_at: integer("updated_at").notNull(),
}, (t) => [primaryKey({ columns: [t.host_id, t.user_id] })]);

export const eventReviews = sqliteTable("event_reviews", {
  id: text("id").primaryKey(),
  event_id: text("event_id").notNull().references(() => events.id),
  user_id: text("user_id").notNull().references(() => users.id),
  rating: integer("rating").notNull(),
  comment: text("comment").notNull().default(""),
  status: text("status").notNull().default("pending"),
  created_at: integer("created_at").notNull(),
  updated_at: integer("updated_at").notNull(),
  moderated_by: text("moderated_by").references(() => users.id),
  moderated_at: integer("moderated_at"),
}, (t) => [
  uniqueIndex("idx_reviews_event_user").on(t.event_id, t.user_id),
  index("idx_reviews_event_status_created").on(t.event_id, t.status, t.created_at),
  index("idx_reviews_status_created").on(t.status, t.created_at),
]);

export const reviewReplies = sqliteTable("review_replies", {
  id: text("id").primaryKey(),
  review_id: text("review_id").notNull().unique().references(() => eventReviews.id, { onDelete: "cascade" }),
  host_id: text("host_id").notNull().references(() => users.id),
  comment: text("comment").notNull(),
  status: text("status").notNull().default("pending"),
  created_at: integer("created_at").notNull(),
  updated_at: integer("updated_at").notNull(),
  moderated_by: text("moderated_by").references(() => users.id),
  moderated_at: integer("moderated_at"),
}, (t) => [index("idx_replies_status_created").on(t.status, t.created_at)]);

export const userProfiles = sqliteTable("user_profiles", {
  user_id: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  bio: text("bio").notNull().default(""),
  city: text("city").notNull().default(""),
  avatar_url: text("avatar_url"),
  interests: text("interests").notNull().default("[]"),
  notification_preferences: text("notification_preferences").notNull().default('{"events":true,"reminders":true,"following":true}'),
  onboarding_completed: integer("onboarding_completed").notNull().default(0),
  updated_at: integer("updated_at").notNull(),
});
export const organizerFollows = sqliteTable("organizer_follows", {
  user_id: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  organizer_id: text("organizer_id").notNull().references(() => organizers.id, { onDelete: "cascade" }),
  created_at: integer("created_at").notNull(),
}, t => [primaryKey({ columns: [t.user_id, t.organizer_id] }), index("idx_follows_organizer").on(t.organizer_id)]);
export const eventFavorites = sqliteTable("event_favorites", {
  user_id: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  event_id: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  created_at: integer("created_at").notNull(),
}, t => [primaryKey({ columns: [t.user_id, t.event_id] })]);
export const collections = sqliteTable("collections", {
  id: text("id").primaryKey(),
  owner_id: text("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  image: text("image"),
  published: integer("published").notNull().default(0),
  created_at: integer("created_at").notNull(),
  updated_at: integer("updated_at").notNull(),
}, t => [index("idx_collections_owner").on(t.owner_id, t.published)]);
export const collectionEvents = sqliteTable("collection_events", {
  collection_id: text("collection_id").notNull().references(() => collections.id, { onDelete: "cascade" }),
  event_id: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  added_at: integer("added_at").notNull().default(0),
}, t => [primaryKey({ columns: [t.collection_id, t.event_id] })]);
export const collectionFollows = sqliteTable("collection_follows", {
  user_id: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  collection_id: text("collection_id").notNull().references(() => collections.id, { onDelete: "cascade" }),
  created_at: integer("created_at").notNull(),
}, t => [primaryKey({ columns: [t.user_id, t.collection_id] }), index("idx_collection_follows_collection").on(t.collection_id)]);
export const notifications = sqliteTable("notifications", {
  id: text("id").primaryKey(),
  user_id: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  href: text("href").notNull(),
  deduplication_key: text("deduplication_key").notNull(),
  created_at: integer("created_at").notNull(),
  read_at: integer("read_at"),
}, t => [uniqueIndex("idx_notifications_deduplication").on(t.user_id, t.deduplication_key), index("idx_notifications_user_created").on(t.user_id, t.created_at)]);
export const pushSubscriptions = sqliteTable("push_subscriptions", {
  id: text("id").primaryKey(),
  user_id: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  session_hash: text("session_hash").references(() => sessions.hash, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  created_at: integer("created_at").notNull(),
});
export const pushDeliveries = sqliteTable("push_deliveries", {
  notification_id: text("notification_id").notNull().references(() => notifications.id, { onDelete: "cascade" }),
  subscription_id: text("subscription_id").notNull().references(() => pushSubscriptions.id, { onDelete: "cascade" }),
  attempts: integer("attempts").notNull().default(0),
  lease_until: integer("lease_until").notNull().default(0),
  next_attempt_at: integer("next_attempt_at").notNull().default(0),
  delivered_at: integer("delivered_at"),
  status_code: integer("status_code"),
}, t => [primaryKey({ columns: [t.notification_id, t.subscription_id] })]);
export const passwordCredentials = sqliteTable("password_credentials", {
  user_id: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  password_hash: text("password_hash").notNull(),
  updated_at: integer("updated_at").notNull(),
});
export const eventTicketTiers = sqliteTable("event_ticket_tiers", {
  id: text("id").primaryKey(),
  event_id: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  price: integer("price").notNull(),
  original_price: integer("original_price"),
  capacity: integer("capacity"),
  active: integer("active").notNull().default(1),
  position: integer("position").notNull().default(0),
}, t => [index("idx_tiers_event").on(t.event_id, t.position)]);
export const reservationItems = sqliteTable("reservation_items", {
  reservation_id: text("reservation_id").notNull().references(() => reservations.id, { onDelete: "cascade" }),
  tier_id: text("tier_id").notNull().references(() => eventTicketTiers.id),
  tier_name: text("tier_name").notNull(),
  quantity: integer("quantity").notNull(),
  unit_price: integer("unit_price").notNull(),
}, t => [primaryKey({ columns: [t.reservation_id, t.tier_id] }), index("idx_reservation_items_tier").on(t.tier_id)]);
export const passwordResetGrants = sqliteTable("password_reset_grants", {
  hash: text("hash").primaryKey(),
  user_id: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires_at: integer("expires_at").notNull(),
}, t => [index("idx_password_reset_expiry").on(t.expires_at)]);

export const accountEmails = sqliteTable("account_emails", {
  user_id: text("user_id").primaryKey().references(() => users.id, { onDelete:"cascade" }),
  email: text("email").notNull(),
  verified_at: integer("verified_at").notNull(),
  enabled_at: integer("enabled_at"),
});
export const emailChallenges = sqliteTable("email_challenges", {
  id: text("id").primaryKey(),
  user_id: text("user_id").notNull().references(() => users.id, { onDelete:"cascade" }),
  email: text("email").notNull(),
  hash: text("hash").notNull(),
  created_at: integer("created_at").notNull(),
  expires_at: integer("expires_at").notNull(),
  attempts: integer("attempts").notNull().default(0),
  consumed: integer("consumed").notNull().default(0),
}, t => [index("idx_email_challenges_user").on(t.user_id,t.expires_at)]);
export const emailDeliveries = sqliteTable("email_deliveries", {
  notification_id: text("notification_id").primaryKey().references(() => notifications.id, { onDelete:"cascade" }),
  recipient: text("recipient").notNull(),
  verified_at: integer("verified_at").notNull(),
  attempts: integer("attempts").notNull().default(0),
  lease_until: integer("lease_until").notNull().default(0),
  next_attempt_at: integer("next_attempt_at").notNull().default(0),
  delivered_at: integer("delivered_at"),
  provider_id: text("provider_id"),
});
export const profileMedia = sqliteTable("profile_media", {
  id: text("id").primaryKey(),
  user_id: text("user_id").notNull().unique().references(() => users.id, { onDelete:"cascade" }),
  storage_key: text("storage_key").notNull().unique(),
  content_type: text("content_type").notNull(),
  byte_size: integer("byte_size").notNull(),
  created_at: integer("created_at").notNull(),
});

export const userTermsAcceptances = sqliteTable("user_terms_acceptances", {
  user_id: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  version: text("version").notNull(), accepted_at: integer("accepted_at").notNull(),
}, t => [primaryKey({ columns: [t.user_id, t.version] })]);
export const organizerContractAcceptances = sqliteTable("organizer_contract_acceptances", {
  id: text("id").primaryKey(),
  event_id: text("event_id").references(() => events.id, { onDelete: "set null" }),
  user_id: text("user_id").notNull().references(() => users.id),
  version: text("version").notNull(), accepted_at: integer("accepted_at").notNull(),
  fields_json: text("fields_json").notNull(), event_snapshot_json: text("event_snapshot_json").notNull(),
}, t => [index("idx_organizer_contract_event").on(t.event_id, t.user_id, t.version)]);
// Ranges are enforced by migration CHECK constraints; the
// balance constraint is the race-safe backstop for the wallet cap.
export const wallets = sqliteTable("wallets", {
  user_id: text("user_id").primaryKey().references(() => users.id),
  balance: integer("balance").notNull().default(0),
  updated_at: integer("updated_at").notNull(),
});
export const walletTransactions = sqliteTable("wallet_transactions", {
  id: text("id").primaryKey(),
  user_id: text("user_id").notNull().references(() => users.id),
  kind: text("kind", { enum: ["admin_grant", "top_up", "game_reward", "game_reward_adjustment"] }).notNull(),
  amount: integer("amount").notNull(),
  status: text("status", { enum: ["pending", "completed", "failed", "cancelled", "paid_unfulfilled"] }).notNull(),
  balance_after: integer("balance_after"),
  note: text("note").notNull().default(""),
  authority: text("authority").unique(),
  reference: text("reference"),
  payment_state: text("payment_state"),
  created_at: integer("created_at").notNull(),
  completed_at: integer("completed_at"),
  game_session_id: text("game_session_id").unique().references(() => squirrelRewardSessions.id),
}, t => [
  index("idx_wallet_transactions_user").on(t.user_id, t.created_at),
  uniqueIndex("idx_wallet_game_reward_user").on(t.user_id).where(sql`${t.kind}='game_reward'`),
  uniqueIndex("idx_wallet_game_reward_adjustment_user").on(t.user_id).where(sql`${t.kind}='game_reward_adjustment'`),
]);

// Only approved transfers enter wallet_transactions. Migration 0039 makes the
// review decision, balance credit and ledger insert one atomic statement.
export const telegramTopUps = sqliteTable("telegram_top_ups", {
  id: text("id").primaryKey(),
  user_id: text("user_id").notNull().references(() => users.id),
  amount: integer("amount").notNull(),
  token_hash: text("token_hash").unique(),
  status: text("status", { enum: ["created", "bound", "review", "approved", "rejected"] }).notNull(),
  created_at: integer("created_at").notNull(),
  expires_at: integer("expires_at").notNull(),
  chat_id: integer("chat_id"),
  prompt_id: integer("prompt_id"),
  receipt_hash: text("receipt_hash").unique(),
  receipt_update: integer("receipt_update").unique(),
  operator_id: integer("operator_id"),
  review_message_id: integer("review_message_id"),
  bank_reference: text("bank_reference").unique(),
  decided_at: integer("decided_at"),
  decision_update: integer("decision_update").unique(),
}, t => [
  uniqueIndex("idx_telegram_prompt").on(t.chat_id, t.prompt_id),
  uniqueIndex("idx_telegram_review").on(t.operator_id, t.review_message_id),
]);

export const manshaOrders = sqliteTable("mansha_orders", {
  sequence: integer("sequence").primaryKey({ autoIncrement: true }),
  id: text("id").notNull().unique(),
  seller_id: text("seller_id").notNull().references(() => users.id),
  buyer_session_hash: text("buyer_session_hash").notNull(),
  request_key: text("request_key").notNull(),
  buyer_name: text("buyer_name").notNull(),
  buyer_phone: text("buyer_phone").notNull(),
  item_id: text("item_id").notNull(),
  item_name: text("item_name").notNull(),
  quantity: integer("quantity").notNull(),
  amount_toman: integer("amount_toman").notNull(),
  status: text("status", { enum: ["requesting", "pending", "paid", "failed"] }).notNull(),
  authority: text("authority").unique(),
  reference: text("reference"),
  created_at: integer("created_at").notNull(),
  paid_at: integer("paid_at"),
}, t => [uniqueIndex("idx_mansha_orders_request").on(t.buyer_session_hash, t.request_key)]);

export const squirrelRewardSessions = sqliteTable("squirrel_reward_sessions", {
  id: text("id").primaryKey(),
  browser_hash: text("browser_hash").notNull(),
  seed: integer("seed").notNull(),
  issued_at: integer("issued_at").notNull(),
  expires_at: integer("expires_at").notNull(),
  movement_version: integer("movement_version").notNull().default(1),
  reward_mode: text("reward_mode", { enum: ["coupon", "wallet"] }).notNull().default("coupon"),
  user_id: text("user_id").references(() => users.id),
  handoff_hash: text("handoff_hash"),
  handoff_expires_at: integer("handoff_expires_at"),
}, t => [
  index("idx_squirrel_reward_sessions_browser").on(t.browser_hash, t.expires_at),
  uniqueIndex("idx_squirrel_reward_handoffs").on(t.handoff_hash).where(sql`${t.handoff_hash} IS NOT NULL`),
]);

export const squirrelRewardCoupons = sqliteTable("squirrel_reward_coupons", {
  code: text("code").primaryKey(),
  browser_hash: text("browser_hash").notNull().unique(),
  session_id: text("session_id").notNull().unique().references(() => squirrelRewardSessions.id),
  issued_at: integer("issued_at").notNull(),
});

export const entryTickets = sqliteTable("entry_tickets", {
  id: text("id").primaryKey(),
  phone: text("phone").notNull(),
  attendee_name: text("attendee_name").notNull(),
  qr_code: text("qr_code").notNull().unique(),
  issued_at: integer("issued_at").notNull(),
  created_at: integer("created_at").notNull(),
}, t => [
  uniqueIndex("idx_entry_tickets_qr").on(t.qr_code),
  index("idx_entry_tickets_phone").on(t.phone, t.issued_at),
]);

export const opsWorkspace = sqliteTable("ops_workspace", {
  id: integer("id").primaryKey(),
  revision: integer("revision").notNull(),
  payload: text("payload").notNull(),
});

export const opsTrackingEvents = sqliteTable("ops_tracking_events", {
  event_id: text("event_id").primaryKey().notNull(),
  day: text("day").notNull(),
  happened_at: text("happened_at").notNull(),
  visitor_id: text("visitor_id").notNull(),
  name: text("name").notNull(),
  channel: text("channel").notNull(),
  event_key: text("event_key").notNull(),
  detail: text("detail").notNull(),
}, t => [index("idx_ops_tracking_events_day").on(t.day)]);

export const communityVenues = sqliteTable("community_venues", {
  id: text("id").primaryKey(),
  creator_id: text("creator_id").notNull().references(() => users.id),
  details: text("details").notNull(),
  created_at: integer("created_at").notNull(),
});

export const venueReviews = sqliteTable("venue_reviews", {
  venue_id: text("venue_id").notNull(),
  user_id: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  rating: integer("rating"),
  comment: text("comment").notNull(),
  updated_at: integer("updated_at").notNull(),
}, t => [primaryKey({ columns: [t.venue_id, t.user_id] }), index("venue_reviews_recent").on(t.venue_id, t.updated_at)]);

export const venueLists = sqliteTable("venue_lists", {
  id: text("id").primaryKey(),
  user_id: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  created_at: integer("created_at").notNull(),
}, t => [uniqueIndex("venue_list_name").on(t.user_id, t.name)]);

export const venueListItems = sqliteTable("venue_list_items", {
  list_id: text("list_id").notNull().references(() => venueLists.id, { onDelete: "cascade" }),
  venue_id: text("venue_id").notNull(),
  added_at: integer("added_at").notNull(),
}, t => [primaryKey({ columns: [t.list_id, t.venue_id] })]);

export const datePlans = sqliteTable("date_plans", {
  id: text("id").primaryKey(),
  host_id: text("host_id").notNull().references(() => users.id),
  name: text("name").notNull(),
  description: text("description").notNull(),
  starts_at: integer("starts_at").notNull(),
  banner: text("banner").notNull(),
  stops: text("stops").notNull(),
  invite_token: text("invite_token").notNull().unique(),
  cancelled_at: integer("cancelled_at"),
  created_at: integer("created_at").notNull(),
}, t => [index("date_plans_host_time").on(t.host_id, t.starts_at)]);

export const dateResponses = sqliteTable("date_responses", {
  plan_id: text("plan_id").notNull().references(() => datePlans.id, { onDelete: "cascade" }),
  user_id: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text("status", { enum: ["invited", "accepted", "declined"] }).notNull(),
  updated_at: integer("updated_at").notNull(),
}, t => [primaryKey({ columns: [t.plan_id, t.user_id] }), index("date_responses_user").on(t.user_id, t.status)]);
