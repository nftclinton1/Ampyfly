CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  handle TEXT UNIQUE NOT NULL,
  bio TEXT DEFAULT '',
  xp INTEGER DEFAULT 0,
  earned_usd NUMERIC(10, 2) DEFAULT 0,
  trust_tier INTEGER DEFAULT 1,
  wallets JSONB DEFAULT '{"baseUsdc":"","solana":"","fiatRail":""}'::jsonb,
  socials JSONB DEFAULT '{"x":"","telegram":"","discord":"","whatsapp":""}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quests (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  brand TEXT NOT NULL,
  sector TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('LIVE', 'ENDED', 'UPCOMING')),
  prize_usd NUMERIC(10, 2) DEFAULT 0,
  prize_xp INTEGER DEFAULT 0,
  participants INTEGER DEFAULT 0,
  max_participants INTEGER CHECK (max_participants IS NULL OR max_participants > 0),
  reward_usd_per_participant NUMERIC(10, 2) DEFAULT 0,
  reward_xp_per_participant INTEGER DEFAULT 0,
  approved_count INTEGER DEFAULT 0,
  duration TEXT NOT NULL,
  nda_protected BOOLEAN DEFAULT FALSE,
  accent TEXT DEFAULT '#38BDF8',
  summary TEXT NOT NULL,
  highlights JSONB DEFAULT '[]'::jsonb,
  tasks JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_id TEXT REFERENCES quests(id) ON DELETE CASCADE,
  user_handle TEXT NOT NULL,
  proof_url TEXT NOT NULL,
  proof_note TEXT DEFAULT '',
  completed_task_ids JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  rewarded BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alpha_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_name TEXT NOT NULL,
  author_handle TEXT NOT NULL,
  sector TEXT NOT NULL,
  content TEXT NOT NULL,
  upvotes INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brand_briefs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company TEXT NOT NULL,
  email TEXT NOT NULL,
  sector TEXT NOT NULL,
  package_type TEXT NOT NULL,
  budget TEXT NOT NULL,
  timeline TEXT NOT NULL,
  goal TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Participant capacity (added for "currently in / total needed").
-- Idempotent migration for databases created before this column existed.
-- The server runs this file on startup, so it applies automatically on deploy
-- and is safe to run repeatedly.
ALTER TABLE quests ADD COLUMN IF NOT EXISTS max_participants INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quests_max_participants_positive'
  ) THEN
    ALTER TABLE quests
      ADD CONSTRAINT quests_max_participants_positive
      CHECK (max_participants IS NULL OR max_participants > 0);
  END IF;
END $$;

-- Backfill capacities for the known seed campaigns only where not already set,
-- so admin edits are never overwritten on later startups.
UPDATE quests SET max_participants = 500  WHERE id = 'ampyfly-genesis-alpha' AND max_participants IS NULL;
UPDATE quests SET max_participants = 300  WHERE id = 'fintech-q4-waitlist'   AND max_participants IS NULL;
UPDATE quests SET max_participants = 1500 WHERE id = 'nda-app-download'      AND max_participants IS NULL;
UPDATE quests SET max_participants = 2000 WHERE id = 'nda-social-growth'     AND max_participants IS NULL;
UPDATE quests SET max_participants = 150  WHERE id = 'kgen-ai-testers'       AND max_participants IS NULL;
UPDATE quests SET max_participants = 250  WHERE id = 'spike-gam3gg-vol2'     AND max_participants IS NULL;
UPDATE quests SET max_participants = 300  WHERE id = 'kgen-yoruba-clan'      AND max_participants IS NULL;

-- Payout integrity: a submission's XP/approved_count reward is granted once.
-- Idempotent migration; existing approved submissions were already counted
-- under the old code, so mark them rewarded to prevent double-counting.
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS rewarded BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE submissions SET rewarded = TRUE WHERE status = 'APPROVED' AND rewarded = FALSE;

-- Pre-launch fix pack (all idempotent; server runs this file on startup).

