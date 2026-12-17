import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pg from 'pg';
import nodemailer from 'nodemailer';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'ampyflybusiness@gmail.com').toLowerCase();
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || '';
const BRIEF_TO_EMAIL = process.env.BRIEF_TO_EMAIL || 'ampyflybusiness@gmail.com';
const TURNSTILE_SITE_KEY = process.env.TURNSTILE_SITE_KEY || '';
const TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY || '';
const APP_URL = (process.env.APP_URL || '').replace(/\/$/, '');
const EMAIL_FROM = process.env.EMAIL_FROM || 'AMPYFLY <onboarding@resend.dev>';

// ---------- Default Seed Data ----------
const SEED_QUESTS = [
  {
    id: 'ampyfly-genesis-alpha',
    title: 'AMPYFLY Genesis Alpha & Human Pass',
    brand: 'AMPYFLY',
    sector: 'Ecosystem',
    status: 'LIVE',
    prize_usd: 0,
    prize_xp: 7000,
    participants: 342,
    max_participants: 500,
    reward_usd_per_participant: 0,
    reward_xp_per_participant: 14,
    approved_count: 298,
    duration: '14 Days',
    nda_protected: false,
    accent: '#38BDF8',
    summary: 'Claim Founding Member status, build your Human Pass, and drop your first sector Alpha to unlock Season 1 Tier 2 cash pools.',
    highlights: ['7,000 XP Only Reward', 'Unlocks Tier 2 Cash Quests', 'Scout QA Reviewed'],
    tasks: [
      { id: 't1', type: 'social_follow', platform: 'X (Twitter)', title: 'Follow @AMPYFLY on X', url: 'https://x.com/AMPYFLY', xp: 1200, verifyMode: 'Follow & Verify' },
      { id: 't2', type: 'social_engage', platform: 'X (Twitter)', title: 'Like & Repost Launch Thread', url: 'https://x.com/AMPYFLY', xp: 1400, verifyMode: 'Post URL Proof' },
      { id: 't3', type: 'alpha_post', platform: 'AMPYFLY Alpha', title: 'Publish 1 Verified Sector Alpha Post', url: '#alpha', xp: 1800, verifyMode: 'Auto-Checked' },
      { id: 't4', type: 'clan_referral', platform: 'Clan System', title: 'Invite 2 Verified Humans via Referral Link', url: '#profile', xp: 1600, verifyMode: 'Referral Code' },
      { id: 't5', type: 'secret_keyword', platform: 'Verification Check', title: 'Enter Genesis Verification Keyword (AMPYFLY)', url: '', xp: 1000, keyword: 'AMPYFLY', verifyMode: 'Instant Check' }
    ]
  },
  {
    id: 'kgen-yoruba-clan',
    title: 'KGEN Yoruba Task — Clan Growth',
    brand: 'KGEN',
    sector: 'AI & Gaming',
    status: 'ENDED',
    prize_usd: 800,
    prize_xp: 1000,
    participants: 282,
    max_participants: 300,
    reward_usd_per_participant: 2.67,
    reward_xp_per_participant: 3,
    approved_count: 205,
    duration: '12 Days',
    nda_protected: false,
    accent: '#22C55E',
    summary: 'Built and mobilized a dedicated Yoruba language task clan inside KGEN, converting 282 clan members into 220 active participants and 205 fully approved completions.',
    highlights: ['282 Clan Members', '220 Active Participants', '205 Approved (93.2% QA)'],
    tasks: [
      { id: 'ky1', type: 'clan_referral', platform: 'KGEN Clan', title: 'Join Verified AMPYFLY Yoruba Clan', url: '', xp: 300, verifyMode: 'Clan ID' },
      { id: 'ky2', type: 'ai_capture', platform: 'KGEN AI', title: 'Submit Yoruba Voice & Language Prompts', url: '', xp: 700, verifyMode: 'Scout QA Audit' }
    ]
  },
  {
    id: 'spike-gam3gg-vol2',
    title: 'Spike Gam3gg Vote — Vol. 2: Africa',
    brand: 'Gam3gg / Spike',
    sector: 'Gaming',
    status: 'ENDED',
    prize_usd: 440,
    prize_xp: 3000,
    participants: 205,
    max_participants: 250,
    reward_usd_per_participant: 1.76,
    reward_xp_per_participant: 12,
    approved_count: 205,
    duration: '5 Days',
    nda_protected: false,
    accent: '#FF5733',
    summary: 'Coordinated community voters and regional gaming creators across WhatsApp and X—delivering 205 verified votes, 22+ UGC creator posts, and 20,000+ organic X impressions.',
    highlights: ['205 Verified Votes', '22+ Creator Assets', '20,000+ X Impressions'],
    tasks: [
      { id: 'sg1', type: 'voting_poll', platform: 'Gam3gg', title: 'Cast & Screenshot Verified Creator Vote', url: '', xp: 1500, verifyMode: 'Proof Screenshot' },
      { id: 'sg2', type: 'ugc_proof', platform: 'X (Twitter)', title: 'Publish Gaming Creator Support Post', url: '', xp: 1500, verifyMode: 'Link Audit' }
    ]
  },
  {
    id: 'kgen-ai-testers',
    title: 'KGEN AI Platform — Early Tester Sprint',
    brand: 'KGEN AI',
    sector: 'AI',
    status: 'ENDED',
    prize_usd: 800,
    prize_xp: 1000,
    participants: 120,
    max_participants: 150,
    reward_usd_per_participant: 5.33,
    reward_xp_per_participant: 6,
    approved_count: 120,
    duration: '3 Weeks',
    nda_protected: false,
    accent: '#A855F7',
    summary: 'Recruited, onboarded, and retained 120 active first-wave testers for the KGEN AI platform through direct WhatsApp distribution channels and guided onboarding checklists.',
    highlights: ['120 Active Early Testers', 'Direct WhatsApp Activation', '100% Verified Onboarding'],
    tasks: [
      { id: 'ka1', type: 'app_download', platform: 'KGEN AI', title: 'Complete Early Tester Account Setup', url: '', xp: 500, verifyMode: 'UID Verification' },
      { id: 'ka2', type: 'ugc_proof', platform: 'Feedback Form', title: 'Submit Structured Bug & UX Report', url: '', xp: 500, verifyMode: 'Scout Audit' }
    ]
  },
  {
    id: 'nda-social-growth',
    title: 'Undisclosed Social Growth (Followers & Engagement)',
    brand: 'NDA Partner',
    sector: 'Web3 & Social',
    status: 'ENDED',
    prize_usd: 600,
    prize_xp: 2000,
    participants: 2000,
    max_participants: 2000,
    reward_usd_per_participant: 0.30,
    reward_xp_per_participant: 1,
    approved_count: 1910,
    duration: '4 Days',
    nda_protected: true,
    accent: '#F59E0B',
    summary: 'High-velocity 96-hour social awareness and authentic engagement sprint mobilizing 2,000 verified human accounts under strict client NDA.',
    highlights: ['2,000 Verified Participants', '4-Day High-Velocity Sprint', 'NDA-Protected Audit'],
    tasks: [
      { id: 'ns1', type: 'social_follow', platform: 'X / Socials', title: 'Follow & Engage Partner Launch Posts', url: '', xp: 1000, verifyMode: 'Link Audit' },
      { id: 'ns2', type: 'ugc_proof', platform: 'Community', title: 'Quote-Post with Organic Takeaway', url: '', xp: 1000, verifyMode: 'Scout QA Audit' }
    ]
  },
  {
    id: 'nda-app-download',
    title: 'Undisclosed App Download & Community Growth',
    brand: 'NDA Partner',
    sector: 'Fintech & Mobile',
    status: 'ENDED',
    prize_usd: 650,
    prize_xp: 1500,
    participants: 1500,
    max_participants: 1500,
    reward_usd_per_participant: 0.43,
    reward_xp_per_participant: 1,
    approved_count: 1435,
    duration: '7 Days',
    nda_protected: true,
    accent: '#06B6D4',
    summary: '7-day mobile app install, verified signup, and community retention sprint delivering 1,500 real human installs with proof reviewed for every install.',
    highlights: ['1,500 Verified Installs', '7-Day Sprint Window', 'Proof Reviewed Per Install'],
    tasks: [
      { id: 'na1', type: 'app_download', platform: 'iOS / Android', title: 'Install App & Complete Onboarding', url: '', xp: 900, verifyMode: 'Install Proof' },
      { id: 'na2', type: 'social_follow', platform: 'Community Hub', title: 'Join Official Community & Verify Role', url: '', xp: 600, verifyMode: 'Role Check' }
    ]
  },
  {
    id: 'fintech-q4-waitlist',
    title: 'Fintech Q4 Beta Waitlist Sprint',
    brand: 'Partner Reveal Soon',
    sector: 'Fintech',
    status: 'UPCOMING',
    prize_usd: 1200,
    prize_xp: 2500,
    participants: 0,
    max_participants: 300,
    reward_usd_per_participant: 4.00,
    reward_xp_per_participant: 8,
    approved_count: 0,
    duration: '7 Days',
    nda_protected: false,
    accent: '#38BDF8',
    summary: 'Priority waitlist, early mobile testing, and short-form creator UGC blitz reserved for Tier 2 Verified Humans on AMPYFLY.',
    highlights: ['$1,200 USDC + 2,500 XP', 'Tier 2 Human Pass Priority', 'Launching Soon'],
    tasks: [
      { id: 'fq1', type: 'site_visit', platform: 'Web Waitlist', title: 'Reserve Early Access Spot (15s Visit)', url: '', xp: 1000, verifyMode: 'Webhook Check' },
      { id: 'fq2', type: 'ugc_proof', platform: 'X / TikTok', title: 'Create 30s Product Walkthrough Clip', url: '', xp: 1500, verifyMode: 'Scout QA' }
    ]
  }
];

