CREATE TABLE telegram_top_ups (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL CHECK(typeof(amount) = 'integer' AND amount BETWEEN 1000 AND 10000000),
  token_hash TEXT UNIQUE,
  status TEXT NOT NULL CHECK(status IN ('created','bound','review','approved','rejected')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  chat_id INTEGER,
  prompt_id INTEGER,
  receipt_hash TEXT UNIQUE,
  receipt_update INTEGER UNIQUE,
  operator_id INTEGER,
  review_message_id INTEGER,
  bank_reference TEXT UNIQUE,
  decided_at INTEGER,
  decision_update INTEGER UNIQUE,
  CHECK(chat_id <> operator_id),
  CHECK(status NOT IN ('review','approved','rejected') OR
    (receipt_hash IS NOT NULL AND receipt_update IS NOT NULL AND chat_id IS NOT NULL AND operator_id IS NOT NULL)),
  CHECK(status NOT IN ('approved','rejected') OR
    (review_message_id IS NOT NULL AND decided_at IS NOT NULL AND decision_update IS NOT NULL)),
  CHECK((status='approved') = (bank_reference IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX idx_telegram_prompt ON telegram_top_ups(chat_id,prompt_id);
--> statement-breakpoint
CREATE UNIQUE INDEX idx_telegram_review ON telegram_top_ups(operator_id,review_message_id);
--> statement-breakpoint
-- The wallet cap CHECK and ledger primary key abort the entire decision on
-- conflicts. An operator retry can never apply a second credit.
CREATE TRIGGER telegram_approved_credit AFTER UPDATE OF status ON telegram_top_ups
WHEN OLD.status='review' AND NEW.status='approved'
BEGIN
  INSERT INTO wallets(user_id,balance,updated_at) VALUES(NEW.user_id,NEW.amount,NEW.decided_at)
    ON CONFLICT(user_id) DO UPDATE SET balance=balance+excluded.balance, updated_at=excluded.updated_at;
  INSERT INTO wallet_transactions(id,user_id,kind,amount,status,balance_after,note,reference,payment_state,created_at,completed_at)
    SELECT NEW.id,NEW.user_id,'top_up',NEW.amount,'completed',balance,'کارت‌به‌کارت از طریق تلگرام',NEW.bank_reference,'telegram',NEW.decided_at,NEW.decided_at
    FROM wallets WHERE user_id=NEW.user_id;
END;