-- Earned-$ crediting: reward per approved participant.
ALTER TABLE quests ADD COLUMN IF NOT EXISTS reward_usd_per_participant NUMERIC(10, 2);
UPDATE quests
SET reward_usd_per_participant = ROUND(prize_usd / max_participants, 2)
WHERE reward_usd_per_participant IS NULL
  AND prize_usd > 0 AND max_participants IS NOT NULL AND max_participants > 0;
UPDATE quests SET reward_usd_per_participant = 0 WHERE reward_usd_per_participant IS NULL;
ALTER TABLE quests ALTER COLUMN reward_usd_per_participant SET DEFAULT 0;

-- Earned-XP crediting: XP prize is a total pool, like dollars.
ALTER TABLE quests ADD COLUMN IF NOT EXISTS reward_xp_per_participant INTEGER;
UPDATE quests
SET reward_xp_per_participant = FLOOR(prize_xp / max_participants)
WHERE reward_xp_per_participant IS NULL
  AND prize_xp > 0 AND max_participants IS NOT NULL AND max_participants > 0;
UPDATE quests SET reward_xp_per_participant = 0 WHERE reward_xp_per_participant IS NULL;
ALTER TABLE quests ALTER COLUMN reward_xp_per_participant SET DEFAULT 0;

-- One upvote per user per Alpha post.
CREATE TABLE IF NOT EXISTS alpha_upvotes (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alpha_post_id UUID NOT NULL REFERENCES alpha_posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, alpha_post_id)
);

-- Password reset tokens (SHA-256 hash only, single-use, short expiry).
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS password_reset_tokens_user_idx ON password_reset_tokens(user_id);

-- Feature pack: editable live quests + completed-state versioning,
-- screenshot proof, and profile pictures (all idempotent).
ALTER TABLE quests ADD COLUMN IF NOT EXISTS tasks_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS quest_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS proof_image TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- Live copy fixes (2026-12-18, approved): stale/unbuilt verification claims.
-- Each UPDATE is guarded by the exact old value, so it applies once and never
-- overwrites later admin edits. Summary/highlights only; tasks untouched.
UPDATE quests
SET summary = 'Claim Founding Member status, verify your Human Pass, and drop your first sector Alpha to unlock Season 1 Tier 2 cash pools.'
WHERE id = 'ampyfly-genesis-alpha'
  AND summary = 'Claim Founding Member status, verify your 4-Layer Human Pass, and drop your first sector Alpha to unlock Season 1 Tier 2 cash pools.';

UPDATE quests
SET highlights = (
  SELECT COALESCE(jsonb_agg(
    CASE elem #>> '{}'
      WHEN '7,000 XP Only Reward' THEN '"11,200 XP Reward Pool"'::jsonb
      WHEN '4-Layer Anti-Bot Verified' THEN '"Bot-Verified Sign-Up"'::jsonb
      ELSE elem
    END ORDER BY ord), '[]'::jsonb)
  FROM jsonb_array_elements(highlights) WITH ORDINALITY AS t(elem, ord)
)
WHERE id = 'ampyfly-genesis-alpha'
  AND (highlights @> '["7,000 XP Only Reward"]'::jsonb
       OR highlights @> '["4-Layer Anti-Bot Verified"]'::jsonb);

UPDATE quests
SET summary = '7-day mobile app install, verified signup, and community retention sprint delivering 1,500 real human installs, each one Scout-QA reviewed.'
WHERE id = 'nda-app-download'
  AND summary = '7-day mobile app install, verified signup, and community retention sprint delivering 1,500 real human installs with zero duplicate device clusters.';

UPDATE quests
SET highlights = (
  SELECT COALESCE(jsonb_agg(
    CASE elem #>> '{}'
      WHEN 'Device-Fingerprint Clean' THEN '"Scout-QA Reviewed"'::jsonb
      ELSE elem
    END ORDER BY ord), '[]'::jsonb)
  FROM jsonb_array_elements(highlights) WITH ORDINALITY AS t(elem, ord)
)
WHERE id = 'nda-app-download'
  AND highlights @> '["Device-Fingerprint Clean"]'::jsonb;