const SEED_ALPHA = [
  {
    id: 'a1',
    author_name: 'Tunde Plays',
    author_handle: '@tundeplays',
    sector: 'Gaming',
    content: 'Mobile esports titles targeting African creator clans are seeing 3x higher Day-7 retention when quests reward squad milestones instead of single clicks.',
    upvotes: 42,
    created_at: new Date(Date.now() - 3600 * 1000 * 5).toISOString()
  },
  {
    id: 'a2',
    author_name: 'Zara AI',
    author_handle: '@zara_builds',
    sector: 'AI',
    content: 'Local language voice datasets (Yoruba, Hausa, Pidgin, Swahili) are the hottest B2B demand in AI right now. Verified human clans have a massive edge here.',
    upvotes: 67,
    created_at: new Date(Date.now() - 3600 * 1000 * 14).toISOString()
  }
];

// Participant capacity: null/omitted/'' = no cap; otherwise a positive integer.
function parseMaxParticipants(value) {
  if (value === undefined || value === null || value === '') return { ok: true, value: null };
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) return { ok: false, value: null };
  return { ok: true, value: num };
}

function questIsFull(quest) {
  if (!quest) return false;
  const cap = quest.max_participants;
  return cap !== null && cap !== undefined && Number(quest.participants || 0) >= Number(cap);
}

function parseRewardPerParticipant(value, prizeUsd, maxParticipants) {
  if (value === undefined || value === null || value === '') {
    const pool = Number(prizeUsd || 0);
    const cap = Number(maxParticipants || 0);
    return { ok: true, value: pool > 0 && cap > 0 ? Math.round((pool / cap) * 100) / 100 : 0 };
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return { ok: false, value: 0 };
  return { ok: true, value: Math.round(num * 100) / 100 };
}

function parseRewardXpPerParticipant(value, prizeXp, maxParticipants) {
  if (value === undefined || value === null || value === '') {
    const pool = Number(prizeXp || 0);
    const cap = Number(maxParticipants || 0);
    return { ok: true, value: pool > 0 && cap > 0 ? Math.floor(pool / cap) : 0 };
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) return { ok: false, value: 0 };
  return { ok: true, value: num };
}

// ---------- Storage Layer (Postgres or Local JSON Fallback) ----------
const usePg = Boolean(process.env.DATABASE_URL);
let pool = null;

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');

function loadLocalDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const initial = { users: [], quests: SEED_QUESTS, submissions: [], alpha_posts: SEED_ALPHA, alpha_upvotes: [], password_reset_tokens: [], brand_briefs: [] };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  const db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  // Backfill seed capacities in older local DBs, without overwriting admin edits.
  let changed = false;
  for (const quest of db.quests || []) {
    if (quest.max_participants === undefined) {
      const seed = SEED_QUESTS.find(q => q.id === quest.id);
      quest.max_participants = seed ? seed.max_participants : null;
      changed = true;
    }
  }
  // Payout integrity backfill: submissions approved under older code were
  // already counted, so mark them rewarded to prevent double-counting.
  for (const sub of db.submissions || []) {
    if (sub.rewarded === undefined) {
      sub.rewarded = String(sub.status || '').toUpperCase() === 'APPROVED';
      changed = true;
    }
  }
  for (const quest of db.quests || []) {
    if (quest.reward_usd_per_participant === undefined || quest.reward_usd_per_participant === null) {
      const seed = SEED_QUESTS.find(q => q.id === quest.id);
      quest.reward_usd_per_participant = seed
        ? seed.reward_usd_per_participant
        : parseRewardPerParticipant(null, quest.prize_usd, quest.max_participants).value;
      changed = true;
    }
  }
  for (const quest of db.quests || []) {
    if (quest.reward_xp_per_participant === undefined || quest.reward_xp_per_participant === null) {
      const seed = SEED_QUESTS.find(q => q.id === quest.id);
      quest.reward_xp_per_participant = seed
        ? seed.reward_xp_per_participant
        : parseRewardXpPerParticipant(null, quest.prize_xp, quest.max_participants).value;
      changed = true;
    }
  }
  if (!Array.isArray(db.alpha_upvotes)) { db.alpha_upvotes = []; changed = true; }
  if (!Array.isArray(db.password_reset_tokens)) { db.password_reset_tokens = []; changed = true; }
  if (changed) fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
  return db;
}

function saveLocalDb(db) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

async function initDb() {
  if (!usePg) {
    loadLocalDb();
    console.log('[AMPYFLY] Using local JSON storage at data/db.json (set DATABASE_URL for PostgreSQL/Supabase)');
    return;
  }
  pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: IS_PROD ? { rejectUnauthorized: false } : false
  });
  const schemaPath = path.join(__dirname, '..', 'schema.sql');
  if (fs.existsSync(schemaPath)) {
    await pool.query(fs.readFileSync(schemaPath, 'utf8'));
  }
  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM quests');
  if (rows[0].count === 0) {
    for (const q of SEED_QUESTS) {
      await pool.query(
        `INSERT INTO quests (id, title, brand, sector, status, prize_usd, prize_xp, participants, max_participants, reward_usd_per_participant, reward_xp_per_participant, approved_count, duration, nda_protected, accent, summary, highlights, tasks)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) ON CONFLICT (id) DO NOTHING`,
        [q.id, q.title, q.brand, q.sector, q.status, q.prize_usd, q.prize_xp, q.participants, q.max_participants ?? null, q.reward_usd_per_participant ?? 0, q.reward_xp_per_participant ?? 0, q.approved_count, q.duration, q.nda_protected, q.accent, q.summary, JSON.stringify(q.highlights), JSON.stringify(q.tasks)]
      );
    }
    for (const a of SEED_ALPHA) {
      await pool.query(
        `INSERT INTO alpha_posts (author_name, author_handle, sector, content, upvotes) VALUES ($1,$2,$3,$4,$5)`,
        [a.author_name, a.author_handle, a.sector, a.content, a.upvotes]
      );
    }
  }
  console.log('[AMPYFLY] Connected to PostgreSQL database');
}

// ---------- App & Security Middleware ----------
const app = express();
app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: false
}));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Serverless (Vercel): make sure the database schema and seeds are ready before any request.
const dbReady = initDb().catch((err) => {
  console.error('[AMPYFLY] Database init failed:', err.message);
  throw err;
});
app.use(async (req, res, next) => {
  try {
    await dbReady;
    next();
  } catch (err) {
    res.status(500).json({ error: 'Database unavailable. Check DATABASE_URL.' });
  }
});

const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes.' }
});

const publicApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 150,
  standardHeaders: 'draft-8',
  legacyHeaders: false
});

app.use('/api', publicApiLimiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' }
});
const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many password reset requests. Please wait a few minutes.' }
});
const submissionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many submissions. Please wait before submitting more proof.' }
});
const alphaLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many Alpha posts. Please wait before posting again.' }
});
const briefLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many briefs submitted. Please wait before sending another.' }
});

const turnstileEnabled = () => Boolean(TURNSTILE_SITE_KEY && TURNSTILE_SECRET_KEY);
const emailConfigured = () => Boolean(
  process.env.RESEND_API_KEY ||
  (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
);

// Honeypot: real users never fill the hidden "website" field.
function honeypotTripped(req) {
  return Boolean(String(req.body?.website || '').trim());
}

// Cloudflare Turnstile (free). Env-gated: passes when not configured so the
// site keeps working before keys are set in Vercel.
async function verifyTurnstile(req, action) {
  if (!TURNSTILE_SECRET_KEY) return { ok: true };
  const token = String(req.body?.['cf-turnstile-response'] || req.body?.turnstileToken || '').trim();
  if (!token) return { ok: false, status: 400, error: 'Please complete the human verification check and try again.' };
  try {
    const form = new URLSearchParams();
    form.set('secret', TURNSTILE_SECRET_KEY);
    form.set('response', token);
    if (req.ip) form.set('remoteip', req.ip);
    const verifyUrl = process.env.TURNSTILE_VERIFY_URL || 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
    const res = await fetch(verifyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
      signal: AbortSignal.timeout(8000)
    });
    const data = await res.json().catch(() => ({}));
    if (!data.success) {
      return { ok: false, status: 403, error: 'Human verification failed. Please retry the check and submit again.' };
    }
    if (action && data.action && data.action !== action) {
      return { ok: false, status: 403, error: 'Human verification failed. Please retry the check and submit again.' };
    }
    return { ok: true };
  } catch (err) {
    console.error('[AMPYFLY] Turnstile verification error:', err.message);
    return { ok: false, status: 403, error: 'Human verification could not be completed. Please try again.' };
  }
}

async function guardSpam(req, res, action) {
  if (honeypotTripped(req)) {
    res.status(400).json({ error: 'Spam check failed. Please reload the page and try again.' });
    return false;
  }
  const check = await verifyTurnstile(req, action);
  if (!check.ok) {
    res.status(check.status || 403).json({ error: check.error });
    return false;
  }
  return true;
}

async function sendEmail({ to, subject, text }) {
  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, text })
    });
    if (!res.ok) throw new Error(`Resend responded ${res.status}`);
    return true;
  }
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
    await transporter.sendMail({ from: EMAIL_FROM, to, subject, text });
    return true;
  }
  return false;
}

function appBaseUrl(req) {
  if (APP_URL) return APP_URL;
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return host ? `${proto}://${host}` : 'https://ampyfly.vercel.app';
}

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

async function createPasswordResetLink(user, req) {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
  if (usePg) {
    await pool.query(
      'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL',
      [user.id]
    );
    await pool.query(
      'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1,$2,$3)',
      [user.id, tokenHash, expiresAt]
    );
  } else {
    const db = loadLocalDb();
    for (const t of db.password_reset_tokens) {
      if (t.user_id === user.id && !t.used_at) t.used_at = new Date().toISOString();
    }
    db.password_reset_tokens.push({
      id: crypto.randomUUID(), user_id: user.id, token_hash: tokenHash,
      expires_at: expiresAt.toISOString(), used_at: null, created_at: new Date().toISOString()
    });
    saveLocalDb(db);
  }
  return {
    resetUrl: `${appBaseUrl(req)}/#reset-password?token=${token}`,
    expiresAt: expiresAt.toISOString()
  };
}

const COOKIE_OPTS = {
  httpOnly: true,
  secure: IS_PROD,
  sameSite: 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000
};

function requireAdmin(req, res, next) {
  const token = req.cookies.ampyfly_admin;
  if (!token) return res.status(401).json({ error: 'Admin authentication required' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    req.admin = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired admin session' });
  }
}

function getOptionalUser(req) {
  const token = req.cookies.ampyfly_user;
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

function requireUser(req, res) {
  const session = getOptionalUser(req);
  if (!session) {
    res.status(401).json({ error: 'Sign in required. Please sign in or create an account first.' });
    return null;
  }
  return session;
}

// ---------- Public config / health / SEO ----------
app.get('/api/config', (req, res) => {
  res.json({
    turnstileSiteKey: turnstileEnabled() ? TURNSTILE_SITE_KEY : null,
    turnstileEnabled: turnstileEnabled()
  });
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, db: usePg ? 'pg' : 'local', turnstile: turnstileEnabled(), email: emailConfigured() });
});

app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: https://ampyfly.vercel.app/sitemap.xml\n');
});

app.get('/sitemap.xml', (req, res) => {
  res.type('application/xml').send(
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    '  <url><loc>https://ampyfly.vercel.app/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>\n' +
    '</urlset>\n'
  );
});

// ---------- Admin Auth Routes (Hidden — No Public Links) ----------
app.post('/api/admin/login', adminLoginLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!ADMIN_PASSWORD_HASH) {
    return res.status(503).json({ error: 'ADMIN_PASSWORD_HASH is not configured on the server.' });
  }

  const emailMatches = email === ADMIN_EMAIL;
  const passMatches = await bcrypt.compare(password, ADMIN_PASSWORD_HASH);
  if (!emailMatches || !passMatches) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = jwt.sign({ role: 'admin', email }, JWT_SECRET, { expiresIn: '12h' });
  res.cookie('ampyfly_admin', token, { ...COOKIE_OPTS, maxAge: 12 * 60 * 60 * 1000 });
  res.json({ ok: true, email });
});

app.get('/api/admin/me', (req, res) => {
  const token = req.cookies.ampyfly_admin;
  if (!token) return res.json({ authenticated: false });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    return res.json({ authenticated: payload.role === 'admin', email: payload.email });
  } catch {
    return res.json({ authenticated: false });
  }
});

app.post('/api/admin/logout', (req, res) => {
  res.clearCookie('ampyfly_admin', COOKIE_OPTS);
  res.json({ ok: true });
});