-- Telegram join verification (env-gated; additive only).
-- One Telegram account per Ampyfly account (partial unique index).
ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_username TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_telegram_id_unique
  ON users(telegram_id) WHERE telegram_id IS NOT NULL;

-- Short-lived, single-use account-link tokens (SHA-256 hash only).
CREATE TABLE IF NOT EXISTS telegram_link_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS telegram_link_tokens_user_idx ON telegram_link_tokens(user_id);

-- Server-side record of getChatMember checks; submission requires a
-- 'verified' row for every Telegram Join task on the quest.
CREATE TABLE IF NOT EXISTS telegram_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  telegram_chat TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('verified', 'not_joined')),
  checked_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, quest_id, task_id)
);
CREATE INDEX IF NOT EXISTS telegram_verifications_user_idx ON telegram_verifications(user_id);

-- Genesis: add Telegram Join auto-verify tasks (Slake approved 2026-12-18).
-- Guarded + idempotent: appends only if no @ampyfly telegram task exists yet,
-- and bumps tasks_version only in that same UPDATE, so reruns never re-bump
-- or duplicate. Completed users see "New tasks added" and may resubmit.
UPDATE quests
SET tasks = tasks || '[
  {"id":"t6","type":"telegram_join","platform":"Telegram","title":"Join @ampyfly on Telegram","url":"https://t.me/ampyfly","xp":5,"verifyMode":"Telegram Join (auto-verify)","telegram_chat":"@ampyfly"},
  {"id":"t7","type":"telegram_join","platform":"Telegram","title":"Join Flyers Lounge on Telegram","url":"https://t.me/ampyflylounge","xp":5,"verifyMode":"Telegram Join (auto-verify)","telegram_chat":"@ampyflylounge"}
]'::jsonb,
    tasks_version = COALESCE(tasks_version, 1) + 1
WHERE id = 'ampyfly-genesis-alpha'
  AND title = 'AMPYFLY Genesis Alpha & Human Pass'
  AND NOT (tasks @> '[{"telegram_chat":"@ampyfly"}]'::jsonb);

-- Payout ledger / mark-as-paid (Slake request 2026-12-19, additive only).
-- Approval sets payout_amount_usd from the quest reward; admin can edit it
-- per submission (leaderboard-split contests) and mark paid/pending.
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS payout_status TEXT NOT NULL DEFAULT 'unpaid';
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS payout_amount_usd NUMERIC(12,2);
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS payout_tx TEXT;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS payout_note TEXT;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='submissions_payout_status_check') THEN
    ALTER TABLE submissions ADD CONSTRAINT submissions_payout_status_check
      CHECK (payout_status IN ('unpaid','paid'));
  END IF;
END $$;
-- Historical approved submissions: amount owed = quest reward.
UPDATE submissions s SET payout_amount_usd = COALESCE(q.reward_usd_per_participant,0)
FROM quests q WHERE q.id = s.quest_id
  AND s.status='APPROVED' AND s.payout_amount_usd IS NULL;
-- Legacy campaigns (Slake, 2026-12-19): past/ENDED campaigns are treated as
-- already paid; payout tracking starts with new real-pool campaigns. Guarded
-- to submissions created before the payout ledger existed (2026-12-19 WAT =
-- 2026-12-18 23:00 UTC) so a future campaign that ends with genuinely
-- pending payouts is never auto-settled. The note/paid_at guards mean an
-- admin Undo Paid (which stamps 'Marked unpaid by admin') is never re-marked
-- on rerun.
UPDATE submissions s
SET payout_status = 'paid',
    paid_at = COALESCE(s.paid_at, s.created_at, NOW()),
    payout_note = 'Legacy campaign — marked paid'
FROM quests q
WHERE q.id = s.quest_id
  AND q.status = 'ENDED'
  AND s.status = 'APPROVED'
  AND s.payout_status = 'unpaid'
  AND s.paid_at IS NULL
  AND s.payout_note IS NULL
  AND s.created_at < TIMESTAMPTZ '2026-12-18 23:00:00+00';