// ---------- User Auth & Profile Routes ----------
app.post('/api/auth/register', authLimiter, async (req, res) => {
  if (!(await guardSpam(req, res, 'auth'))) return;
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const displayName = String(req.body.displayName || '').trim() || 'AMP Explorer';
  const rawHandle = String(req.body.handle || displayName.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'explorer');
  const handle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;

  if (!email || password.length < 6) {
    return res.status(400).json({ error: 'Valid email and 6+ character password required.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  if (usePg) {
    try {
      const { rows } = await pool.query(
        `INSERT INTO users (email, password_hash, display_name, handle) VALUES ($1,$2,$3,$4)
         RETURNING id, email, display_name, handle, bio, xp, earned_usd, trust_tier, wallets, socials`,
        [email, passwordHash, displayName, handle]
      );
      const user = rows[0];
      const token = jwt.sign({ id: user.id, email: user.email, handle: user.handle }, JWT_SECRET, { expiresIn: '7d' });
      res.cookie('ampyfly_user', token, COOKIE_OPTS);
      return res.status(201).json({ user });
    } catch {
      return res.status(409).json({ error: 'Email or handle already registered.' });
    }
  } else {
    const db = loadLocalDb();
    if (db.users.some(u => u.email === email || u.handle === handle)) {
      return res.status(409).json({ error: 'Email or handle already registered.' });
    }
    const user = {
      id: crypto.randomUUID(),
      email,
      password_hash: passwordHash,
      display_name: displayName,
      handle,
      bio: 'Verified AMPYFLY Quester & Alpha Hunter',
      xp: 0,
      earned_usd: 0,
      trust_tier: 1,
      wallets: { baseUsdc: '', solana: '', fiatRail: '' },
      socials: { x: '', telegram: '', discord: '', whatsapp: '' },
      created_at: new Date().toISOString()
    };
    db.users.push(user);
    saveLocalDb(db);
    const token = jwt.sign({ id: user.id, email: user.email, handle: user.handle }, JWT_SECRET, { expiresIn: '7d' });
    res.cookie('ampyfly_user', token, COOKIE_OPTS);
    const { password_hash, ...safeUser } = user;
    return res.status(201).json({ user: safeUser });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  if (!(await guardSpam(req, res, 'auth'))) return;
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  let user = null;
  if (usePg) {
    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    user = rows[0];
  } else {
    const db = loadLocalDb();
    user = db.users.find(u => u.email === email);
  }

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = jwt.sign({ id: user.id, email: user.email, handle: user.handle }, JWT_SECRET, { expiresIn: '7d' });
  res.cookie('ampyfly_user', token, COOKIE_OPTS);
  const { password_hash, ...safeUser } = user;
  res.json({ user: safeUser });
});

app.post('/api/auth/forgot-password', forgotPasswordLimiter, async (req, res) => {
  if (!(await guardSpam(req, res, 'forgot-password'))) return;
  const email = String(req.body.email || '').trim().toLowerCase();
  // Always generic success: never reveal whether an account exists.
  try {
    let user = null;
    if (email) {
      if (usePg) {
        const { rows } = await pool.query('SELECT id, email, display_name FROM users WHERE email = $1', [email]);
        user = rows[0] || null;
      } else {
        user = loadLocalDb().users.find(u => u.email === email) || null;
      }
    }
    if (user) {
      const { resetUrl } = await createPasswordResetLink(user, req);
      const sent = await sendEmail({
        to: user.email,
        subject: 'Reset your AMPYFLY password',
        text: `Hi ${user.display_name || 'there'},\n\nUse this link to reset your AMPYFLY password. It expires in 1 hour and can be used once:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`
      }).catch((err) => {
        console.error('[AMPYFLY] Password reset email failed:', err.message);
        return false;
      });
      if (!sent) {
        console.warn('[AMPYFLY] Password reset requested but no email provider is configured (set RESEND_API_KEY + EMAIL_FROM, or SMTP_HOST/SMTP_USER/SMTP_PASS). Admin can generate a reset link from User Data & Exports.');
      }
    }
  } catch (err) {
    console.error('[AMPYFLY] Forgot-password error:', err.message);
  }
  res.json({ ok: true, message: 'If an account exists for that email, a password reset link is on its way.' });
});

app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
  const token = String(req.body.token || '').trim();
  const password = String(req.body.password || '');
  if (!token) return res.status(400).json({ error: 'Reset link is missing its token. Please request a new link.' });
  if (password.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const passwordHash = await bcrypt.hash(password, 10);

  if (usePg) {
    const claim = await pool.query(
      `UPDATE password_reset_tokens SET used_at = NOW()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       RETURNING user_id`,
      [tokenHash]
    );
    const row = claim.rows[0];
    if (!row) return res.status(400).json({ error: 'This reset link is invalid, expired, or already used. Please request a new one.' });
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, row.user_id]);
    await pool.query(
      'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL',
      [row.user_id]
    );
    return res.json({ ok: true });
  }
  const db = loadLocalDb();
  const record = db.password_reset_tokens.find(t => t.token_hash === tokenHash);
  if (!record || record.used_at || new Date(record.expires_at).getTime() <= Date.now()) {
    return res.status(400).json({ error: 'This reset link is invalid, expired, or already used. Please request a new one.' });
  }
  const user = db.users.find(u => u.id === record.user_id);
  if (!user) return res.status(400).json({ error: 'This reset link is invalid, expired, or already used. Please request a new one.' });
  user.password_hash = passwordHash;
  for (const t of db.password_reset_tokens) {
    if (t.user_id === user.id && !t.used_at) t.used_at = new Date().toISOString();
  }
  saveLocalDb(db);
  res.json({ ok: true });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('ampyfly_user', COOKIE_OPTS);
  res.json({ ok: true });
});

app.get('/api/auth/me', async (req, res) => {
  const session = getOptionalUser(req);
  if (!session) return res.json({ user: null });
  if (usePg) {
    const { rows } = await pool.query(
      'SELECT id, email, display_name, handle, bio, xp, earned_usd, trust_tier, wallets, socials FROM users WHERE id = $1',
      [session.id]
    );
    return res.json({ user: rows[0] || null });
  }
  const db = loadLocalDb();
  const user = db.users.find(u => u.id === session.id);
  if (!user) return res.json({ user: null });
  const { password_hash, ...safeUser } = user;
  res.json({ user: safeUser });
});

app.patch('/api/auth/profile', async (req, res) => {
  const session = getOptionalUser(req);
  if (!session) return res.status(401).json({ error: 'Sign in required' });
  const { display_name, bio, wallets, socials } = req.body;

  if (usePg) {
    const { rows } = await pool.query(
      `UPDATE users SET display_name = COALESCE($1, display_name), bio = COALESCE($2, bio),
       wallets = COALESCE($3, wallets), socials = COALESCE($4, socials)
       WHERE id = $5
       RETURNING id, email, display_name, handle, bio, xp, earned_usd, trust_tier, wallets, socials`,
      [display_name, bio, wallets ? JSON.stringify(wallets) : null, socials ? JSON.stringify(socials) : null, session.id]
    );
    return res.json({ user: rows[0] });
  }
  const db = loadLocalDb();
  const user = db.users.find(u => u.id === session.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (display_name) user.display_name = display_name;
  if (bio !== undefined) user.bio = bio;
  if (wallets) user.wallets = { ...user.wallets, ...wallets };
  if (socials) user.socials = { ...user.socials, ...socials };
  saveLocalDb(db);
  const { password_hash, ...safeUser } = user;
  res.json({ user: safeUser });
});

// ---------- Quests Routes ----------
app.get('/api/quests', async (req, res) => {
  if (usePg) {
    const { rows } = await pool.query('SELECT * FROM quests ORDER BY created_at DESC');
    return res.json({ quests: rows });
  }
  res.json({ quests: loadLocalDb().quests });
});

app.post('/api/admin/quests', requireAdmin, async (req, res) => {
  const q = req.body;
  const capacity = parseMaxParticipants(q.max_participants);
  if (!capacity.ok) {
    return res.status(400).json({ error: 'Participants needed (max_participants) must be a positive whole number, or left empty for no cap.' });
  }
  const reward = parseRewardPerParticipant(q.reward_usd_per_participant, q.prize_usd, capacity.value);
  if (!reward.ok) {
    return res.status(400).json({ error: 'Reward $ per approved participant must be 0 or more.' });
  }
  const rewardXp = parseRewardXpPerParticipant(q.reward_xp_per_participant, q.prize_xp, capacity.value);
  if (!rewardXp.ok) {
    return res.status(400).json({ error: 'Reward XP per approved participant must be a whole number, 0 or more.' });
  }
  const id = q.id || `${String(q.title || 'quest').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
  const quest = {
    id,
    title: String(q.title || 'Untitled Sprint').trim(),
    brand: String(q.brand || 'AMPYFLY Partner').trim(),
    sector: String(q.sector || 'Web3').trim(),
    status: ['LIVE', 'ENDED', 'UPCOMING'].includes(q.status) ? q.status : 'LIVE',
    prize_usd: Number(q.prize_usd || 0),
    prize_xp: Number(q.prize_xp || 1000),
    participants: Number(q.participants || 0),
    max_participants: capacity.value,
    reward_usd_per_participant: reward.value,
    reward_xp_per_participant: rewardXp.value,
    approved_count: Number(q.approved_count || 0),
    duration: String(q.duration || '7 Days'),
    nda_protected: Boolean(q.nda_protected),
    accent: String(q.accent || '#38BDF8'),
    summary: String(q.summary || ''),
    highlights: Array.isArray(q.highlights) ? q.highlights : [],
    tasks: Array.isArray(q.tasks) ? q.tasks : []
  };

  if (usePg) {
    await pool.query(
      `INSERT INTO quests (id, title, brand, sector, status, prize_usd, prize_xp, participants, max_participants, reward_usd_per_participant, reward_xp_per_participant, approved_count, duration, nda_protected, accent, summary, highlights, tasks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [quest.id, quest.title, quest.brand, quest.sector, quest.status, quest.prize_usd, quest.prize_xp, quest.participants, quest.max_participants, quest.reward_usd_per_participant, quest.reward_xp_per_participant, quest.approved_count, quest.duration, quest.nda_protected, quest.accent, quest.summary, JSON.stringify(quest.highlights), JSON.stringify(quest.tasks)]
    );
  } else {
    const db = loadLocalDb();
    db.quests.unshift(quest);
    saveLocalDb(db);
  }
  res.status(201).json({ quest });
});

app.patch('/api/admin/quests/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const hasCapacity = Object.prototype.hasOwnProperty.call(req.body, 'max_participants');
  const capacity = hasCapacity ? parseMaxParticipants(req.body.max_participants) : null;
  if (hasCapacity && !capacity.ok) {
    return res.status(400).json({ error: 'Participants needed (max_participants) must be a positive whole number, or empty to clear the cap.' });
  }
  const hasReward = Object.prototype.hasOwnProperty.call(req.body, 'reward_usd_per_participant');
  const rewardPatch = hasReward ? parseRewardPerParticipant(req.body.reward_usd_per_participant, 0, null) : null;
  if (hasReward && (req.body.reward_usd_per_participant === '' || req.body.reward_usd_per_participant === null || !rewardPatch.ok)) {
    return res.status(400).json({ error: 'Reward $ per approved participant must be 0 or more.' });
  }
  const hasRewardXp = Object.prototype.hasOwnProperty.call(req.body, 'reward_xp_per_participant');
  const rewardXpPatch = hasRewardXp ? parseRewardXpPerParticipant(req.body.reward_xp_per_participant, 0, null) : null;
  if (hasRewardXp && (req.body.reward_xp_per_participant === '' || req.body.reward_xp_per_participant === null || !rewardXpPatch.ok)) {
    return res.status(400).json({ error: 'Reward XP per approved participant must be a whole number, 0 or more.' });
  }
  if (status !== undefined && !['LIVE', 'ENDED', 'UPCOMING'].includes(status)) {
    return res.status(400).json({ error: 'Status must be LIVE, ENDED or UPCOMING.' });
  }
  if (usePg) {
    const { rows } = await pool.query(
      `UPDATE quests
       SET status = COALESCE($1, status),
           max_participants = CASE WHEN $3 THEN $2 ELSE max_participants END,
           reward_usd_per_participant = CASE WHEN $6 THEN $5 ELSE reward_usd_per_participant END,
           reward_xp_per_participant = CASE WHEN $8 THEN $7 ELSE reward_xp_per_participant END
       WHERE id = $4
       RETURNING *`,
      [status ?? null, hasCapacity ? capacity.value : null, hasCapacity, id,
       hasReward ? rewardPatch.value : null, hasReward,
       hasRewardXp ? rewardXpPatch.value : null, hasRewardXp]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Quest not found.' });
    return res.json({ ok: true, quest: rows[0] });
  }
  const db = loadLocalDb();
  const target = db.quests.find(q => q.id === id);
  if (!target) return res.status(404).json({ error: 'Quest not found.' });
  if (status) target.status = status;
  if (hasCapacity) target.max_participants = capacity.value;
  if (hasReward) target.reward_usd_per_participant = rewardPatch.value;
  if (hasRewardXp) target.reward_xp_per_participant = rewardXpPatch.value;
  saveLocalDb(db);
  res.json({ ok: true, quest: target });
});

app.delete('/api/admin/quests/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  if (usePg) {
    await pool.query('DELETE FROM quests WHERE id = $1', [id]);
  } else {
    const db = loadLocalDb();
    db.quests = db.quests.filter(q => q.id !== id);
    saveLocalDb(db);
  }
  res.json({ ok: true });
});

// ---------- Proof Submissions & Admin QA ----------
app.post('/api/submissions', submissionLimiter, async (req, res) => {
  const session = requireUser(req, res);
  if (!session) return;
  if (!(await guardSpam(req, res, 'submission'))) return;
  const { quest_id, proof_url, proof_note, completed_task_ids } = req.body;
  if (!quest_id) return res.status(400).json({ error: 'Campaign is required.' });
  if (!String(proof_url || '').trim()) return res.status(400).json({ error: 'Enter a proof link first.' });

  const entry = {
    id: crypto.randomUUID(),
    quest_id,
    user_id: session.id,
    user_handle: session.handle,
    proof_url: String(proof_url || '').trim(),
    proof_note: String(proof_note || '').trim(),
    completed_task_ids: Array.isArray(completed_task_ids) ? completed_task_ids : [],
    status: 'PENDING',
    rewarded: false,
    created_at: new Date().toISOString()
  };

  if (usePg) {
    const dup = await pool.query(
      `SELECT id, status FROM submissions
       WHERE quest_id = $1 AND lower(user_handle) = lower($2) AND status IN ('PENDING', 'APPROVED')
       LIMIT 1`,
      [quest_id, session.handle]
    );
    if (dup.rows[0]) {
      return res.status(409).json({
        error: dup.rows[0].status === 'APPROVED'
          ? 'You already have an approved submission for this sprint.'
          : 'You already have a submission in review for this sprint. Scout QA will update you soon.'
      });
    }
    // Claim a spot atomically: only increment while under capacity, so two
    // simultaneous submissions cannot both take the last spot.
    const claim = await pool.query(
      `UPDATE quests SET participants = participants + 1
       WHERE id = $1 AND (max_participants IS NULL OR participants < max_participants)
       RETURNING id`,
      [quest_id]
    );
    if (!claim.rows[0]) {
      const { rows } = await pool.query('SELECT id FROM quests WHERE id = $1', [quest_id]);
      if (!rows[0]) return res.status(404).json({ error: 'Quest not found.' });
      return res.status(409).json({ error: 'This sprint is full — all participant spots have been taken.' });
    }
    try {
      await pool.query(
        `INSERT INTO submissions (id, quest_id, user_handle, proof_url, proof_note, completed_task_ids) VALUES ($1,$2,$3,$4,$5,$6)`,
        [entry.id, entry.quest_id, entry.user_handle, entry.proof_url, entry.proof_note, JSON.stringify(entry.completed_task_ids)]
      );
    } catch (err) {
      await pool.query('UPDATE quests SET participants = GREATEST(participants - 1, 0) WHERE id = $1', [quest_id]);
      throw err;
    }
  } else {
    const db = loadLocalDb();
    const q = db.quests.find(x => x.id === quest_id);
    if (!q) return res.status(404).json({ error: 'Quest not found.' });
    const dup = db.submissions.find(x =>
      x.quest_id === quest_id &&
      String(x.user_handle || '').toLowerCase() === String(session.handle).toLowerCase() &&
      ['PENDING', 'APPROVED'].includes(String(x.status || '').toUpperCase())
    );
    if (dup) {
      return res.status(409).json({
        error: String(dup.status).toUpperCase() === 'APPROVED'
          ? 'You already have an approved submission for this sprint.'
          : 'You already have a submission in review for this sprint. Scout QA will update you soon.'
      });
    }
    if (questIsFull(q)) {
      return res.status(409).json({ error: 'This sprint is full — all participant spots have been taken.' });
    }
    db.submissions.unshift(entry);
    q.participants = Number(q.participants || 0) + 1;
    saveLocalDb(db);
  }
  res.status(201).json({ submission: entry });
});