CREATE INDEX IF NOT EXISTS submissions_payout_idx ON submissions(quest_id, payout_status);

-- v1.2 Alpha Social (additive only; preview shares the live DB, so nothing
-- here renames/drops/retypes existing data and the v1.1 production code
-- keeps working against this schema).
-- Alpha post images are stored as size-capped data URLs (same precedent as
-- screenshot proof / avatars); hidden is the moderation soft-hide flag.
ALTER TABLE alpha_posts ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE alpha_posts ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE alpha_posts ADD COLUMN IF NOT EXISTS author_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

-- Replies to Alpha posts. Deleting a post cascades to its replies.
CREATE TABLE IF NOT EXISTS alpha_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  alpha_post_id UUID NOT NULL REFERENCES alpha_posts(id) ON DELETE CASCADE,
  author_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  author_handle TEXT NOT NULL,
  content TEXT NOT NULL,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS alpha_replies_post_idx ON alpha_replies(alpha_post_id, created_at);
CREATE INDEX IF NOT EXISTS alpha_posts_sector_created_idx ON alpha_posts(sector, created_at DESC);

-- Campaign deep links + multi-image proof (Slake, 2026-12-29; additive only).
-- Deep links need no column: the quest id in ?quest=<id> is the slug.
-- proof_images holds up to 12 compressed data-URL screenshots (JSONB array);
-- proof_image keeps the first image for backwards compatibility / exports.
-- Clients compress before upload (see public/index.html) so a 12-image bundle
-- is capped well under the raw 10MB selection limit; never store raw originals.
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS proof_images JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Naira / dollar campaigns + balance display (Slake, 2026-12-29; additive).
-- A campaign is priced natively in ONE currency: e.g. Phoenix MFB pays
-- NGN 1,000 per approved user, stored exactly as prize/reward amounts in
-- NGN, never as a rounded dollar conversion. prize_usd /
-- reward_usd_per_participant / payout_amount_usd stay as USD equivalents
-- (converted at the campaign's own fx_rate) for legacy totals and exports.
-- fx_rate_ngn_per_usd is set by admin per campaign (default 1400) and only
-- drives display conversion + USD equivalents; native amounts never drift.
ALTER TABLE quests ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD';
ALTER TABLE quests ADD COLUMN IF NOT EXISTS prize_amount NUMERIC(14,2);
ALTER TABLE quests ADD COLUMN IF NOT EXISTS reward_amount_per_participant NUMERIC(14,2);
ALTER TABLE quests ADD COLUMN IF NOT EXISTS fx_rate_ngn_per_usd NUMERIC(12,4) NOT NULL DEFAULT 1400;
UPDATE quests SET prize_amount = COALESCE(prize_usd,0) WHERE prize_amount IS NULL;
UPDATE quests SET reward_amount_per_participant = COALESCE(reward_usd_per_participant,0)
  WHERE reward_amount_per_participant IS NULL;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS payout_amount NUMERIC(14,2);
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS payout_currency TEXT NOT NULL DEFAULT 'USD';
UPDATE submissions SET payout_amount = payout_amount_usd
  WHERE payout_amount IS NULL AND payout_amount_usd IS NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_currency TEXT NOT NULL DEFAULT 'USD';

-- Gems ledger (Season 2 preview, Slake 2027-01-02; additive only).
-- 100 Gems = $1 in-app value; earn from Ads + Bounties; in-app credit,
-- not cash/crypto. Endpoints are env-gated (GEMS_PREVIEW=1, Preview only).
CREATE TABLE IF NOT EXISTS gems_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL CHECK (delta <> 0),
  source TEXT NOT NULL CHECK (source IN ('ad','bounty','admin_test','spend','adjustment')),
  ref_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved','pending','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS gems_ledger_user_idx ON gems_ledger(user_id, created_at DESC);