app.get('/api/admin/overview', requireAdmin, async (req, res) => {
  if (usePg) {
    const [subs, briefs, alpha] = await Promise.all([
      pool.query('SELECT * FROM submissions ORDER BY created_at DESC LIMIT 100'),
      pool.query('SELECT * FROM brand_briefs ORDER BY created_at DESC LIMIT 100'),
      pool.query('SELECT * FROM alpha_posts ORDER BY created_at DESC LIMIT 100')
    ]);
    return res.json({ submissions: subs.rows, briefs: briefs.rows, alpha: alpha.rows });
  }
  const db = loadLocalDb();
  res.json({ submissions: db.submissions, briefs: db.brand_briefs, alpha: db.alpha_posts });
});

// ---------- Admin User Data & Exports (never exposes password_hash) ----------
function noStore(res) {
  res.set('Cache-Control', 'no-store');
}

function safeJsonObject(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch { /* fall through */ }
  }
  return {};
}

function walletStatusOf(user) {
  if (!user) return 'No account / missing wallet';
  const w = safeJsonObject(user.wallets);
  const hasWallet = [w.baseUsdc, w.solana, w.fiatRail].some(v => String(v || '').trim());
  return hasWallet ? 'Ready' : 'Missing wallet';
}

async function loadAdminDataset() {
  if (usePg) {
    const [users, quests, submissions] = await Promise.all([
      pool.query(
        `SELECT id, email, display_name, handle, bio, xp, earned_usd, trust_tier, wallets, socials, created_at
         FROM users ORDER BY created_at ASC`
      ),
      pool.query(
        `SELECT id, title, brand, sector, status, prize_usd, prize_xp, participants, max_participants, reward_usd_per_participant, reward_xp_per_participant, approved_count, duration, created_at
         FROM quests ORDER BY created_at DESC`
      ),
      pool.query(
        `SELECT id, quest_id, user_handle, proof_url, proof_note, completed_task_ids, status, rewarded, created_at
         FROM submissions ORDER BY created_at ASC`
      )
    ]);
    return { users: users.rows, quests: quests.rows, submissions: submissions.rows };
  }
  const db = loadLocalDb();
  return {
    // Explicit allow-list: password_hash can never leak into admin payloads.
    users: (db.users || []).map(u => ({
      id: u.id, email: u.email, display_name: u.display_name, handle: u.handle,
      bio: u.bio || '', xp: u.xp || 0, earned_usd: u.earned_usd || 0,
      trust_tier: u.trust_tier ?? 1, wallets: safeJsonObject(u.wallets),
      socials: safeJsonObject(u.socials), created_at: u.created_at || null
    })),
    quests: db.quests || [],
    submissions: db.submissions || []
  };
}

function userStatsByHandle(submissions) {
  const stats = new Map();
  for (const sub of submissions) {
    const key = String(sub.user_handle || '').toLowerCase();
    if (!stats.has(key)) {
      stats.set(key, { total: 0, approved: 0, pending: 0, rejected: 0, quests: new Set() });
    }
    const s = stats.get(key);
    s.total += 1;
    const status = String(sub.status || '').toUpperCase();
    if (status === 'APPROVED') s.approved += 1;
    else if (status === 'REJECTED') s.rejected += 1;
    else s.pending += 1;
    if (sub.quest_id) s.quests.add(sub.quest_id);
  }
  return stats;
}

function adminUserPayload(user, stats) {
  const s = stats.get(String(user.handle || '').toLowerCase());
  return {
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    handle: user.handle,
    bio: user.bio || '',
    xp: Number(user.xp || 0),
    earned_usd: Number(user.earned_usd || 0),
    trust_tier: user.trust_tier ?? 1,
    wallets: safeJsonObject(user.wallets),
    socials: safeJsonObject(user.socials),
    created_at: user.created_at || null,
    wallet_status: walletStatusOf(user),
    submissions_total: s ? s.total : 0,
    submissions_approved: s ? s.approved : 0,
    submissions_pending: s ? s.pending : 0,
    submissions_rejected: s ? s.rejected : 0,
    campaigns_joined: s ? s.quests.size : 0
  };
}

function csvCell(value) {
  if (value === null || value === undefined) return '';
  let text = value instanceof Date ? value.toISOString() : String(value);
  // Spreadsheet formula-injection guard for user-controlled text cells.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text.trimStart())) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) lines.push(row.map(csvCell).join(','));
  // UTF-8 BOM so Excel/Sheets open it cleanly as a spreadsheet.
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function sendCsv(res, filename, headers, rows) {
  noStore(res);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(toCsv(headers, rows));
}

function exportDateStamp() {
  return new Date().toISOString().slice(0, 10);
}

function slugForFilename(value) {
  return String(value || 'campaign').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'campaign';
}

const USER_EXPORT_HEADERS = [
  'user_id', 'display_name', 'handle', 'email', 'bio', 'xp', 'earned_usd', 'trust_tier',
  'base_usdc_wallet', 'solana_wallet', 'fiat_rail',
  'x', 'telegram', 'discord', 'whatsapp',
  'submissions_total', 'submissions_approved', 'submissions_pending', 'submissions_rejected',
  'campaigns_joined', 'joined_date', 'wallet_status'
];

function userExportRow(user, stats) {
  const p = adminUserPayload(user, stats);
  return [
    p.id, p.display_name, p.handle, p.email, p.bio, p.xp, p.earned_usd, p.trust_tier,
    p.wallets.baseUsdc || '', p.wallets.solana || '', p.wallets.fiatRail || '',
    p.socials.x || '', p.socials.telegram || '', p.socials.discord || '', p.socials.whatsapp || '',
    p.submissions_total, p.submissions_approved, p.submissions_pending, p.submissions_rejected,
    p.campaigns_joined, p.created_at ? new Date(p.created_at).toISOString() : '', p.wallet_status
  ];
}

const CAMPAIGN_EXPORT_HEADERS = [
  'campaign_id', 'campaign_title', 'brand', 'campaign_status',
  'prize_usd_pool', 'prize_xp_pool', 'reward_usd_per_participant', 'reward_xp_per_participant', 'capacity_max_participants', 'participants_in',
  'participant_name', 'participant_handle', 'participant_email',
  'base_usdc_wallet', 'solana_wallet', 'fiat_rail',
  'x', 'telegram', 'discord', 'whatsapp',
  'user_xp', 'user_earned_usd', 'trust_tier', 'wallet_status',
  'submission_status', 'latest_submission_status', 'submission_count',
  'proof_urls', 'proof_notes', 'completed_task_ids',
  'first_submission_date', 'last_submission_date'
];

function campaignParticipantRows(quest, users, submissions, approvedOnly) {
  const usersByHandle = new Map(users.map(u => [String(u.handle || '').toLowerCase(), u]));
  const groups = new Map();
  const questSubs = submissions
    .filter(s => s.quest_id === quest.id)
    .sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
  for (const sub of questSubs) {
    const key = String(sub.user_handle || '@guest').toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(sub);
  }

  const statusRank = { APPROVED: 3, PENDING: 2, REJECTED: 1 };
  const rows = [];
  for (const subs of groups.values()) {
    const statuses = subs.map(s => String(s.status || 'PENDING').toUpperCase());
    const bestStatus = statuses.reduce(
      (best, s) => ((statusRank[s] || 0) > (statusRank[best] || 0) ? s : best), 'REJECTED'
    );
    if (approvedOnly && bestStatus !== 'APPROVED') continue;
    const latest = subs[subs.length - 1];
    const handle = latest.user_handle || '@guest';
    const user = usersByHandle.get(String(handle).toLowerCase()) || null;
    const wallets = user ? safeJsonObject(user.wallets) : {};
    const socials = user ? safeJsonObject(user.socials) : {};
    const proofUrls = [...new Set(subs.map(s => String(s.proof_url || '').trim()).filter(Boolean))];
    const proofNotes = [...new Set(subs.map(s => String(s.proof_note || '').trim()).filter(Boolean))];
    const taskIds = [...new Set(subs.flatMap(s => {
      let ids = s.completed_task_ids;
      if (typeof ids === 'string') {
        try { ids = JSON.parse(ids); } catch { ids = []; }
      }
      return Array.isArray(ids) ? ids : [];
    }))];
    const dates = subs.map(s => s.created_at).filter(Boolean).sort();
    rows.push([
      quest.id, quest.title, quest.brand, quest.status,
      Number(quest.prize_usd || 0), Number(quest.prize_xp || 0),
      Number(quest.reward_usd_per_participant || 0), Number(quest.reward_xp_per_participant || 0),
      quest.max_participants ?? '', Number(quest.participants || 0),
      user ? user.display_name : '', handle, user ? user.email : '',
      wallets.baseUsdc || '', wallets.solana || '', wallets.fiatRail || '',
      socials.x || '', socials.telegram || '', socials.discord || '', socials.whatsapp || '',
      user ? Number(user.xp || 0) : '', user ? Number(user.earned_usd || 0) : '',
      user ? (user.trust_tier ?? 1) : '', walletStatusOf(user),
      bestStatus, String(latest.status || 'PENDING').toUpperCase(), subs.length,
      proofUrls.join(' | '), proofNotes.join(' | '), taskIds.join(' | '),
      dates[0] ? new Date(dates[0]).toISOString() : '',
      dates[dates.length - 1] ? new Date(dates[dates.length - 1]).toISOString() : ''
    ]);
  }
  return rows;
}

app.post('/api/admin/users/:id/reset-link', requireAdmin, async (req, res) => {
  noStore(res);
  let user = null;
  if (usePg) {
    const { rows } = await pool.query('SELECT id, email, display_name FROM users WHERE id = $1', [req.params.id])
      .catch(() => ({ rows: [] }));
    user = rows[0] || null;
  } else {
    user = loadLocalDb().users.find(u => String(u.id) === String(req.params.id)) || null;
  }
  if (!user) return res.status(404).json({ error: 'User not found.' });
  const { resetUrl, expiresAt } = await createPasswordResetLink(user, req);
  res.json({ ok: true, resetUrl, expiresAt });
});

app.delete('/api/admin/alpha/:id', requireAdmin, async (req, res) => {
  noStore(res);
  if (usePg) {
    const { rows } = await pool.query('DELETE FROM alpha_posts WHERE id = $1 RETURNING id', [req.params.id])
      .catch(() => ({ rows: [] }));
    if (!rows[0]) return res.status(404).json({ error: 'Alpha post not found.' });
    return res.json({ ok: true });
  }
  const db = loadLocalDb();
  const before = db.alpha_posts.length;
  db.alpha_posts = db.alpha_posts.filter(a => String(a.id) !== String(req.params.id));
  if (db.alpha_posts.length === before) return res.status(404).json({ error: 'Alpha post not found.' });
  db.alpha_upvotes = (db.alpha_upvotes || []).filter(u => String(u.alpha_post_id) !== String(req.params.id));
  saveLocalDb(db);
  res.json({ ok: true });
});

app.get('/api/admin/users', requireAdmin, async (req, res) => {
  noStore(res);
  const { users, submissions } = await loadAdminDataset();
  const stats = userStatsByHandle(submissions);
  const payload = users.map(u => adminUserPayload(u, stats));
  res.json({
    users: payload,
    summary: {
      total_users: payload.length,
      payout_ready: payload.filter(u => u.wallet_status === 'Ready').length,
      missing_wallet: payload.filter(u => u.wallet_status !== 'Ready').length,
      approved_submissions: submissions.filter(s => String(s.status || '').toUpperCase() === 'APPROVED').length
    }
  });
});

app.get('/api/admin/export/users.csv', requireAdmin, async (req, res) => {
  const { users, submissions } = await loadAdminDataset();
  const stats = userStatsByHandle(submissions);
  sendCsv(
    res,
    `ampyfly-users-${exportDateStamp()}.csv`,
    USER_EXPORT_HEADERS,
    users.map(u => userExportRow(u, stats))
  );
});

app.get('/api/admin/export/payouts.csv', requireAdmin, async (req, res) => {
  const { users, quests, submissions } = await loadAdminDataset();
  const rows = quests.flatMap(q => campaignParticipantRows(q, users, submissions, true));
  sendCsv(res, `ampyfly-payouts-approved-${exportDateStamp()}.csv`, CAMPAIGN_EXPORT_HEADERS, rows);
});

app.get('/api/admin/export/quests/:id/users.csv', requireAdmin, async (req, res) => {
  const { users, quests, submissions } = await loadAdminDataset();
  const quest = quests.find(q => q.id === req.params.id);
  if (!quest) {
    noStore(res);
    return res.status(404).json({ error: 'Quest not found.' });
  }
  const approvedOnly = String(req.query.status || '').toUpperCase() === 'APPROVED';
  const rows = campaignParticipantRows(quest, users, submissions, approvedOnly);
  sendCsv(
    res,
    `ampyfly-${slugForFilename(quest.id)}-${approvedOnly ? 'approved' : 'all'}-users-${exportDateStamp()}.csv`,
    CAMPAIGN_EXPORT_HEADERS,
    rows
  );
});

app.patch('/api/admin/submissions/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const status = req.body.status === 'APPROVED' ? 'APPROVED' : 'REJECTED';
  let rewardedNow = false;

  if (usePg) {
    if (status === 'APPROVED') {
      // Atomically claim the one-time reward: only the first approval (ever,
      // even across reject -> re-approve) counts approved_count and XP.
      const claim = await pool.query(
        `UPDATE submissions SET status = 'APPROVED', rewarded = TRUE
         WHERE id = $1 AND rewarded = FALSE RETURNING *`,
        [id]
      );
      const sub = claim.rows[0];
      if (sub) {
        rewardedNow = true;
        const qRes = await pool.query('SELECT reward_xp_per_participant, reward_usd_per_participant FROM quests WHERE id = $1', [sub.quest_id]);
        const q = qRes.rows[0];
        if (q) {
          await pool.query('UPDATE quests SET approved_count = approved_count + 1 WHERE id = $1', [sub.quest_id]);
          await pool.query(
            'UPDATE users SET xp = xp + $1, earned_usd = earned_usd + $2 WHERE handle = $3',
            [Number(q.reward_xp_per_participant || 0), Number(q.reward_usd_per_participant || 0), sub.user_handle]
          );
        }
      } else {
        // Already rewarded (or unknown id): update status only, never recount.
        await pool.query('UPDATE submissions SET status = $1 WHERE id = $2', [status, id]);
      }
    } else {
      await pool.query('UPDATE submissions SET status = $1 WHERE id = $2', [status, id]);
    }
  } else {
    const db = loadLocalDb();
    const sub = db.submissions.find(s => s.id === id);
    if (sub) {
      sub.status = status;
      if (status === 'APPROVED' && !sub.rewarded) {
        sub.rewarded = true;
        rewardedNow = true;
        const q = db.quests.find(x => x.id === sub.quest_id);
        if (q) q.approved_count = Number(q.approved_count || 0) + 1;
        const u = db.users.find(x => x.handle === sub.user_handle);
        if (u && q) {
          u.xp = Number(u.xp || 0) + Number(q.reward_xp_per_participant || 0);
          u.earned_usd = Math.round((Number(u.earned_usd || 0) + Number(q.reward_usd_per_participant || 0)) * 100) / 100;
        }
      }
      saveLocalDb(db);
    }
  }
  res.json({ ok: true, rewarded: rewardedNow });
});

// ---------- Alpha Feed Routes ----------
app.get('/api/alpha', async (req, res) => {
  const session = getOptionalUser(req);
  if (usePg) {
    const { rows } = await pool.query(
      `SELECT p.*,
              CASE WHEN $1::uuid IS NULL THEN FALSE
                   ELSE EXISTS (SELECT 1 FROM alpha_upvotes u WHERE u.alpha_post_id = p.id AND u.user_id = $1)
              END AS upvoted_by_me
       FROM alpha_posts p ORDER BY p.created_at DESC LIMIT 50`,
      [session?.id || null]
    );
    return res.json({ posts: rows });
  }
  const db = loadLocalDb();
  const mine = new Set(
    (db.alpha_upvotes || [])
      .filter(u => session && String(u.user_id) === String(session.id))
      .map(u => String(u.alpha_post_id))
  );
  res.json({ posts: db.alpha_posts.map(a => ({ ...a, upvoted_by_me: mine.has(String(a.id)) })) });
});

app.post('/api/alpha', alphaLimiter, async (req, res) => {
  const session = requireUser(req, res);
  if (!session) return;
  if (!(await guardSpam(req, res, 'alpha-post'))) return;
  const { sector, content } = req.body;
  if (!content || String(content).trim().length < 8) {
    return res.status(400).json({ error: 'Alpha post must be at least 8 characters.' });
  }
  let displayName = session.handle;
  if (usePg) {
    const { rows } = await pool.query('SELECT display_name FROM users WHERE id = $1', [session.id]);
    if (rows[0]?.display_name) displayName = rows[0].display_name;
  } else {
    const u = loadLocalDb().users.find(x => x.id === session.id);
    if (u?.display_name) displayName = u.display_name;
  }
  const post = {
    id: crypto.randomUUID(),
    author_name: displayName,
    author_handle: session.handle,
    sector: String(sector || 'Gaming'),
    content: String(content).trim(),
    upvotes: 1,
    upvoted_by_me: false,
    created_at: new Date().toISOString()
  };

  if (usePg) {
    await pool.query(
      `INSERT INTO alpha_posts (id, author_name, author_handle, sector, content, upvotes) VALUES ($1,$2,$3,$4,$5,1)`,
      [post.id, post.author_name, post.author_handle, post.sector, post.content]
    );
    await pool.query('UPDATE users SET xp = xp + 50 WHERE id = $1', [session.id]);
  } else {
    const db = loadLocalDb();
    db.alpha_posts.unshift(post);
    const u = db.users.find(x => x.id === session.id);
    if (u) u.xp = Number(u.xp || 0) + 50;
    saveLocalDb(db);
  }
  res.status(201).json({ post });
});

app.post('/api/alpha/:id/upvote', async (req, res) => {
  const session = requireUser(req, res);
  if (!session) return;
  const { id } = req.params;
  if (usePg) {
    const inserted = await pool.query(
      `INSERT INTO alpha_upvotes (user_id, alpha_post_id) VALUES ($1, $2)
       ON CONFLICT (user_id, alpha_post_id) DO NOTHING RETURNING user_id`,
      [session.id, id]
    ).catch(() => ({ rows: [] }));
    if (!inserted.rows[0]) {
      const { rows } = await pool.query('SELECT upvotes FROM alpha_posts WHERE id = $1', [id])
        .catch(() => ({ rows: [] }));
      if (!rows[0]) return res.status(404).json({ error: 'Alpha post not found.' });
      return res.json({ ok: true, upvoted: true, alreadyUpvoted: true, upvotes: rows[0].upvotes });
    }
    const { rows } = await pool.query(
      'UPDATE alpha_posts SET upvotes = upvotes + 1 WHERE id = $1 RETURNING upvotes', [id]
    );
    return res.json({ ok: true, upvoted: true, alreadyUpvoted: false, upvotes: rows[0]?.upvotes ?? null });
  }
  const db = loadLocalDb();
  const post = db.alpha_posts.find(x => String(x.id) === String(id));
  if (!post) return res.status(404).json({ error: 'Alpha post not found.' });
  const already = (db.alpha_upvotes || []).some(
    u => String(u.user_id) === String(session.id) && String(u.alpha_post_id) === String(id)
  );
  if (already) {
    return res.json({ ok: true, upvoted: true, alreadyUpvoted: true, upvotes: post.upvotes });
  }
  db.alpha_upvotes.push({ user_id: session.id, alpha_post_id: id, created_at: new Date().toISOString() });
  post.upvotes = Number(post.upvotes || 0) + 1;
  saveLocalDb(db);
  res.json({ ok: true, upvoted: true, alreadyUpvoted: false, upvotes: post.upvotes });
});

// ---------- Brand Campaign Brief -> ampyflybusiness@gmail.com ----------
app.post('/api/briefs', briefLimiter, async (req, res) => {
  if (!(await guardSpam(req, res, 'brand-brief'))) return;
  const { company, email, sector, package_type, budget, timeline, goal } = req.body;
  if (!company || !email || !goal) {
    return res.status(400).json({ error: 'Company, email, and goal are required.' });
  }
  const brief = {
    id: crypto.randomUUID(),
    company: String(company).trim(),
    email: String(email).trim(),
    sector: String(sector || 'Gaming'),
    package_type: String(package_type || 'Growth Sprint'),
    budget: String(budget || 'TBD'),
    timeline: String(timeline || '7 Days'),
    goal: String(goal).trim(),
    created_at: new Date().toISOString()
  };

  if (usePg) {
    await pool.query(
      `INSERT INTO brand_briefs (id, company, email, sector, package_type, budget, timeline, goal) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [brief.id, brief.company, brief.email, brief.sector, brief.package_type, brief.budget, brief.timeline, brief.goal]
    );
  } else {
    const db = loadLocalDb();
    db.brand_briefs.unshift(brief);
    saveLocalDb(db);
  }

  try {
    const sent = await sendEmail({
      to: BRIEF_TO_EMAIL,
      subject: `[AMPYFLY Brief] ${brief.company} \u2014 ${brief.package_type}`,
      text: `Company: ${brief.company}\nEmail: ${brief.email}\nSector: ${brief.sector}\nPackage: ${brief.package_type}\nBudget: ${brief.budget}\nTimeline: ${brief.timeline}\n\nGoal:\n${brief.goal}`
    });
    if (!sent) console.warn('[AMPYFLY] Brand brief saved but no email provider configured (set RESEND_API_KEY + EMAIL_FROM, or SMTP_*).');
  } catch (err) {
    console.error('[AMPYFLY] Brief email forwarding error:', err.message);
  }

  res.status(201).json({ ok: true, brief, forwardedTo: BRIEF_TO_EMAIL });
});

// ---------- Serve Frontend ----------
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));

app.use((req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

export default app;

// On Vercel the platform runs the exported app; locally we listen on PORT.
if (!process.env.VERCEL) {
  dbReady.then(() => {
    app.listen(PORT, () => {
      console.log(`[AMPYFLY] Server running on http://localhost:${PORT}`);
      console.log(`[AMPYFLY] Private Admin Portal: http://localhost:${PORT}/#ops`);
    });
  }).catch(() => process.exit(1));
}
