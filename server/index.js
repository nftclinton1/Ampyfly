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
// Telegram join verification (env-gated like Turnstile). The bot token is a
// secret Slake pastes into Vercel himself; it is never logged or returned.
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const TELEGRAM_BOT_USERNAME = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').trim();
const TELEGRAM_WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET || '';
const TELEGRAM_API_BASE = (process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/$/, '');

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
    summary: 'Claim Founding Member status, verify your Human Pass, and drop your first sector Alpha to unlock Season 1 Tier 2 cash pools.',
    highlights: ['11,200 XP Reward Pool', 'Unlocks Tier 2 Cash Quests', 'Bot-Verified Sign-Up'],
    tasks: [
      { id: 't1', type: 'social_follow', platform: 'X (Twitter)', title: 'Follow @AMPYFLY on X', url: 'https://x.com/AMPYFLY', xp: 1200, verifyMode: 'Follow & Verify' },
      { id: 't2', type: 'social_engage', platform: 'X (Twitter)', title: 'Like & Repost Launch Thread', url: 'https://x.com/AMPYFLY', xp: 1400, verifyMode: 'Post URL Proof' },
      { id: 't3', type: 'alpha_post', platform: 'AMPYFLY Alpha', title: 'Publish 1 Verified Sector Alpha Post', url: '#alpha', xp: 1800, verifyMode: 'Auto-Checked' },
      { id: 't4', type: 'clan_referral', platform: 'Clan System', title: 'Invite 2 Verified Humans via Referral Link', url: '#profile', xp: 1600, verifyMode: 'Referral Code' },
      { id: 't5', type: 'secret_keyword', platform: 'Verification Check', title: 'Enter Genesis Verification Keyword (AMPYFLY)', url: '', xp: 1000, keyword: 'AMPYFLY', verifyMode: 'Instant Check' },
      { id: 't6', type: 'telegram_join', platform: 'Telegram', title: 'Join @ampyfly on Telegram', url: 'https://t.me/ampyfly', xp: 5, verifyMode: 'Telegram Join (auto-verify)', telegram_chat: '@ampyfly' },
      { id: 't7', type: 'telegram_join', platform: 'Telegram', title: 'Join Flyers Lounge on Telegram', url: 'https://t.me/ampyflylounge', xp: 5, verifyMode: 'Telegram Join (auto-verify)', telegram_chat: '@ampyflylounge' }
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
    summary: '7-day mobile app install, verified signup, and community retention sprint delivering 1,500 real human installs, each one Scout-QA reviewed.',
    highlights: ['1,500 Verified Installs', '7-Day Sprint Window', 'Scout-QA Reviewed'],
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

// ---------- Naira / dollar money ----------
// Campaigns are priced natively in USD or NGN (e.g. NGN 1,000 per user).
// Native amounts are authoritative; *_usd fields are equivalents converted
// at the campaign's fx_rate (NGN per 1 USD, admin-set, default 1400).
const DEFAULT_FX_RATE = 1400;
const moneyRound = n => Math.round(Number(n || 0) * 100) / 100;
function cleanCurrency(value, fallback = 'USD') {
  const c = String(value || '').trim().toUpperCase();
  return ['USD', 'NGN'].includes(c) ? c : fallback;
}
function parseFxRate(value, fallback = DEFAULT_FX_RATE) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 100000 ? Math.round(n * 10000) / 10000 : fallback;
}
function amountToUsd(amount, currency, fxRate) {
  const n = Number(amount || 0);
  return moneyRound(cleanCurrency(currency) === 'NGN' ? n / parseFxRate(fxRate) : n);
}
function questCurrencyOf(q) { return cleanCurrency(q?.currency); }
function questFxOf(q) { return parseFxRate(q?.fx_rate_ngn_per_usd); }
function questPrizeAmount(q) {
  return Number(q?.prize_amount ?? q?.prize_usd ?? 0) || 0;
}
function questRewardAmount(q) {
  return Number(q?.reward_amount_per_participant ?? q?.reward_usd_per_participant ?? 0) || 0;
}
// Normalise money input from admin (new native fields, or legacy *_usd).
function questMoneyFromInput(input, capacity, current = null) {
  const has = k => Object.prototype.hasOwnProperty.call(input || {}, k);
  const currency = cleanCurrency(has('currency') ? input.currency : current?.currency);
  const fx = parseFxRate(has('fx_rate_ngn_per_usd') ? input.fx_rate_ngn_per_usd : current?.fx_rate_ngn_per_usd);
  let prizeAmount;
  if (has('prize_amount')) prizeAmount = Number(input.prize_amount || 0);
  else if (has('prize_usd')) prizeAmount = currency === 'NGN'
    ? moneyRound(Number(input.prize_usd || 0) * fx) : Number(input.prize_usd || 0);
  else prizeAmount = current ? questPrizeAmount(current) : 0;
  if (!Number.isFinite(prizeAmount) || prizeAmount < 0) return { ok: false, error: 'Prize pool must be 0 or more.' };
  prizeAmount = moneyRound(prizeAmount);
  let rewardAmount;
  const rawReward = has('reward_amount_per_participant') ? input.reward_amount_per_participant
    : has('reward_usd_per_participant') ? input.reward_usd_per_participant : undefined;
  if (rawReward === undefined) {
    rewardAmount = current ? questRewardAmount(current)
      : (prizeAmount > 0 && capacity > 0 ? moneyRound(prizeAmount / capacity) : 0);
  } else if (rawReward === null || rawReward === '') {
    rewardAmount = prizeAmount > 0 && capacity > 0 ? moneyRound(prizeAmount / capacity) : 0;
  } else {
    rewardAmount = Number(rawReward);
    if (!Number.isFinite(rewardAmount) || rewardAmount < 0) {
      return { ok: false, error: 'Reward per approved participant must be 0 or more.' };
    }
    rewardAmount = moneyRound(rewardAmount);
  }
  return {
    ok: true, currency, fx_rate_ngn_per_usd: fx,
    prize_amount: prizeAmount, reward_amount_per_participant: rewardAmount,
    prize_usd: amountToUsd(prizeAmount, currency, fx),
    reward_usd_per_participant: amountToUsd(rewardAmount, currency, fx)
  };
}


// ---------- Feature pack helpers: quest editing, images ----------
function cleanText(value, max = 500) {
  return String(value ?? '').trim().slice(0, max);
}
function cleanHighlights(value) {
  if (!Array.isArray(value)) return null;
  return value.map(v => cleanText(v, 160)).filter(Boolean).slice(0, 12);
}
function cleanTasks(value) {
  if (!Array.isArray(value)) return null;
  const tasks = [];
  const seen = new Set();
  for (const raw of value.slice(0, 40)) {
    if (!raw || typeof raw !== 'object') continue;
    const title = cleanText(raw.title, 200);
    if (!title) continue;
    let id = cleanText(raw.id, 80).replace(/[^a-zA-Z0-9_-]/g, '_');
    if (!id || seen.has(id)) id = `t_${Date.now().toString(36)}_${tasks.length}`;
    seen.add(id);
    const urlRaw = cleanText(raw.url, 1000);
    let url = '';
    if (urlRaw.startsWith('#')) url = urlRaw.slice(0, 60);
    else {
      try {
        const u = new URL(urlRaw);
        if (u.protocol === 'http:' || u.protocol === 'https:') url = u.href;
      } catch { url = ''; }
    }
    const xpNum = Number(raw.xp || 0);
    const task = {
      id,
      title,
      platform: cleanText(raw.platform || raw.type || 'Task', 80),
      type: cleanText(raw.type || 'task', 60),
      verifyMode: cleanText(raw.verifyMode || 'Scout QA', 80),
      url,
      xp: Number.isFinite(xpNum) && xpNum >= 0 ? Math.floor(xpNum) : 0
    };
    if (task.type === 'screenshot_proof' || /screenshot/i.test(task.verifyMode)) {
      task.type = 'screenshot_proof';
      task.verifyMode = 'Screenshot Proof';
    }
    if (task.type === 'telegram_join' || /telegram join/i.test(task.verifyMode)) {
      task.type = 'telegram_join';
      task.verifyMode = 'Telegram Join (auto-verify)';
      if (!raw.platform) task.platform = 'Telegram';
      task.telegram_chat = cleanTelegramChat(raw.telegram_chat || raw.telegramChat || raw.url || '');
      if (!task.url && task.telegram_chat.startsWith('@')) {
        task.url = `https://t.me/${task.telegram_chat.slice(1)}`;
      }
    }
    const keyword = cleanText(raw.keyword, 80);
    if (keyword) task.keyword = keyword;
    tasks.push(task);
  }
  return tasks;
}
function tasksFingerprint(tasks) {
  return JSON.stringify((Array.isArray(tasks) ? tasks : []).map(t => ({
    id: t.id || '', title: t.title || '', platform: t.platform || '', type: t.type || '',
    verifyMode: t.verifyMode || '', url: t.url || '', xp: Number(t.xp || 0), keyword: t.keyword || '',
    telegram_chat: t.telegram_chat || ''
  })));
}
// Accepts @channel, channel, https://t.me/channel, or a numeric chat id
// (e.g. -1001234567890 for private groups/channels). Returns '' if invalid.
function cleanTelegramChat(value) {
  let text = cleanText(value, 200);
  text = text.replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '').replace(/[/?#].*$/, '');
  if (/^-?\d+$/.test(text)) return text;
  const name = text.replace(/^@/, '');
  if (/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(name)) return `@${name}`;
  return '';
}
function isTelegramTask(task) {
  return Boolean(task) && (task.type === 'telegram_join' || /telegram join/i.test(String(task.verifyMode || '')));
}
function questTasksOf(quest) {
  let tasks = quest?.tasks;
  if (typeof tasks === 'string') { try { tasks = JSON.parse(tasks); } catch { tasks = []; } }
  return Array.isArray(tasks) ? tasks : [];
}
function questTelegramTasks(quest) {
  return questTasksOf(quest).filter(isTelegramTask);
}
function questRequiresScreenshot(quest) {
  let tasks = quest?.tasks;
  if (typeof tasks === 'string') { try { tasks = JSON.parse(tasks); } catch { tasks = []; } }
  return (Array.isArray(tasks) ? tasks : []).some(task =>
    task && (task.type === 'screenshot_proof' || /screenshot/i.test(String(task.verifyMode || ''))));
}
function parseDataImage(value, maxBytes) {
  if (value === undefined || value === null || value === '') return { ok: true, value: null };
  const text = String(value);
  const m = text.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) return { ok: false, value: null };
  const b64 = m[2].replace(/\s/g, '');
  const bytes = Math.floor((b64.length * 3) / 4);
  if (bytes > maxBytes) return { ok: false, value: null };
  return { ok: true, value: `data:image/${m[1]};base64,${b64}` };
}
// Multi-image screenshot proof: up to 12 images. The browser compresses each
// screenshot before sending, so these caps are on the *stored* (compressed)
// size, not the user's original files (selection cap: 12 files / 10MB total).
// Stored total is capped at 2.8MB so one submission can never eat the Neon
// free tier, and the JSON body stays under Vercel's ~4.5MB request limit.
const PROOF_IMAGES_MAX = 12;
const PROOF_IMAGE_EACH_MAX_BYTES = 350 * 1024;
const PROOF_IMAGES_TOTAL_MAX_BYTES = Math.floor(2.8 * 1024 * 1024);
function dataImageBytes(value) {
  const m = String(value || '').match(/;base64,([A-Za-z0-9+/=\s]+)$/);
  return m ? Math.floor((m[1].replace(/\s/g, '').length * 3) / 4) : 0;
}
function parseProofImages(body) {
  const raw = body?.proof_images;
  if (Array.isArray(raw) && raw.length) {
    if (raw.length > PROOF_IMAGES_MAX) {
      return { ok: false, error: `Upload a maximum of ${PROOF_IMAGES_MAX} screenshots.` };
    }
    const values = [];
    let total = 0;
    for (const item of raw) {
      const parsed = parseDataImage(item, PROOF_IMAGE_EACH_MAX_BYTES);
      if (!parsed.ok || !parsed.value) {
        return { ok: false, error: 'Each screenshot must be a JPEG, PNG or WebP image. Please re-select your screenshots so they can be compressed.' };
      }
      total += dataImageBytes(parsed.value);
      if (total > PROOF_IMAGES_TOTAL_MAX_BYTES) {
        return { ok: false, error: 'Screenshots are too large together after compression. Remove a few or use clearer, cropped screenshots.' };
      }
      values.push(parsed.value);
    }
    return { ok: true, values };
  }
  if (raw !== undefined && !Array.isArray(raw)) {
    return { ok: false, error: 'Screenshots must be uploaded as a list of images.' };
  }
  // Legacy single-image clients.
  const single = parseDataImage(body?.proof_image, 700 * 1024);
  if (body?.proof_image && !single.ok) {
    return { ok: false, error: 'Screenshot must be a JPEG, PNG or WebP image under 700KB.' };
  }
  return { ok: true, values: single.value ? [single.value] : [] };
}
function proofImagesOf(sub) {
  let images = sub?.proof_images;
  if (typeof images === 'string') { try { images = JSON.parse(images); } catch { images = []; } }
  if (Array.isArray(images) && images.length) {
    return images.filter(v => typeof v === 'string' && v.startsWith('data:image/')).slice(0, PROOF_IMAGES_MAX);
  }
  return sub?.proof_image ? [sub.proof_image] : [];
}
// ---------- v1.2 Alpha Social helpers ----------
const ALPHA_SECTORS = ['Gaming', 'AI', 'Web3', 'Fintech'];
const ALPHA_IMAGE_MAX_BYTES = 300 * 1024;
const ALPHA_CONTENT_MAX = 1000;
const ALPHA_REPLY_MAX = 500;
function cleanAlphaSector(value) {
  const raw = String(value || '').trim().toLowerCase();
  return ALPHA_SECTORS.find(x => x.toLowerCase() === raw) || null;
}
function alphaTrendingScore(post, replyCount = 0, now = Date.now()) {
  const ageHours = Math.max(0, (now - new Date(post.created_at || now).getTime()) / 3600000);
  return (Number(post.upvotes || 0) + Number(replyCount || 0) * 2) / Math.pow(ageHours + 2, 1.2);
}
function questVersionOf(quest) {
  const v = Number(quest?.tasks_version || 1);
  return Number.isInteger(v) && v > 0 ? v : 1;
}

// ---------- Storage Layer (Postgres or Local JSON Fallback) ----------
const usePg = Boolean(process.env.DATABASE_URL);
let pool = null;

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');

function loadLocalDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const initial = { users: [], quests: SEED_QUESTS, submissions: [], alpha_posts: SEED_ALPHA, alpha_upvotes: [], alpha_replies: [], password_reset_tokens: [], telegram_link_tokens: [], telegram_verifications: [], brand_briefs: [], gems_ledger: [] };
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
  for (const quest of db.quests || []) {
    if (!Number.isInteger(Number(quest.tasks_version)) || Number(quest.tasks_version) < 1) {
      quest.tasks_version = 1; changed = true;
    }
    if (!quest.currency) { quest.currency = 'USD'; changed = true; }
    if (quest.prize_amount === undefined || quest.prize_amount === null) {
      quest.prize_amount = Number(quest.prize_usd || 0); changed = true;
    }
    if (quest.reward_amount_per_participant === undefined || quest.reward_amount_per_participant === null) {
      quest.reward_amount_per_participant = Number(quest.reward_usd_per_participant || 0); changed = true;
    }
    if (!quest.fx_rate_ngn_per_usd) { quest.fx_rate_ngn_per_usd = DEFAULT_FX_RATE; changed = true; }
  }
  for (const sub of db.submissions || []) {
    if (!Number.isInteger(Number(sub.quest_version)) || Number(sub.quest_version) < 1) {
      sub.quest_version = 1; changed = true;
    }
    if (sub.proof_image === undefined) { sub.proof_image = null; changed = true; }
    if (!Array.isArray(sub.proof_images)) { sub.proof_images = sub.proof_image ? [sub.proof_image] : []; changed = true; }
    if (sub.payout_status === undefined) { sub.payout_status = 'unpaid'; changed = true; }
    if (sub.payout_amount === undefined) {
      sub.payout_amount = sub.payout_amount_usd ?? null; changed = true;
    }
    if (!sub.payout_currency) { sub.payout_currency = 'USD'; changed = true; }
    if (sub.payout_amount_usd === undefined) {
      const q = (db.quests || []).find(x => x.id === sub.quest_id);
      sub.payout_amount_usd = String(sub.status || '').toUpperCase() === 'APPROVED'
        ? Number(q?.reward_usd_per_participant || 0) : null;
      changed = true;
    }
    if (sub.paid_at === undefined) { sub.paid_at = null; changed = true; }
    if (sub.payout_tx === undefined) { sub.payout_tx = null; changed = true; }
    if (sub.payout_note === undefined) { sub.payout_note = null; changed = true; }
    // Legacy campaigns (Slake, 2026-12-19): approved submissions on ENDED
    // quests from before the payout ledger existed count as already paid.
    // Mirrors schema.sql; the note guard stops an admin Undo Paid from being
    // re-marked on the next load.
    const quest = (db.quests || []).find(x => x.id === sub.quest_id);
    if (quest && String(quest.status || '').toUpperCase() === 'ENDED'
      && String(sub.status || '').toUpperCase() === 'APPROVED'
      && sub.payout_status === 'unpaid' && !sub.paid_at && !sub.payout_note
      && (!sub.created_at || new Date(sub.created_at) < new Date('2026-12-18T23:00:00Z'))) {
      sub.payout_status = 'paid';
      sub.paid_at = sub.created_at || new Date().toISOString();
      sub.payout_note = 'Legacy campaign — marked paid';
      changed = true;
    }
  }
  for (const user of db.users || []) {
    if (user.avatar_url === undefined) { user.avatar_url = null; changed = true; }
    if (user.telegram_id === undefined) { user.telegram_id = null; changed = true; }
    if (user.telegram_username === undefined) { user.telegram_username = null; changed = true; }
  }
  if (!Array.isArray(db.telegram_link_tokens)) { db.telegram_link_tokens = []; changed = true; }
  if (!Array.isArray(db.telegram_verifications)) { db.telegram_verifications = []; changed = true; }
  if (!Array.isArray(db.alpha_upvotes)) { db.alpha_upvotes = []; changed = true; }
  if (!Array.isArray(db.alpha_replies)) { db.alpha_replies = []; changed = true; }
  for (const a of db.alpha_posts || []) {
    if (a.image_url === undefined) { a.image_url = null; changed = true; }
    if (a.hidden === undefined) { a.hidden = false; changed = true; }
    if (a.author_user_id === undefined) { a.author_user_id = null; changed = true; }
  }
  for (const r of db.alpha_replies || []) {
    if (r.hidden === undefined) { r.hidden = false; changed = true; }
  }
  if (!Array.isArray(db.password_reset_tokens)) { db.password_reset_tokens = []; changed = true; }
  if (!Array.isArray(db.gems_ledger)) { db.gems_ledger = []; changed = true; }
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
        `INSERT INTO quests (id, title, brand, sector, status, prize_usd, prize_xp, participants, max_participants, reward_usd_per_participant, reward_xp_per_participant, approved_count, duration, nda_protected, accent, summary, highlights, tasks, tasks_version)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,1) ON CONFLICT (id) DO NOTHING`,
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
  contentSecurityPolicy: false,
  hsts: { maxAge: 31536000, includeSubDomains: true },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  xContentTypeOptions: true
}));
// CSP in report-only mode first: inline scripts + Turnstile make an enforcing
// policy risky until violations are observed. Report-only never blocks auth.
app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy-Report-Only', [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    "connect-src 'self' https://challenges.cloudflare.com",
    "frame-src https://challenges.cloudflare.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'"
  ].join('; '));
  next();
});
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '4mb' })); // 12 compressed screenshots; Vercel caps requests ~4.5MB
app.use(cookieParser());

// Serverless (Vercel): make sure the database schema and seeds are ready before any request.
let dbReady = null;
function ensureDb() {
  if (!dbReady) {
    dbReady = initDb().catch((err) => {
      console.error('[AMPYFLY] Database init failed:', err.message);
      dbReady = null; // allow the next request to retry (transient Neon resets)
      throw err;
    });
  }
  return dbReady;
}
app.use(async (req, res, next) => {
  try {
    await ensureDb();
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
const alphaReplyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many replies. Please wait before replying again.' }
});
const briefLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many briefs submitted. Please wait before sending another.' }
});

const telegramLinkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many Telegram link requests. Please wait a few minutes.' }
});
const telegramVerifyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many Telegram verification checks. Please wait before trying again.' }
});

const telegramEnabled = () => Boolean(TELEGRAM_BOT_TOKEN && TELEGRAM_BOT_USERNAME);
const TELEGRAM_NOT_CONFIGURED = 'Telegram verification is not configured yet — add TELEGRAM_BOT_TOKEN + TELEGRAM_BOT_USERNAME in Vercel and redeploy.';

// Bot API call. The token goes in the URL path per Telegram's API design;
// it is never logged, returned, or included in error messages.
async function telegramApi(method, payload) {
  let res;
  try {
    res = await fetch(`${TELEGRAM_API_BASE}/bot${TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
      signal: AbortSignal.timeout(8000)
    });
  } catch (err) {
    const e = new Error('Telegram could not be reached. Please try again in a moment.');
    e.telegramDescription = 'network';
    throw e;
  }
  const data = await res.json().catch(() => ({}));
  if (!data.ok) {
    const e = new Error(data.description || `Telegram API error (${res.status})`);
    e.telegramDescription = String(data.description || '');
    e.telegramStatus = res.status;
    throw e;
  }
  return data.result;
}

async function telegramSendMessage(chatId, text) {
  if (!telegramEnabled() || !chatId) return;
  try {
    await telegramApi('sendMessage', { chat_id: chatId, text });
  } catch (err) {
    console.error('[AMPYFLY] Telegram sendMessage failed:', err.telegramDescription || err.message);
  }
}

async function recordTelegramVerification(userId, questId, task, status) {
  const chat = cleanTelegramChat(task.telegram_chat || '');
  if (usePg) {
    await pool.query(
      `INSERT INTO telegram_verifications (user_id, quest_id, task_id, telegram_chat, status, checked_at)
       VALUES ($1,$2,$3,$4,$5,NOW())
       ON CONFLICT (user_id, quest_id, task_id)
       DO UPDATE SET telegram_chat = EXCLUDED.telegram_chat, status = EXCLUDED.status, checked_at = NOW()`,
      [userId, questId, task.id, chat, status]
    );
    return;
  }
  const db = loadLocalDb();
  const existing = db.telegram_verifications.find(v =>
    String(v.user_id) === String(userId) && v.quest_id === questId && v.task_id === task.id);
  const row = {
    id: existing?.id || crypto.randomUUID(), user_id: userId, quest_id: questId,
    task_id: task.id, telegram_chat: chat, status, checked_at: new Date().toISOString()
  };
  if (existing) Object.assign(existing, row);
  else db.telegram_verifications.push(row);
  saveLocalDb(db);
}

// Returns the telegram tasks on this quest the user has NOT yet verified.
async function unverifiedTelegramTasks(userId, quest) {
  const tasks = questTelegramTasks(quest);
  if (!tasks.length) return [];
  let rows;
  if (usePg) {
    const res = await pool.query(
      `SELECT task_id, telegram_chat FROM telegram_verifications
       WHERE user_id = $1 AND quest_id = $2 AND status = 'verified'`,
      [userId, quest.id]
    );
    rows = res.rows;
  } else {
    rows = (loadLocalDb().telegram_verifications || []).filter(v =>
      String(v.user_id) === String(userId) && v.quest_id === quest.id && v.status === 'verified');
  }
  const verified = new Map(rows.map(r => [r.task_id, cleanTelegramChat(r.telegram_chat || '')]));
  return tasks.filter(t => verified.get(t.id) !== cleanTelegramChat(t.telegram_chat || ''));
}

async function myTelegramVerifications(userId) {
  if (usePg) {
    const { rows } = await pool.query(
      `SELECT quest_id, task_id, telegram_chat, status, checked_at FROM telegram_verifications
       WHERE user_id = $1 AND status = 'verified'`,
      [userId]
    );
    return rows;
  }
  return (loadLocalDb().telegram_verifications || [])
    .filter(v => String(v.user_id) === String(userId) && v.status === 'verified')
    .map(v => ({ quest_id: v.quest_id, task_id: v.task_id, telegram_chat: v.telegram_chat, status: v.status, checked_at: v.checked_at }));
}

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
  return host ? `${proto}://${host}` : 'https://ampyfly.xyz';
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
    turnstileEnabled: turnstileEnabled(),
    telegramEnabled: telegramEnabled(),
    telegramBotUsername: telegramEnabled() ? TELEGRAM_BOT_USERNAME : null
  });
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, db: usePg ? 'pg' : 'local', turnstile: turnstileEnabled(), email: emailConfigured(), telegram: telegramEnabled() });
});

app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: https://ampyfly.xyz/sitemap.xml\n');
});

app.get('/sitemap.xml', (req, res) => {
  res.type('application/xml').send(
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    '  <url><loc>https://ampyfly.xyz/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>\n' +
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
         RETURNING id, email, display_name, handle, bio, xp, earned_usd, trust_tier, wallets, socials, avatar_url, telegram_id, telegram_username`,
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
      avatar_url: null,
      telegram_id: null,
      telegram_username: null,
      display_currency: 'USD',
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

function payoutTotals(subs) {
  let paid = 0, pending = 0;
  for (const s of subs || []) {
    if (String(s.status || '').toUpperCase() !== 'APPROVED') continue;
    const amt = Number(s.payout_amount_usd || 0);
    if (s.payout_status === 'paid') paid += amt; else pending += amt;
  }
  const r = n => Math.round(n * 100) / 100;
  return { paid_usd: r(paid), pending_usd: r(pending) };
}

// The payout ledger is the source of truth for displayed/exported earned
// totals: admin can edit payout_amount_usd (e.g. a leaderboard split), so
// earned = paid + pending from approved submissions, not the legacy
// users.earned_usd column credited at approval time.
function ledgerEarnedUsd(subs) {
  const t = payoutTotals(subs);
  return Math.round((t.paid_usd + t.pending_usd) * 100) / 100;
}

app.get('/api/auth/me', async (req, res) => {
  const session = getOptionalUser(req);
  if (!session) return res.json({ user: null, my_submissions: [], my_payouts: [], payout_totals: { paid_usd: 0, pending_usd: 0 } });
  if (usePg) {
    const { rows } = await pool.query(
      'SELECT id, email, display_name, handle, bio, xp, earned_usd, trust_tier, wallets, socials, avatar_url, telegram_id, telegram_username, display_currency FROM users WHERE id = $1',
      [session.id]
    );
    const subs = rows[0] ? await pool.query(
      `SELECT s.quest_id, s.status, s.quest_version, s.created_at,
              s.payout_status, s.payout_amount_usd, s.payout_amount, s.payout_currency,
              s.paid_at, s.payout_tx,
              q.title AS quest_title, q.currency AS quest_currency,
              q.fx_rate_ngn_per_usd AS fx_rate_ngn_per_usd
       FROM submissions s LEFT JOIN quests q ON q.id = s.quest_id
       WHERE lower(s.user_handle) = lower($1) ORDER BY s.created_at DESC`,
      [session.handle]
    ) : { rows: [] };
    const my_telegram_verifications = rows[0] ? await myTelegramVerifications(session.id) : [];
    const my_payouts = subs.rows.filter(s => String(s.status).toUpperCase() === 'APPROVED')
      .map(s => ({ quest_id: s.quest_id, quest_title: s.quest_title || s.quest_id,
        amount: Number(s.payout_amount ?? s.payout_amount_usd ?? 0),
        currency: cleanCurrency(s.payout_currency || s.quest_currency),
        fx_rate_ngn_per_usd: parseFxRate(s.fx_rate_ngn_per_usd),
        amount_usd: Number(s.payout_amount_usd || 0), payout_status: s.payout_status || 'unpaid',
        paid_at: s.paid_at || null, payout_tx: s.payout_tx || null, created_at: s.created_at }));
    const payout_totals = payoutTotals(subs.rows);
    const user = rows[0]
      ? { ...rows[0], earned_usd: Math.round((payout_totals.paid_usd + payout_totals.pending_usd) * 100) / 100 }
      : null;
    return res.json({ user, my_submissions: subs.rows, my_telegram_verifications, my_payouts, payout_totals });
  }
  const db = loadLocalDb();
  const user = db.users.find(u => u.id === session.id);
  if (!user) return res.json({ user: null, my_submissions: [] });
  const { password_hash, ...safeUser } = user;
  const mine = (db.submissions || [])
    .filter(x => String(x.user_handle || '').toLowerCase() === String(session.handle).toLowerCase());
  const my_submissions = mine
    .map(x => ({ quest_id: x.quest_id, status: x.status, quest_version: Number(x.quest_version || 1), created_at: x.created_at }));
  const my_payouts = mine.filter(x => String(x.status || '').toUpperCase() === 'APPROVED')
    .map(x => {
      const q = (db.quests || []).find(qq => qq.id === x.quest_id);
      return { quest_id: x.quest_id,
        quest_title: q?.title || x.quest_id,
        amount: Number(x.payout_amount ?? x.payout_amount_usd ?? 0),
        currency: cleanCurrency(x.payout_currency || q?.currency),
        fx_rate_ngn_per_usd: questFxOf(q),
        amount_usd: Number(x.payout_amount_usd || 0), payout_status: x.payout_status || 'unpaid',
        paid_at: x.paid_at || null, payout_tx: x.payout_tx || null, created_at: x.created_at };
    });
  const payout_totals = payoutTotals(mine);
  safeUser.earned_usd = Math.round((payout_totals.paid_usd + payout_totals.pending_usd) * 100) / 100;
  res.json({ user: safeUser, my_submissions, my_telegram_verifications: await myTelegramVerifications(session.id), my_payouts, payout_totals });
});

// ---------- Crossmint STAGING wallet (preview only, testnet, no real funds) ----------
// Server key stays server-side; client key is not needed for this flow.
// Hard-gated to CROSSMINT_ENV=staging so production can never call mainnet
// through this endpoint. No DB schema change: address returns to the client
// (localStorage) and Crossmint owner-idempotency returns the same wallet.
const crossmintWalletLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });
app.post('/api/wallet/crossmint/create', crossmintWalletLimiter, async (req, res) => {
  const session = requireUser(req, res);
  if (!session) return;
  const env = String(process.env.CROSSMINT_ENV || '').trim().toLowerCase();
  const serverKey = process.env.CROSSMINT_SERVER_API_KEY || '';
  if (env !== 'staging' || !serverKey) {
    return res.status(503).json({ error: 'Crossmint staging wallet is not configured in this environment.' });
  }
  const email = String(session.email || '').trim().toLowerCase();
  if (!email) return res.status(400).json({ error: 'Your account has no email for wallet recovery.' });
  try {
    // NOTE: no x-idempotency-key header — Crossmint rejects requests that
    // send both an idempotency key and an owner (400: "Cannot provide both
    // idempotency key and owner. The owner field already guarantees
    // idempotency."). Owner alone returns the same wallet on repeat calls.
    const r = await fetch('https://staging.crossmint.com/api/2025-06-09/wallets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-KEY': serverKey },
      body: JSON.stringify({
        chainType: 'evm',
        type: 'smart',
        config: { recoveryMethods: [{ type: 'email', email }] },
        owner: 'email:' + email
      })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.address) {
      // Sanitized diagnostics only: status + error code/message with any
      // email or key-like token stripped. Never log keys or PII.
      const rawMsg = String(data?.message || data?.error?.message || data?.error || '');
      const safeMsg = rawMsg.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\b[cs]k_[A-Za-z0-9_-]+/g, '[key]').slice(0, 300);
      console.error('Crossmint staging create failed', JSON.stringify({ status: r.status, code: data?.code || data?.error?.code || null, message: safeMsg }));
      return res.status(502).json({ error: 'Crossmint staging could not create your test wallet yet. Try again shortly.' });
    }
    return res.json({ ok: true, address: data.address, chain: 'base-sepolia', chainLabel: 'Base Sepolia testnet', environment: 'staging', testnet: true });
  } catch (e) {
    console.error('Crossmint staging create error', e?.message || e);
    return res.status(502).json({ error: 'Crossmint staging is unreachable right now. Try again shortly.' });
  }
});


// ---------- Gems ledger (Season 2 preview, env-gated) ----------
// Approved rules (Slake, 2027-01-02): 100 Gems = $1 in-app value, earned
// from Ads + Content Bounties, in-app credit only (not cash, not crypto),
// spend on in-app perks first. Additive-only table, created idempotently
// the first time a gated endpoint runs. Preview shares the live Neon DB,
// so every Gems endpoint is hard-gated behind GEMS_PREVIEW=1 (set
// Preview-only in Vercel); without it they return 503 and touch nothing.
const GEMS_SOURCES = ['ad', 'bounty', 'admin_test', 'spend', 'adjustment'];
const GEMS_STATUSES = ['approved', 'pending', 'rejected'];
const GEMS_ADMIN_GRANT_CAP = 10000;
function gemsPreviewEnabled() {
  return String(process.env.GEMS_PREVIEW || '').trim() === '1';
}
function gemsGate(req, res, next) {
  if (!gemsPreviewEnabled()) {
    return res.status(503).json({ error: 'Gems preview is not enabled in this environment.', gated: true });
  }
  next();
}
let gemsTableReady = null;
function ensureGemsTable() {
  if (!usePg) return Promise.resolve();
  if (!gemsTableReady) {
    gemsTableReady = pool.query(`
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
    `).catch((err) => { gemsTableReady = null; throw err; });
  }
  return gemsTableReady;
}
async function gemsBalanceAndEntries(userId) {
  if (usePg) {
    await ensureGemsTable();
    const bal = await pool.query(
      `SELECT COALESCE(SUM(delta),0)::int AS balance FROM gems_ledger
       WHERE user_id = $1 AND status = 'approved'`, [userId]);
    const rows = await pool.query(
      `SELECT id, delta, source, ref_id, note, status, created_at FROM gems_ledger
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`, [userId]);
    return { balance: Number(bal.rows[0]?.balance || 0), entries: rows.rows };
  }
  const db = loadLocalDb();
  const mine = (db.gems_ledger || []).filter(e => e.user_id === userId);
  const balance = mine.filter(e => e.status === 'approved').reduce((a, e) => a + Number(e.delta || 0), 0);
  const entries = [...mine].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 20);
  return { balance, entries };
}
const gemsLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false });

app.get('/api/gems/me', gemsGate, gemsLimiter, async (req, res) => {
  const session = requireUser(req, res);
  if (!session) return;
  try {
    const { balance, entries } = await gemsBalanceAndEntries(session.id);
    return res.json({ ok: true, balance, entries, rules: { gemsPerUsd: 100, earnSources: ['ad', 'bounty'], inAppOnly: true } });
  } catch (e) {
    console.error('Gems balance failed', e?.message || e);
    return res.status(500).json({ error: 'Gems balance is unavailable right now.' });
  }
});

app.post('/api/gems/admin/grant', gemsGate, gemsLimiter, requireAdmin, async (req, res) => {
  const amount = Number(req.body?.amount);
  const note = String(req.body?.note || '').trim().slice(0, 300);
  const identifier = String(req.body?.user_id || req.body?.email || req.body?.handle || '').trim();
  if (!identifier) return res.status(400).json({ error: 'Provide user_id, email or handle.' });
  if (!Number.isInteger(amount) || amount <= 0 || amount > GEMS_ADMIN_GRANT_CAP) {
    return res.status(400).json({ error: `Amount must be a whole number between 1 and ${GEMS_ADMIN_GRANT_CAP}.` });
  }
  if (!note) return res.status(400).json({ error: 'An audit note is required for test grants.' });
  try {
    let user = null;
    if (usePg) {
      await ensureGemsTable();
      const found = await pool.query(
        `SELECT id, email, handle FROM users
         WHERE id::text = $1 OR lower(email) = lower($1) OR lower(handle) = lower($1) LIMIT 1`,
        [identifier]);
      user = found.rows[0] || null;
      if (!user) return res.status(404).json({ error: 'User not found.' });
      const ins = await pool.query(
        `INSERT INTO gems_ledger (user_id, delta, source, ref_id, note, status)
         VALUES ($1, $2, 'admin_test', NULL, $3, 'approved')
         RETURNING id, delta, source, note, status, created_at`,
        [user.id, amount, note]);
      const { balance } = await gemsBalanceAndEntries(user.id);
      return res.json({ ok: true, entry: ins.rows[0], balance, user: { id: user.id, email: user.email, handle: user.handle } });
    }
    const db = loadLocalDb();
    user = (db.users || []).find(u => u.id === identifier
      || String(u.email || '').toLowerCase() === identifier.toLowerCase()
      || String(u.handle || '').toLowerCase() === identifier.toLowerCase()) || null;
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const entry = { id: crypto.randomUUID(), user_id: user.id, delta: amount, source: 'admin_test',
      ref_id: null, note, status: 'approved', created_at: new Date().toISOString() };
    db.gems_ledger = db.gems_ledger || [];
    db.gems_ledger.push(entry);
    saveLocalDb(db);
    const { balance } = await gemsBalanceAndEntries(user.id);
    return res.json({ ok: true, entry, balance, user: { id: user.id, email: user.email, handle: user.handle } });
  } catch (e) {
    console.error('Gems admin grant failed', e?.message || e);
    return res.status(500).json({ error: 'Gems grant failed. Try again shortly.' });
  }
});

app.patch('/api/auth/profile', async (req, res) => {
  const session = getOptionalUser(req);
  if (!session) return res.status(401).json({ error: 'Sign in required' });
  const { display_name, bio, wallets, socials } = req.body;
  const displayCurrency = Object.prototype.hasOwnProperty.call(req.body, 'display_currency')
    ? cleanCurrency(req.body.display_currency) : null;
  const hasAvatar = Object.prototype.hasOwnProperty.call(req.body, 'avatar_url');
  const avatar = hasAvatar ? parseDataImage(req.body.avatar_url, 200 * 1024) : null;
  if (hasAvatar && req.body.avatar_url && !avatar.ok) {
    return res.status(400).json({ error: 'Profile picture must be a JPEG, PNG or WebP image under 200KB.' });
  }

  if (usePg) {
    const { rows } = await pool.query(
      `UPDATE users SET display_name = COALESCE($1, display_name), bio = COALESCE($2, bio),
       wallets = COALESCE($3, wallets), socials = COALESCE($4, socials),
       avatar_url = CASE WHEN $6 THEN $7 ELSE avatar_url END,
       display_currency = COALESCE($8, display_currency)
       WHERE id = $5
       RETURNING id, email, display_name, handle, bio, xp, earned_usd, trust_tier, wallets, socials, avatar_url, telegram_id, telegram_username, display_currency`,
      [display_name, bio, wallets ? JSON.stringify(wallets) : null, socials ? JSON.stringify(socials) : null, session.id, hasAvatar, hasAvatar ? avatar.value : null, displayCurrency]
    );
    if (rows[0]) {
      // Ledger-derived earned (see ledgerEarnedUsd): the frontend replaces
      // state.user with this response, so it must not revert to the raw column.
      const earned = await pool.query(
        `SELECT COALESCE(SUM(payout_amount_usd), 0) AS earned_usd FROM submissions
         WHERE lower(user_handle) = lower($1) AND upper(status) = 'APPROVED'`,
        [session.handle]
      );
      rows[0].earned_usd = Math.round(Number(earned.rows[0]?.earned_usd || 0) * 100) / 100;
    }
    return res.json({ user: rows[0] });
  }
  const db = loadLocalDb();
  const user = db.users.find(u => u.id === session.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (display_name) user.display_name = display_name;
  if (bio !== undefined) user.bio = bio;
  if (wallets) user.wallets = { ...user.wallets, ...wallets };
  if (socials) user.socials = { ...user.socials, ...socials };
  if (hasAvatar) user.avatar_url = avatar.value;
  if (displayCurrency) user.display_currency = displayCurrency;
  saveLocalDb(db);
  const { password_hash, ...safeUser } = user;
  safeUser.earned_usd = ledgerEarnedUsd((db.submissions || [])
    .filter(x => String(x.user_handle || '').toLowerCase() === String(session.handle).toLowerCase()));
  res.json({ user: safeUser });
});


// ---------- Telegram Join Verification (env-gated) ----------
const TELEGRAM_LINK_TTL_MS = 15 * 60 * 1000;

app.post('/api/telegram/link-token', telegramLinkLimiter, async (req, res) => {
  const session = requireUser(req, res);
  if (!session) return;
  if (!telegramEnabled()) return res.status(503).json({ error: TELEGRAM_NOT_CONFIGURED });
  const token = crypto.randomBytes(24).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + TELEGRAM_LINK_TTL_MS);
  if (usePg) {
    await pool.query(
      'UPDATE telegram_link_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL',
      [session.id]
    );
    await pool.query(
      'INSERT INTO telegram_link_tokens (user_id, token_hash, expires_at) VALUES ($1,$2,$3)',
      [session.id, tokenHash, expiresAt]
    );
  } else {
    const db = loadLocalDb();
    for (const t of db.telegram_link_tokens) {
      if (String(t.user_id) === String(session.id) && !t.used_at) t.used_at = new Date().toISOString();
    }
    db.telegram_link_tokens.push({
      id: crypto.randomUUID(), user_id: session.id, token_hash: tokenHash,
      expires_at: expiresAt.toISOString(), used_at: null, created_at: new Date().toISOString()
    });
    saveLocalDb(db);
  }
  res.json({
    ok: true,
    deep_link: `https://t.me/${TELEGRAM_BOT_USERNAME}?start=${token}`,
    bot_username: TELEGRAM_BOT_USERNAME,
    expires_at: expiresAt.toISOString()
  });
});

app.post('/api/telegram/unlink', async (req, res) => {
  const session = requireUser(req, res);
  if (!session) return;
  if (usePg) {
    await pool.query(
      'UPDATE users SET telegram_id = NULL, telegram_username = NULL WHERE id = $1',
      [session.id]
    );
    // Past verifications were for the unlinked account; they no longer count.
    await pool.query('DELETE FROM telegram_verifications WHERE user_id = $1', [session.id]);
  } else {
    const db = loadLocalDb();
    const user = db.users.find(u => String(u.id) === String(session.id));
    if (user) { user.telegram_id = null; user.telegram_username = null; }
    db.telegram_verifications = db.telegram_verifications.filter(v => String(v.user_id) !== String(session.id));
    saveLocalDb(db);
  }
  res.json({ ok: true });
});

// Telegram calls this. Always answer 200 quickly (except a bad secret) so
// Telegram does not retry-storm; user-facing feedback goes via sendMessage.
app.post('/api/telegram/webhook', async (req, res) => {
  if (!telegramEnabled()) return res.json({ ok: true, ignored: 'not configured' });
  if (TELEGRAM_WEBHOOK_SECRET) {
    const given = String(req.headers['x-telegram-bot-api-secret-token'] || '');
    const a = Buffer.from(given);
    const b = Buffer.from(TELEGRAM_WEBHOOK_SECRET);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Invalid webhook secret.' });
    }
  }
  const message = req.body?.message || req.body?.edited_message || {};
  const from = message.from || {};
  const chatId = message.chat?.id;
  const text = String(message.text || '').trim();
  const startMatch = text.match(/^\/start(?:@\S+)?(?:\s+(\S+))?/);
  if (!startMatch || !from.id) return res.json({ ok: true, ignored: true });

  const token = startMatch[1] || '';
  if (!token) {
    await telegramSendMessage(chatId,
      '👋 This is the AMPYFLY verification bot. To link your Telegram to your AMPYFLY account, open ampyfly.xyz, sign in, and tap "Link Telegram" in your profile or on a quest task — then press Start here.');
    return res.json({ ok: true });
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const telegramId = String(from.id);
  const telegramUsername = from.username ? `@${from.username}` : null;
  let userId = null;
  let duplicate = false;

  if (usePg) {
    const claim = await pool.query(
      `UPDATE telegram_link_tokens SET used_at = NOW()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       RETURNING user_id`,
      [tokenHash]
    );
    userId = claim.rows[0]?.user_id || null;
    if (userId) {
      const existing = await pool.query(
        'SELECT id FROM users WHERE telegram_id = $1 AND id <> $2 LIMIT 1',
        [telegramId, userId]
      );
      duplicate = Boolean(existing.rows[0]);
      if (!duplicate) {
        try {
          await pool.query(
            'UPDATE users SET telegram_id = $1, telegram_username = $2 WHERE id = $3',
            [telegramId, telegramUsername, userId]
          );
        } catch {
          duplicate = true; // unique index race
        }
      }
    }
  } else {
    const db = loadLocalDb();
    const record = db.telegram_link_tokens.find(t => t.token_hash === tokenHash);
    if (record && !record.used_at && new Date(record.expires_at).getTime() > Date.now()) {
      record.used_at = new Date().toISOString();
      userId = record.user_id;
      duplicate = db.users.some(u =>
        String(u.telegram_id || '') === telegramId && String(u.id) !== String(userId));
      if (!duplicate) {
        const user = db.users.find(u => String(u.id) === String(userId));
        if (user) {
          user.telegram_id = telegramId;
          user.telegram_username = telegramUsername;
        } else {
          userId = null;
        }
      }
      saveLocalDb(db);
    }
  }

  if (!userId) {
    await telegramSendMessage(chatId,
      '⌛ That link has expired or was already used. Go back to AMPYFLY and tap "Link Telegram" again for a fresh link (valid 15 minutes).');
  } else if (duplicate) {
    await telegramSendMessage(chatId,
      '⚠️ This Telegram account is already linked to a different AMPYFLY account. One Telegram account can only verify one AMPYFLY account — unlink it there first, or sign in with that account.');
  } else {
    await telegramSendMessage(chatId,
      `✅ Telegram linked${telegramUsername ? ` (${telegramUsername})` : ''} to your AMPYFLY account. Head back to the quest and tap "Verify Join" on the Telegram task.`);
  }
  res.json({ ok: true });
});

app.post('/api/telegram/verify', telegramVerifyLimiter, async (req, res) => {
  const session = requireUser(req, res);
  if (!session) return;
  if (!telegramEnabled()) return res.status(503).json({ error: TELEGRAM_NOT_CONFIGURED });
  const questId = String(req.body.quest_id || '');
  const taskId = String(req.body.task_id || '');
  if (!questId || !taskId) return res.status(400).json({ error: 'Quest and task are required.' });

  let quest = null;
  let user = null;
  if (usePg) {
    const [qRes, uRes] = await Promise.all([
      pool.query('SELECT * FROM quests WHERE id = $1', [questId]),
      pool.query('SELECT id, telegram_id, telegram_username FROM users WHERE id = $1', [session.id])
    ]);
    quest = qRes.rows[0] || null;
    user = uRes.rows[0] || null;
  } else {
    const db = loadLocalDb();
    quest = db.quests.find(q => q.id === questId) || null;
    user = db.users.find(u => String(u.id) === String(session.id)) || null;
  }
  if (!quest) return res.status(404).json({ error: 'Quest not found.' });
  const task = questTasksOf(quest).find(t => String(t.id) === taskId);
  if (!task || !isTelegramTask(task)) {
    return res.status(400).json({ error: 'That task is not a Telegram Join task.' });
  }
  const chat = cleanTelegramChat(task.telegram_chat || '');
  if (!chat) {
    return res.status(502).json({
      error: 'This Telegram task is not set up correctly (no channel/group saved). Please tell the AMPYFLY team — this is not your fault.',
      config_error: true
    });
  }
  if (!user?.telegram_id) {
    return res.status(400).json({
      error: 'Link your Telegram first, then tap Verify Join.',
      needs_link: true
    });
  }

  let member;
  try {
    member = await telegramApi('getChatMember', { chat_id: chat, user_id: Number(user.telegram_id) });
  } catch (err) {
    const desc = String(err.telegramDescription || '').toLowerCase();
    if (desc.includes('user not found') || desc.includes('participant_id_invalid')) {
      await recordTelegramVerification(session.id, questId, task, 'not_joined');
      return res.json({
        ok: true, verified: false,
        message: `We could not find you in ${chat} yet. Join the channel/group with your linked Telegram account, then tap Verify Join again.`
      });
    }
    if (desc.includes('chat not found') || desc.includes('bot is not a member') ||
        desc.includes('member list is inaccessible') || desc.includes('need administrator') ||
        desc.includes('not enough rights') || desc.includes('chat_admin_required')) {
      console.error('[AMPYFLY] Telegram verify config error for chat', chat, ':', err.telegramDescription);
      return res.status(502).json({
        error: `Verification is not set up for ${chat} yet — the project must add @${TELEGRAM_BOT_USERNAME} as an admin of that channel/group. Please tell the AMPYFLY team; this is not your fault.`,
        config_error: true
      });
    }
    console.error('[AMPYFLY] Telegram verify failed:', err.telegramDescription || err.message);
    return res.status(502).json({ error: 'Telegram verification could not be completed. Please try again in a moment.' });
  }

  const status = String(member?.status || '');
  const isMember = ['creator', 'administrator', 'member'].includes(status) ||
    (status === 'restricted' && member?.is_member === true);
  await recordTelegramVerification(session.id, questId, task, isMember ? 'verified' : 'not_joined');
  if (isMember) {
    return res.json({ ok: true, verified: true, message: `Verified ✓ You are a member of ${chat}.` });
  }
  res.json({
    ok: true, verified: false,
    message: `You have not joined ${chat} yet (or you left). Join with your linked Telegram account, then tap Verify Join again.`
  });
});

// Admin: point the bot's webhook at this deployment. Run once after adding
// the env vars in Vercel and redeploying.
app.post('/api/admin/telegram/setup-webhook', requireAdmin, async (req, res) => {
  noStore(res);
  if (!telegramEnabled()) return res.status(503).json({ error: TELEGRAM_NOT_CONFIGURED });
  const webhookUrl = `${appBaseUrl(req)}/api/telegram/webhook`;
  try {
    const me = await telegramApi('getMe', {});
    const payload = { url: webhookUrl, allowed_updates: ['message'] };
    if (TELEGRAM_WEBHOOK_SECRET) payload.secret_token = TELEGRAM_WEBHOOK_SECRET;
    await telegramApi('setWebhook', payload);
    const usernameMismatch = me?.username &&
      me.username.toLowerCase() !== TELEGRAM_BOT_USERNAME.toLowerCase();
    res.json({
      ok: true,
      webhook_url: webhookUrl,
      bot_username: me?.username || TELEGRAM_BOT_USERNAME,
      secret_configured: Boolean(TELEGRAM_WEBHOOK_SECRET),
      warning: usernameMismatch
        ? `TELEGRAM_BOT_USERNAME is "${TELEGRAM_BOT_USERNAME}" but the token belongs to @${me.username}. Fix the env var and redeploy, or link buttons will open the wrong bot.`
        : null
    });
  } catch (err) {
    console.error('[AMPYFLY] Telegram setup-webhook failed:', err.telegramDescription || err.message);
    res.status(502).json({ error: 'Could not set the Telegram webhook. Check TELEGRAM_BOT_TOKEN in Vercel and try again.' });
  }
});

// ---------- Quests Routes ----------
app.get('/api/quests', async (req, res) => {
  const session = getOptionalUser(req);
  if (usePg) {
    const { rows } = await pool.query('SELECT * FROM quests ORDER BY created_at DESC');
    let my_submissions = [];
    if (session) {
      const subs = await pool.query(
        `SELECT quest_id, status, quest_version, created_at FROM submissions
         WHERE lower(user_handle) = lower($1) ORDER BY created_at DESC`,
        [session.handle]
      );
      my_submissions = subs.rows;
    }
    const my_telegram_verifications = session ? await myTelegramVerifications(session.id) : [];
    return res.json({ quests: rows, my_submissions, my_telegram_verifications });
  }
  const db = loadLocalDb();
  const my_submissions = session
    ? (db.submissions || [])
        .filter(x => String(x.user_handle || '').toLowerCase() === String(session.handle).toLowerCase())
        .map(x => ({ quest_id: x.quest_id, status: x.status, quest_version: Number(x.quest_version || 1), created_at: x.created_at }))
    : [];
  const my_telegram_verifications = session ? await myTelegramVerifications(session.id) : [];
  res.json({ quests: db.quests, my_submissions, my_telegram_verifications });
});

app.post('/api/admin/quests', requireAdmin, async (req, res) => {
  const q = req.body;
  const capacity = parseMaxParticipants(q.max_participants);
  if (!capacity.ok) {
    return res.status(400).json({ error: 'Participants needed (max_participants) must be a positive whole number, or left empty for no cap.' });
  }
  const money = questMoneyFromInput(q, capacity.value);
  if (!money.ok) return res.status(400).json({ error: money.error });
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
    currency: money.currency,
    prize_amount: money.prize_amount,
    reward_amount_per_participant: money.reward_amount_per_participant,
    fx_rate_ngn_per_usd: money.fx_rate_ngn_per_usd,
    prize_usd: money.prize_usd,
    prize_xp: Number(q.prize_xp || 1000),
    participants: Number(q.participants || 0),
    max_participants: capacity.value,
    reward_usd_per_participant: money.reward_usd_per_participant,
    reward_xp_per_participant: rewardXp.value,
    approved_count: Number(q.approved_count || 0),
    duration: String(q.duration || '7 Days'),
    nda_protected: Boolean(q.nda_protected),
    accent: /^#[0-9a-fA-F]{6}$/.test(String(q.accent || '')) ? String(q.accent) : '#38BDF8',
    summary: String(q.summary || ''),
    highlights: cleanHighlights(q.highlights) || [],
    tasks: cleanTasks(q.tasks) || [],
    tasks_version: 1
  };
  const badTelegramTask = quest.tasks.find(t => isTelegramTask(t) && !t.telegram_chat);
  if (badTelegramTask) {
    return res.status(400).json({ error: `Telegram Join task "${badTelegramTask.title}" needs a channel/group (@username or -100… id) so joins can be auto-verified.` });
  }

  if (usePg) {
    await pool.query(
      `INSERT INTO quests (id, title, brand, sector, status, prize_usd, prize_xp, participants, max_participants, reward_usd_per_participant, reward_xp_per_participant, approved_count, duration, nda_protected, accent, summary, highlights, tasks, tasks_version, currency, prize_amount, reward_amount_per_participant, fx_rate_ngn_per_usd)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)`,
      [quest.id, quest.title, quest.brand, quest.sector, quest.status, quest.prize_usd, quest.prize_xp, quest.participants, quest.max_participants, quest.reward_usd_per_participant, quest.reward_xp_per_participant, quest.approved_count, quest.duration, quest.nda_protected, quest.accent, quest.summary, JSON.stringify(quest.highlights), JSON.stringify(quest.tasks), quest.tasks_version, quest.currency, quest.prize_amount, quest.reward_amount_per_participant, quest.fx_rate_ngn_per_usd]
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
  const body = req.body || {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);

  if (has('status') && !['LIVE', 'ENDED', 'UPCOMING'].includes(body.status)) {
    return res.status(400).json({ error: 'Status must be LIVE, ENDED or UPCOMING.' });
  }
  let capacity = null;
  if (has('max_participants')) {
    capacity = parseMaxParticipants(body.max_participants);
    if (!capacity.ok) return res.status(400).json({ error: 'Participants needed (max_participants) must be a positive whole number, or empty to clear the cap.' });
  }
  if (has('currency') && !['USD', 'NGN'].includes(String(body.currency || '').toUpperCase())) {
    return res.status(400).json({ error: 'Currency must be USD or NGN.' });
  }
  for (const k of ['prize_amount', 'reward_amount_per_participant', 'fx_rate_ngn_per_usd']) {
    if (has(k) && body[k] !== null && body[k] !== '') {
      const n = Number(body[k]);
      if (!Number.isFinite(n) || n < 0 || (k === 'fx_rate_ngn_per_usd' && n < 1)) {
        return res.status(400).json({ error: `${k} must be a valid number.` });
      }
    }
  }
  let rewardXp = null;
  if (has('reward_xp_per_participant')) {
    if (body.reward_xp_per_participant === '' || body.reward_xp_per_participant === null) {
      return res.status(400).json({ error: 'Reward XP per approved participant must be a whole number, 0 or more.' });
    }
    rewardXp = parseRewardXpPerParticipant(body.reward_xp_per_participant, 0, null);
    if (!rewardXp.ok) return res.status(400).json({ error: 'Reward XP per approved participant must be a whole number, 0 or more.' });
  }
  for (const k of ['prize_xp']) {
    if (has(k)) {
      const n = Number(body[k]);
      if (!Number.isFinite(n) || n < 0) return res.status(400).json({ error: `${k} must be 0 or more.` });
    }
  }
  if (has('title') && !cleanText(body.title, 200)) {
    return res.status(400).json({ error: 'Campaign title cannot be empty.' });
  }
  let highlights = null;
  if (has('highlights')) {
    highlights = cleanHighlights(body.highlights);
    if (!highlights) return res.status(400).json({ error: 'Highlights must be a list of text lines.' });
  }
  let tasks = null;
  if (has('tasks')) {
    tasks = cleanTasks(body.tasks);
    if (!tasks) return res.status(400).json({ error: 'Tasks must be a list.' });
  }
  if (tasks) {
    const badTelegramTask = tasks.find(t => isTelegramTask(t) && !t.telegram_chat);
    if (badTelegramTask) {
      return res.status(400).json({ error: `Telegram Join task "${badTelegramTask.title}" needs a channel/group (@username or -100… id) so joins can be auto-verified.` });
    }
  }
  if (has('accent') && body.accent && !/^#[0-9a-fA-F]{6}$/.test(String(body.accent))) {
    return res.status(400).json({ error: 'Accent must be a hex colour like #38BDF8.' });
  }

  // Build the patch from an allow-list; tasks_version bumps ONLY if tasks change.
  const applyPatch = (current) => {
    const next = { ...current };
    if (has('title')) next.title = cleanText(body.title, 200);
    if (has('brand')) next.brand = cleanText(body.brand, 120) || next.brand;
    if (has('sector')) next.sector = cleanText(body.sector, 80) || next.sector;
    if (has('status')) next.status = body.status;
    if (has('summary')) next.summary = cleanText(body.summary, 2000);
    if (has('duration')) next.duration = cleanText(body.duration, 60) || next.duration;
    if (has('prize_xp')) next.prize_xp = Math.floor(Number(body.prize_xp));
    if (has('max_participants')) next.max_participants = capacity.value;
    if (['currency', 'prize_amount', 'reward_amount_per_participant', 'fx_rate_ngn_per_usd', 'prize_usd', 'reward_usd_per_participant'].some(has)) {
      const capForMoney = has('max_participants') ? capacity.value : current.max_participants;
      const money = questMoneyFromInput(body, capForMoney, current);
      if (money.ok) Object.assign(next, {
        currency: money.currency, prize_amount: money.prize_amount,
        reward_amount_per_participant: money.reward_amount_per_participant,
        fx_rate_ngn_per_usd: money.fx_rate_ngn_per_usd,
        prize_usd: money.prize_usd,
        reward_usd_per_participant: money.reward_usd_per_participant
      });
    }
    if (has('reward_xp_per_participant')) next.reward_xp_per_participant = rewardXp.value;
    if (has('nda_protected')) next.nda_protected = Boolean(body.nda_protected);
    if (has('accent') && body.accent) next.accent = String(body.accent);
    if (has('highlights')) next.highlights = highlights;
    let versionBumped = false;
    if (has('tasks')) {
      const currentTasks = Array.isArray(current.tasks) ? current.tasks : [];
      if (tasksFingerprint(tasks) !== tasksFingerprint(currentTasks)) {
        next.tasks = tasks;
        next.tasks_version = questVersionOf(current) + 1;
        versionBumped = true;
      } else {
        next.tasks = currentTasks;
        next.tasks_version = questVersionOf(current);
      }
    }
    return { next, versionBumped };
  };

  if (usePg) {
    const cur = await pool.query('SELECT * FROM quests WHERE id = $1', [id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'Quest not found.' });
    const { next, versionBumped } = applyPatch(cur.rows[0]);
    const { rows } = await pool.query(
      `UPDATE quests SET title=$1, brand=$2, sector=$3, status=$4, summary=$5, duration=$6,
         prize_usd=$7, prize_xp=$8, max_participants=$9, reward_usd_per_participant=$10,
         reward_xp_per_participant=$11, nda_protected=$12, accent=$13, highlights=$14,
         tasks=$15, tasks_version=$16, currency=$17, prize_amount=$18,
         reward_amount_per_participant=$19, fx_rate_ngn_per_usd=$20
       WHERE id=$21 RETURNING *`,
      [next.title, next.brand, next.sector, next.status, next.summary, next.duration,
       next.prize_usd, next.prize_xp, next.max_participants ?? null,
       next.reward_usd_per_participant ?? 0, next.reward_xp_per_participant ?? 0,
       Boolean(next.nda_protected), next.accent || '#38BDF8',
       JSON.stringify(next.highlights || []), JSON.stringify(next.tasks || []),
       questVersionOf(next), questCurrencyOf(next), questPrizeAmount(next),
       questRewardAmount(next), questFxOf(next), id]
    );
    return res.json({ ok: true, quest: rows[0], tasks_version: questVersionOf(rows[0]), version_bumped: versionBumped });
  }
  const db = loadLocalDb();
  const target = db.quests.find(q => q.id === id);
  if (!target) return res.status(404).json({ error: 'Quest not found.' });
  const { next, versionBumped } = applyPatch(target);
  Object.assign(target, next);
  saveLocalDb(db);
  res.json({ ok: true, quest: target, tasks_version: questVersionOf(target), version_bumped: versionBumped });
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
  const proofImages = parseProofImages(req.body);
  if (!proofImages.ok) return res.status(400).json({ error: proofImages.error });
  const proofEmpty = !String(proof_url || '').trim() && !proofImages.values.length && !String(proof_note || '').trim() && !(Array.isArray(completed_task_ids) && completed_task_ids.length);

  const makeEntry = (questVersion) => ({
    id: crypto.randomUUID(),
    quest_id,
    user_id: session.id,
    user_handle: session.handle,
    proof_url: String(proof_url || '').trim(),
    proof_note: String(proof_note || '').trim(),
    proof_image: proofImages.values[0] || null,
    proof_images: proofImages.values,
    completed_task_ids: Array.isArray(completed_task_ids) ? completed_task_ids.slice(0, 40) : [], // telegram ids appended below once verified
    status: 'PENDING',
    rewarded: false,
    payout_status: 'unpaid',
    payout_amount: null,
    payout_currency: 'USD',
    payout_amount_usd: null,
    paid_at: null,
    payout_tx: null,
    payout_note: null,
    quest_version: questVersion,
    created_at: new Date().toISOString()
  });
  const dupError = (status) => status === 'APPROVED'
    ? 'You already completed this quest. New tasks will reopen it for you.'
    : 'You already have a submission in review for this quest. Scout QA will update you soon.';

  if (usePg) {
    const qRes = await pool.query('SELECT * FROM quests WHERE id = $1', [quest_id]);
    const quest = qRes.rows[0];
    if (!quest) return res.status(404).json({ error: 'Quest not found.' });
    const tgTasks = questTelegramTasks(quest);
    if (tgTasks.length) {
      const missing = await unverifiedTelegramTasks(session.id, quest);
      if (missing.length) {
        return res.status(400).json({
          error: `✈️ Telegram Join not verified yet for ${missing.map(t => cleanTelegramChat(t.telegram_chat || '') || t.title).join(', ')} — join, then tap "Verify Join" on the task before submitting.`
        });
      }
    }
    if (proofEmpty && !tgTasks.length) {
      return res.status(400).json({ error: 'Complete the tasks, upload screenshots, or add a note first.' });
    }
    if (questRequiresScreenshot(quest) && !proofImages.values.length) {
      return res.status(400).json({ error: '📸 Screenshot Proof required — upload at least one screenshot to submit this quest.' });
    }
    const version = questVersionOf(quest);
    const dup = await pool.query(
      `SELECT id, status FROM submissions
       WHERE quest_id = $1 AND lower(user_handle) = lower($2)
         AND status IN ('PENDING', 'APPROVED') AND COALESCE(quest_version, 1) >= $3
       LIMIT 1`,
      [quest_id, session.handle, version]
    );
    if (dup.rows[0]) return res.status(409).json({ error: dupError(dup.rows[0].status) });
    const prior = await pool.query(
      `SELECT id FROM submissions WHERE quest_id = $1 AND lower(user_handle) = lower($2) LIMIT 1`,
      [quest_id, session.handle]
    );
    const returning = Boolean(prior.rows[0]);
    const entry = makeEntry(version);
    entry.completed_task_ids = [...new Set([...entry.completed_task_ids, ...tgTasks.map(t => t.id)])];
    if (!returning) {
      // Claim a spot atomically; returning participants already hold a spot,
      // so a full sprint never blocks them from new-task submissions.
      const claim = await pool.query(
        `UPDATE quests SET participants = participants + 1
         WHERE id = $1 AND (max_participants IS NULL OR participants < max_participants)
         RETURNING id`,
        [quest_id]
      );
      if (!claim.rows[0]) {
        return res.status(409).json({ error: 'This sprint is full — all participant spots have been taken.' });
      }
    }
    try {
      await pool.query(
        `INSERT INTO submissions (id, quest_id, user_handle, proof_url, proof_note, completed_task_ids, quest_version, proof_image, proof_images)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [entry.id, entry.quest_id, entry.user_handle, entry.proof_url, entry.proof_note,
         JSON.stringify(entry.completed_task_ids), entry.quest_version, entry.proof_image,
         JSON.stringify(entry.proof_images)]
      );
    } catch (err) {
      if (!returning) {
        await pool.query('UPDATE quests SET participants = GREATEST(participants - 1, 0) WHERE id = $1', [quest_id]);
      }
      throw err;
    }
    return res.status(201).json({ submission: entry });
  }

  const db = loadLocalDb();
  const q = db.quests.find(x => x.id === quest_id);
  if (!q) return res.status(404).json({ error: 'Quest not found.' });
  const tgTasks = questTelegramTasks(q);
  if (tgTasks.length) {
    const missing = await unverifiedTelegramTasks(session.id, q);
    if (missing.length) {
      return res.status(400).json({
        error: `✈️ Telegram Join not verified yet for ${missing.map(t => cleanTelegramChat(t.telegram_chat || '') || t.title).join(', ')} — join, then tap "Verify Join" on the task before submitting.`
      });
    }
  }
  if (proofEmpty && !tgTasks.length) {
    return res.status(400).json({ error: 'Complete the tasks, upload screenshots, or add a note first.' });
  }
  if (questRequiresScreenshot(q) && !proofImages.values.length) {
    return res.status(400).json({ error: '📸 Screenshot Proof required — upload at least one screenshot to submit this quest.' });
  }
  const version = questVersionOf(q);
  const mine = (db.submissions || []).filter(x =>
    x.quest_id === quest_id &&
    String(x.user_handle || '').toLowerCase() === String(session.handle).toLowerCase()
  );
  const dup = mine.find(x =>
    ['PENDING', 'APPROVED'].includes(String(x.status || '').toUpperCase()) &&
    Number(x.quest_version || 1) >= version
  );
  if (dup) return res.status(409).json({ error: dupError(String(dup.status).toUpperCase()) });
  const returning = mine.length > 0;
  if (!returning && questIsFull(q)) {
    return res.status(409).json({ error: 'This sprint is full — all participant spots have been taken.' });
  }
  const entry = makeEntry(version);
  entry.completed_task_ids = [...new Set([...entry.completed_task_ids, ...tgTasks.map(t => t.id)])];
  db.submissions.unshift(entry);
  if (!returning) q.participants = Number(q.participants || 0) + 1;
  saveLocalDb(db);
  res.status(201).json({ submission: entry });
});

app.get('/api/admin/overview', requireAdmin, async (req, res) => {
  // Screenshot bundles are heavy (up to 12 images each): overview returns only
  // the count, and QA loads one submission's images on demand below. This
  // keeps the admin page fast and avoids re-downloading megabytes per visit.
  if (usePg) {
    const [subs, briefs, alpha, alphaReplies] = await Promise.all([
      pool.query(
        `SELECT id, quest_id, user_handle, proof_url, proof_note, completed_task_ids,
                status, rewarded, quest_version, payout_status, payout_amount_usd,
                paid_at, payout_tx, payout_note, created_at,
                CASE WHEN jsonb_typeof(proof_images) = 'array' AND jsonb_array_length(proof_images) > 0
                     THEN jsonb_array_length(proof_images)
                     WHEN proof_image IS NOT NULL THEN 1 ELSE 0 END AS proof_image_count
         FROM submissions ORDER BY (status = 'PENDING') DESC, created_at DESC LIMIT 100`
      ),
      pool.query('SELECT * FROM brand_briefs ORDER BY created_at DESC LIMIT 100'),
      pool.query('SELECT * FROM alpha_posts ORDER BY created_at DESC LIMIT 100'),
      pool.query('SELECT * FROM alpha_replies ORDER BY created_at DESC LIMIT 200')
    ]);
    return res.json({ submissions: subs.rows, briefs: briefs.rows, alpha: alpha.rows, alpha_replies: alphaReplies.rows });
  }
  const db = loadLocalDb();
  const submissions = (db.submissions || []).map(({ proof_image, proof_images, ...rest }) => ({
    ...rest,
    proof_image_count: proofImagesOf({ proof_image, proof_images }).length
  }));
  res.json({ submissions, briefs: db.brand_briefs, alpha: db.alpha_posts, alpha_replies: db.alpha_replies || [] });
});

app.get('/api/admin/submissions/:id/proof-images', requireAdmin, async (req, res) => {
  noStore(res);
  if (usePg) {
    const { rows } = await pool.query(
      'SELECT proof_image, proof_images FROM submissions WHERE id = $1',
      [req.params.id]
    ).catch(() => ({ rows: [] }));
    if (!rows[0]) return res.status(404).json({ error: 'Submission not found.' });
    return res.json({ proof_images: proofImagesOf(rows[0]) });
  }
  const db = loadLocalDb();
  const sub = (db.submissions || []).find(s => String(s.id) === String(req.params.id));
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  return res.json({ proof_images: proofImagesOf(sub) });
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
        `SELECT id, email, display_name, handle, bio, xp, earned_usd, trust_tier, wallets, socials, avatar_url, telegram_id, telegram_username, display_currency, created_at
         FROM users ORDER BY created_at ASC`
      ),
      pool.query(
        `SELECT id, title, brand, sector, status, prize_usd, prize_xp, participants, max_participants, reward_usd_per_participant, reward_xp_per_participant, approved_count, duration, currency, prize_amount, reward_amount_per_participant, fx_rate_ngn_per_usd, created_at
         FROM quests ORDER BY created_at DESC`
      ),
      pool.query(
        `SELECT id, quest_id, user_handle, proof_url, proof_note, completed_task_ids, status, rewarded, quest_version, payout_status, payout_amount_usd, payout_amount, payout_currency, paid_at, payout_tx, payout_note, (proof_image IS NOT NULL OR (jsonb_typeof(proof_images) = 'array' AND jsonb_array_length(proof_images) > 0)) AS has_proof_image, created_at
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
      socials: safeJsonObject(u.socials), avatar_url: u.avatar_url || null,
      telegram_id: u.telegram_id || null, telegram_username: u.telegram_username || null,
      display_currency: cleanCurrency(u.display_currency),
      created_at: u.created_at || null
    })),
    quests: db.quests || [],
    submissions: (db.submissions || []).map(({ proof_image, proof_images, ...rest }) => ({
      ...rest, has_proof_image: proofImagesOf({ proof_image, proof_images }).length > 0
    }))
  };
}

function userStatsByHandle(submissions) {
  const stats = new Map();
  for (const sub of submissions) {
    const key = String(sub.user_handle || '').toLowerCase();
    if (!stats.has(key)) {
      stats.set(key, { total: 0, approved: 0, pending: 0, rejected: 0, quests: new Set(), paid_usd: 0, pending_usd: 0 });
    }
    const s = stats.get(key);
    s.total += 1;
    const status = String(sub.status || '').toUpperCase();
    if (status === 'APPROVED') {
      s.approved += 1;
      const amt = Number(sub.payout_amount_usd || 0);
      if (sub.payout_status === 'paid') s.paid_usd += amt; else s.pending_usd += amt;
    }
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
    // Ledger-derived: paid + pending, so admin User Data / users CSV agree
    // with the payout ledger after amount edits (see ledgerEarnedUsd).
    earned_usd: s ? Math.round((s.paid_usd + s.pending_usd) * 100) / 100 : 0,
    trust_tier: user.trust_tier ?? 1,
    wallets: safeJsonObject(user.wallets),
    socials: safeJsonObject(user.socials),
    avatar_url: user.avatar_url || null,
    telegram_id: user.telegram_id || null,
    telegram_username: user.telegram_username || null,
    created_at: user.created_at || null,
    wallet_status: walletStatusOf(user),
    submissions_total: s ? s.total : 0,
    submissions_approved: s ? s.approved : 0,
    submissions_pending: s ? s.pending : 0,
    submissions_rejected: s ? s.rejected : 0,
    campaigns_joined: s ? s.quests.size : 0,
    paid_usd: s ? Math.round(s.paid_usd * 100) / 100 : 0,
    pending_usd: s ? Math.round(s.pending_usd * 100) / 100 : 0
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
  'x', 'telegram', 'telegram_verified_id', 'telegram_verified_username', 'discord', 'whatsapp',
  'submissions_total', 'submissions_approved', 'submissions_pending', 'submissions_rejected',
  'campaigns_joined', 'joined_date', 'wallet_status', 'paid_usd', 'pending_usd'
];

function userExportRow(user, stats) {
  const p = adminUserPayload(user, stats);
  return [
    p.id, p.display_name, p.handle, p.email, p.bio, p.xp, p.earned_usd, p.trust_tier,
    p.wallets.baseUsdc || '', p.wallets.solana || '', p.wallets.fiatRail || '',
    p.socials.x || '', p.socials.telegram || '', p.telegram_id || '', p.telegram_username || '', p.socials.discord || '', p.socials.whatsapp || '',
    p.submissions_total, p.submissions_approved, p.submissions_pending, p.submissions_rejected,
    p.campaigns_joined, p.created_at ? new Date(p.created_at).toISOString() : '', p.wallet_status,
    p.paid_usd, p.pending_usd
  ];
}

const CAMPAIGN_EXPORT_HEADERS = [
  'campaign_id', 'campaign_title', 'brand', 'campaign_status',
  'currency', 'prize_amount_pool', 'reward_amount_per_participant', 'fx_rate_ngn_per_usd', 'prize_usd_pool', 'prize_xp_pool', 'reward_usd_per_participant', 'reward_xp_per_participant', 'capacity_max_participants', 'participants_in',
  'participant_name', 'participant_handle', 'participant_email',
  'base_usdc_wallet', 'solana_wallet', 'fiat_rail',
  'x', 'telegram', 'telegram_verified_id', 'telegram_verified_username', 'discord', 'whatsapp',
  'user_xp', 'user_earned_usd', 'trust_tier', 'wallet_status',
  'submission_status', 'latest_submission_status', 'submission_count',
  'proof_urls', 'proof_notes', 'completed_task_ids', 'proof_image',
  'first_submission_date', 'last_submission_date',
  'payout_status', 'payout_amount', 'payout_currency', 'payout_amount_usd', 'paid_at', 'payout_tx'
];

function campaignParticipantRows(quest, users, submissions, approvedOnly) {
  const usersByHandle = new Map(users.map(u => [String(u.handle || '').toLowerCase(), u]));
  // submissions here is the full dataset, so per-user ledger totals are exact.
  const statsByHandle = userStatsByHandle(submissions);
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
      questCurrencyOf(quest), questPrizeAmount(quest), questRewardAmount(quest), questFxOf(quest),
      Number(quest.prize_usd || 0), Number(quest.prize_xp || 0),
      Number(quest.reward_usd_per_participant || 0), Number(quest.reward_xp_per_participant || 0),
      quest.max_participants ?? '', Number(quest.participants || 0),
      user ? user.display_name : '', handle, user ? user.email : '',
      wallets.baseUsdc || '', wallets.solana || '', wallets.fiatRail || '',
      socials.x || '', socials.telegram || '', user?.telegram_id || '', user?.telegram_username || '', socials.discord || '', socials.whatsapp || '',
      user ? Number(user.xp || 0) : '',
      user ? (() => { const st = statsByHandle.get(String(handle).toLowerCase());
        return st ? Math.round((st.paid_usd + st.pending_usd) * 100) / 100 : 0; })() : '',
      user ? (user.trust_tier ?? 1) : '', walletStatusOf(user),
      bestStatus, String(latest.status || 'PENDING').toUpperCase(), subs.length,
      proofUrls.join(' | '), proofNotes.join(' | '), taskIds.join(' | '),
      subs.some(x => x.has_proof_image || x.proof_image) ? 'yes' : 'no',
      dates[0] ? new Date(dates[0]).toISOString() : '',
      dates[dates.length - 1] ? new Date(dates[dates.length - 1]).toISOString() : '',
      (() => { const a = subs.filter(s => String(s.status).toUpperCase() === 'APPROVED');
        if (!a.length) return '';
        return a.every(s => s.payout_status === 'paid') ? 'paid' : 'unpaid'; })(),
      Math.round(subs.filter(s => String(s.status).toUpperCase() === 'APPROVED')
        .reduce((n, s) => n + Number(s.payout_amount ?? s.payout_amount_usd ?? 0), 0) * 100) / 100,
      questCurrencyOf(quest),
      Math.round(subs.filter(s => String(s.status).toUpperCase() === 'APPROVED')
        .reduce((n, s) => n + Number(s.payout_amount_usd || 0), 0) * 100) / 100,
      (() => { const a = subs.filter(s => s.paid_at).sort((x, y) => new Date(y.paid_at) - new Date(x.paid_at));
        return a[0] ? new Date(a[0].paid_at).toISOString() : ''; })(),
      [...new Set(subs.map(s => String(s.payout_tx || '').trim()).filter(Boolean))].join(' | ')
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
  db.alpha_replies = (db.alpha_replies || []).filter(r => String(r.alpha_post_id) !== String(req.params.id));
  saveLocalDb(db);
  res.json({ ok: true });
});

// v1.2 moderation: soft-hide/unhide posts and replies (reversible, unlike delete).
app.patch('/api/admin/alpha/:id', requireAdmin, async (req, res) => {
  noStore(res);
  const hidden = Boolean(req.body?.hidden);
  if (usePg) {
    const { rows } = await pool.query(
      'UPDATE alpha_posts SET hidden = $2 WHERE id = $1 RETURNING id, hidden', [req.params.id, hidden]
    ).catch(() => ({ rows: [] }));
    if (!rows[0]) return res.status(404).json({ error: 'Alpha post not found.' });
    return res.json({ ok: true, hidden: rows[0].hidden });
  }
  const db = loadLocalDb();
  const post = db.alpha_posts.find(a => String(a.id) === String(req.params.id));
  if (!post) return res.status(404).json({ error: 'Alpha post not found.' });
  post.hidden = hidden;
  saveLocalDb(db);
  res.json({ ok: true, hidden });
});

app.patch('/api/admin/alpha-replies/:id', requireAdmin, async (req, res) => {
  noStore(res);
  const hidden = Boolean(req.body?.hidden);
  if (usePg) {
    const { rows } = await pool.query(
      'UPDATE alpha_replies SET hidden = $2 WHERE id = $1 RETURNING id, hidden', [req.params.id, hidden]
    ).catch(() => ({ rows: [] }));
    if (!rows[0]) return res.status(404).json({ error: 'Reply not found.' });
    return res.json({ ok: true, hidden: rows[0].hidden });
  }
  const db = loadLocalDb();
  const reply = (db.alpha_replies || []).find(r => String(r.id) === String(req.params.id));
  if (!reply) return res.status(404).json({ error: 'Reply not found.' });
  reply.hidden = hidden;
  saveLocalDb(db);
  res.json({ ok: true, hidden });
});

app.delete('/api/admin/alpha-replies/:id', requireAdmin, async (req, res) => {
  noStore(res);
  if (usePg) {
    const { rows } = await pool.query('DELETE FROM alpha_replies WHERE id = $1 RETURNING id', [req.params.id])
      .catch(() => ({ rows: [] }));
    if (!rows[0]) return res.status(404).json({ error: 'Reply not found.' });
    return res.json({ ok: true });
  }
  const db = loadLocalDb();
  const before = (db.alpha_replies || []).length;
  db.alpha_replies = (db.alpha_replies || []).filter(r => String(r.id) !== String(req.params.id));
  if (db.alpha_replies.length === before) return res.status(404).json({ error: 'Reply not found.' });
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
        `UPDATE submissions SET status = 'APPROVED', rewarded = TRUE,
           payout_amount = COALESCE(payout_amount,
             (SELECT COALESCE(reward_amount_per_participant, reward_usd_per_participant, 0) FROM quests WHERE quests.id = submissions.quest_id)),
           payout_currency = COALESCE(
             (SELECT currency FROM quests WHERE quests.id = submissions.quest_id), 'USD'),
           payout_amount_usd = COALESCE(payout_amount_usd,
             (SELECT COALESCE(reward_usd_per_participant,0) FROM quests WHERE quests.id = submissions.quest_id))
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
        // Already rewarded (or unknown id): status only, never recount, and
        // never reset a paid payout record.
        await pool.query(
          `UPDATE submissions SET status = $1,
             payout_amount = COALESCE(payout_amount,
               (SELECT COALESCE(reward_amount_per_participant, reward_usd_per_participant, 0) FROM quests WHERE quests.id = submissions.quest_id)),
             payout_currency = COALESCE(
               (SELECT currency FROM quests WHERE quests.id = submissions.quest_id), payout_currency, 'USD'),
             payout_amount_usd = COALESCE(payout_amount_usd,
               (SELECT COALESCE(reward_usd_per_participant,0) FROM quests WHERE quests.id = submissions.quest_id))
           WHERE id = $2`, [status, id]);
      }
    } else {
      await pool.query('UPDATE submissions SET status = $1 WHERE id = $2', [status, id]);
    }
  } else {
    const db = loadLocalDb();
    const sub = db.submissions.find(s => s.id === id);
    if (sub) {
      sub.status = status;
      if (status === 'APPROVED') {
        const q0 = db.quests.find(x => x.id === sub.quest_id);
        if (sub.payout_amount === null || sub.payout_amount === undefined) {
          sub.payout_amount = questRewardAmount(q0);
          sub.payout_currency = questCurrencyOf(q0);
        }
        if (sub.payout_amount_usd === null || sub.payout_amount_usd === undefined) {
          sub.payout_amount_usd = amountToUsd(sub.payout_amount, sub.payout_currency, questFxOf(q0));
        }
        if (!sub.payout_status) sub.payout_status = 'unpaid';
      }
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


// ---------- Payout Ledger (mark-as-paid) ----------
function parsePayoutAmount(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100000000) return null;
  return Math.round(n * 100) / 100;
}

app.get('/api/admin/payouts', requireAdmin, async (req, res) => {
  noStore(res);
  const { users, quests, submissions } = await loadAdminDataset();
  const usersByHandle = new Map(users.map(u => [String(u.handle || '').toLowerCase(), u]));
  const questsById = new Map(quests.map(q => [q.id, q]));
  // Ledger-derived earned per handle: sum of approved payout amounts.
  const earnedByHandle = new Map();
  for (const s of submissions) {
    if (String(s.status || '').toUpperCase() !== 'APPROVED') continue;
    const key = String(s.user_handle || '').toLowerCase();
    earnedByHandle.set(key, (earnedByHandle.get(key) || 0) + Number(s.payout_amount_usd || 0));
  }
  const rows = submissions
    .filter(s => String(s.status || '').toUpperCase() === 'APPROVED')
    .map(s => {
      const u = usersByHandle.get(String(s.user_handle || '').toLowerCase()) || null;
      const q = questsById.get(s.quest_id) || null;
      const w = u ? safeJsonObject(u.wallets) : {};
      return {
        submission_id: s.id, quest_id: s.quest_id, quest_title: q ? q.title : s.quest_id,
        user_handle: s.user_handle, display_name: u ? u.display_name : '',
        email: u ? u.email : '', wallets: w, wallet_status: walletStatusOf(u),
        amount: Number(s.payout_amount ?? s.payout_amount_usd ?? 0),
        currency: cleanCurrency(s.payout_currency || q?.currency),
        fx_rate_ngn_per_usd: questFxOf(q),
        amount_usd: Number(s.payout_amount_usd || 0),
        payout_status: s.payout_status === 'paid' ? 'paid' : 'unpaid',
        paid_at: s.paid_at || null, payout_tx: s.payout_tx || null,
        payout_note: s.payout_note || null, created_at: s.created_at || null,
        user_earned_usd: u ? Math.round((earnedByHandle.get(String(s.user_handle || '').toLowerCase()) || 0) * 100) / 100 : 0
      };
    })
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  const r2 = n => Math.round(n * 100) / 100;
  const questSummary = quests.map(q => {
    const qr = rows.filter(x => x.quest_id === q.id);
    const allocated = r2(qr.reduce((n, x) => n + x.amount_usd, 0));
    const paid = r2(qr.filter(x => x.payout_status === 'paid').reduce((n, x) => n + x.amount_usd, 0));
    const poolUsd = Number(q.prize_usd || 0);
    const allocatedNative = r2(qr.reduce((n, x) => n + x.amount, 0));
    const paidNative = r2(qr.filter(x => x.payout_status === 'paid').reduce((n, x) => n + x.amount, 0));
    const poolNative = questPrizeAmount(q);
    return { quest_id: q.id, quest_title: q.title, status: q.status, pool_usd: poolUsd,
      currency: questCurrencyOf(q), fx_rate_ngn_per_usd: questFxOf(q),
      pool_amount: poolNative, allocated_amount: allocatedNative,
      paid_amount: paidNative, pending_amount: r2(allocatedNative - paidNative),
      remaining_amount: r2(poolNative - allocatedNative),
      allocated_usd: allocated, paid_usd: paid, pending_usd: r2(allocated - paid),
      remaining_usd: r2(poolUsd - allocated), over_pool: allocatedNative > poolNative + 0.001,
      approved_count: qr.length };
  }).filter(q => q.approved_count > 0 || q.pool_amount > 0);
  res.json({ payouts: rows, quests: questSummary, summary: {
    allocated_usd: r2(rows.reduce((n, x) => n + x.amount_usd, 0)),
    paid_usd: r2(rows.filter(x => x.payout_status === 'paid').reduce((n, x) => n + x.amount_usd, 0)),
    pending_usd: r2(rows.filter(x => x.payout_status !== 'paid').reduce((n, x) => n + x.amount_usd, 0)),
    unpaid_count: rows.filter(x => x.payout_status !== 'paid').length,
    paid_count: rows.filter(x => x.payout_status === 'paid').length
  }});
});

async function payoutQuestFx(submissionId) {
  if (usePg) {
    const { rows } = await pool.query(
      `SELECT s.payout_currency, q.currency, q.fx_rate_ngn_per_usd
       FROM submissions s LEFT JOIN quests q ON q.id = s.quest_id WHERE s.id = $1`,
      [submissionId]).catch(() => ({ rows: [] }));
    if (!rows[0]) return null;
    return { currency: cleanCurrency(rows[0].payout_currency || rows[0].currency),
             fx: parseFxRate(rows[0].fx_rate_ngn_per_usd) };
  }
  const db = loadLocalDb();
  const sub = (db.submissions || []).find(x => String(x.id) === String(submissionId));
  if (!sub) return null;
  const q = (db.quests || []).find(x => x.id === sub.quest_id);
  return { currency: cleanCurrency(sub.payout_currency || q?.currency), fx: questFxOf(q) };
}

app.patch('/api/admin/payouts/:id', requireAdmin, async (req, res) => {
  noStore(res);
  const hasAmount = Object.prototype.hasOwnProperty.call(req.body, 'amount')
    || Object.prototype.hasOwnProperty.call(req.body, 'amount_usd');
  const amount = hasAmount
    ? parsePayoutAmount(req.body.amount ?? req.body.amount_usd) : undefined;
  if (hasAmount && amount === null) return res.status(400).json({ error: 'Amount must be a number of 0 or more.' });
  const fxInfo = hasAmount ? await payoutQuestFx(req.params.id) : null;
  if (hasAmount && !fxInfo) return res.status(404).json({ error: 'Approved submission not found.' });
  const amountUsd = hasAmount ? amountToUsd(amount, fxInfo.currency, fxInfo.fx) : undefined;
  const note = Object.prototype.hasOwnProperty.call(req.body, 'note')
    ? String(req.body.note || '').trim().slice(0, 500) || null : undefined;
  if (amount === undefined && note === undefined) return res.status(400).json({ error: 'Nothing to update.' });
  if (usePg) {
    const { rows } = await pool.query(
      `UPDATE submissions SET
         payout_amount = CASE WHEN $2 THEN $3 ELSE payout_amount END,
         payout_amount_usd = CASE WHEN $2 THEN $6 ELSE payout_amount_usd END,
         payout_note = CASE WHEN $4 THEN $5 ELSE payout_note END
       WHERE id = $1 AND status = 'APPROVED'
       RETURNING id, payout_amount, payout_currency, payout_amount_usd, payout_status, payout_note`,
      [req.params.id, amount !== undefined, amount ?? null, note !== undefined, note ?? null, amountUsd ?? null]
    ).catch(() => ({ rows: [] }));
    if (!rows[0]) return res.status(404).json({ error: 'Approved submission not found.' });
    return res.json({ ok: true, payout: rows[0] });
  }
  const db = loadLocalDb();
  const sub = db.submissions.find(s => String(s.id) === String(req.params.id)
    && String(s.status || '').toUpperCase() === 'APPROVED');
  if (!sub) return res.status(404).json({ error: 'Approved submission not found.' });
  if (amount !== undefined) { sub.payout_amount = amount; sub.payout_amount_usd = amountUsd; }
  if (note !== undefined) sub.payout_note = note;
  saveLocalDb(db);
  res.json({ ok: true, payout: { id: sub.id, payout_amount: sub.payout_amount, payout_currency: sub.payout_currency, payout_amount_usd: sub.payout_amount_usd, payout_status: sub.payout_status, payout_note: sub.payout_note } });
});

async function setPayoutPaid(ids, paid, tx) {
  const cleanTx = tx ? String(tx).trim().slice(0, 300) : null;
  if (usePg) {
    const { rows } = paid
      ? await pool.query(
          `UPDATE submissions SET payout_status='paid', paid_at=NOW(),
             payout_tx = COALESCE($2, payout_tx)
           WHERE id = ANY($1::uuid[]) AND status='APPROVED' RETURNING id`,
          [ids, cleanTx])
      : await pool.query(
          `UPDATE submissions SET payout_status='unpaid', paid_at=NULL, payout_tx=NULL,
             payout_note = CASE
               WHEN payout_note IS NULL OR payout_note = ''
                 OR payout_note = 'Legacy campaign — marked paid'
               THEN 'Marked unpaid by admin' ELSE payout_note END
           WHERE id = ANY($1::uuid[]) AND status='APPROVED' RETURNING id`, [ids]);
    return rows.length;
  }
  const db = loadLocalDb();
  let n = 0;
  for (const sub of db.submissions) {
    if (ids.includes(String(sub.id)) && String(sub.status || '').toUpperCase() === 'APPROVED') {
      if (paid) {
        sub.payout_status = 'paid';
        sub.paid_at = new Date().toISOString();
        if (cleanTx) sub.payout_tx = cleanTx;
      } else {
        sub.payout_status = 'unpaid'; sub.paid_at = null; sub.payout_tx = null;
        // Stamp so the legacy ENDED-campaign backfill never re-marks this.
        if (!sub.payout_note || sub.payout_note === 'Legacy campaign — marked paid') {
          sub.payout_note = 'Marked unpaid by admin';
        }
      }
      n += 1;
    }
  }
  saveLocalDb(db);
  return n;
}

app.post('/api/admin/payouts/:id/mark-paid', requireAdmin, async (req, res) => {
  noStore(res);
  if (Object.prototype.hasOwnProperty.call(req.body, 'amount')
      || Object.prototype.hasOwnProperty.call(req.body, 'amount_usd')) {
    const amount = parsePayoutAmount(req.body.amount ?? req.body.amount_usd);
    if (amount === null) return res.status(400).json({ error: 'Amount must be a number of 0 or more.' });
    const fxInfo = await payoutQuestFx(req.params.id);
    const amountUsd = fxInfo ? amountToUsd(amount, fxInfo.currency, fxInfo.fx) : amount;
    if (usePg) {
      await pool.query(
        `UPDATE submissions SET payout_amount=$2, payout_amount_usd=$3
         WHERE id=$1 AND status='APPROVED'`,
        [req.params.id, amount, amountUsd]).catch(() => {});
    } else {
      const db = loadLocalDb();
      const sub = db.submissions.find(s => String(s.id) === String(req.params.id));
      if (sub) { sub.payout_amount = amount; sub.payout_amount_usd = amountUsd; saveLocalDb(db); }
    }
  }
  const updated = await setPayoutPaid([String(req.params.id)], true, req.body.tx);
  if (!updated) return res.status(404).json({ error: 'Approved submission not found.' });
  res.json({ ok: true, updated });
});

app.post('/api/admin/payouts/:id/mark-unpaid', requireAdmin, async (req, res) => {
  noStore(res);
  const updated = await setPayoutPaid([String(req.params.id)], false, null);
  if (!updated) return res.status(404).json({ error: 'Approved submission not found.' });
  res.json({ ok: true, updated });
});

app.post('/api/admin/payouts/mark-paid-bulk', requireAdmin, async (req, res) => {
  noStore(res);
  let ids = Array.isArray(req.body.ids) ? req.body.ids.map(String).slice(0, 1000) : [];
  if (!ids.length && req.body.quest_id) {
    const { submissions } = await loadAdminDataset();
    ids = submissions
      .filter(s => s.quest_id === req.body.quest_id
        && String(s.status || '').toUpperCase() === 'APPROVED'
        && s.payout_status !== 'paid')
      .map(s => String(s.id));
  }
  if (!ids.length) return res.status(400).json({ error: 'No unpaid approved submissions selected.' });
  const updated = await setPayoutPaid(ids, true, req.body.tx);
  res.json({ ok: true, updated });
});

// ---------- Alpha Feed Routes (v1.2 Alpha Social) ----------
// Attach visible replies (oldest first, capped) + reply_count to each post.
function attachAlphaReplies(posts, replies, avatarByHandle = new Map()) {
  const byPost = new Map();
  for (const r of replies || []) {
    if (r.hidden) continue;
    const key = String(r.alpha_post_id);
    if (!byPost.has(key)) byPost.set(key, []);
    byPost.get(key).push({
      ...r,
      author_avatar_url: r.author_avatar_url
        ?? avatarByHandle.get(String(r.author_handle || '').toLowerCase()) ?? null
    });
  }
  return posts.map(post => {
    const list = (byPost.get(String(post.id)) || [])
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    return { ...post, reply_count: list.length, replies: list.slice(-50) };
  });
}

app.get('/api/alpha', async (req, res) => {
  const session = getOptionalUser(req);
  const sector = cleanAlphaSector(req.query.sector);
  const sort = String(req.query.sort || 'latest').toLowerCase() === 'trending' ? 'trending' : 'latest';
  if (usePg) {
    // Trending = (upvotes + 2*replies) decayed by age, so fresh signal can
    // outrank old posts. Reply counts come from a lateral aggregate.
    const order = sort === 'trending'
      ? `ORDER BY (COALESCE(p.upvotes,0) + 2 * rc.reply_count)
           / POWER(GREATEST(EXTRACT(EPOCH FROM (NOW() - p.created_at)) / 3600.0, 0) + 2, 1.2) DESC,
           p.created_at DESC`
      : 'ORDER BY p.created_at DESC';
    const { rows } = await pool.query(
      `SELECT p.*, u.avatar_url AS author_avatar_url, rc.reply_count,
              CASE WHEN $1::uuid IS NULL THEN FALSE
                   ELSE EXISTS (SELECT 1 FROM alpha_upvotes u WHERE u.alpha_post_id = p.id AND u.user_id = $1)
              END AS upvoted_by_me
       FROM alpha_posts p
       LEFT JOIN users u ON lower(u.handle) = lower(p.author_handle)
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS reply_count FROM alpha_replies r
         WHERE r.alpha_post_id = p.id AND r.hidden = FALSE
       ) rc ON TRUE
       WHERE p.hidden = FALSE AND ($2::text IS NULL OR p.sector = $2)
       ${order} LIMIT 50`,
      [session?.id || null, sector]
    );
    let replies = [];
    if (rows.length) {
      const rr = await pool.query(
        `SELECT r.*, u.avatar_url AS author_avatar_url
         FROM alpha_replies r
         LEFT JOIN users u ON lower(u.handle) = lower(r.author_handle)
         WHERE r.hidden = FALSE AND r.alpha_post_id = ANY($1::uuid[])
         ORDER BY r.created_at ASC LIMIT 1000`,
        [rows.map(r => r.id)]
      );
      replies = rr.rows;
    }
    return res.json({ posts: attachAlphaReplies(rows, replies), sector: sector || 'ALL', sort });
  }
  const db = loadLocalDb();
  const mine = new Set(
    (db.alpha_upvotes || [])
      .filter(u => session && String(u.user_id) === String(session.id))
      .map(u => String(u.alpha_post_id))
  );
  const avatarByHandle = new Map((db.users || []).map(u => [String(u.handle || '').toLowerCase(), u.avatar_url || null]));
  let posts = (db.alpha_posts || [])
    .filter(a => !a.hidden && (!sector || a.sector === sector))
    .map(a => ({
      ...a,
      author_avatar_url: avatarByHandle.get(String(a.author_handle || '').toLowerCase()) || null,
      upvoted_by_me: mine.has(String(a.id))
    }));
  posts = attachAlphaReplies(posts, db.alpha_replies || [], avatarByHandle);
  if (sort === 'trending') {
    posts.sort((a, b) => alphaTrendingScore(b, b.reply_count) - alphaTrendingScore(a, a.reply_count)
      || new Date(b.created_at) - new Date(a.created_at));
  } else {
    posts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  res.json({ posts: posts.slice(0, 50), sector: sector || 'ALL', sort });
});

async function alphaAuthorName(session) {
  if (usePg) {
    const { rows } = await pool.query('SELECT display_name FROM users WHERE id = $1', [session.id]);
    if (rows[0]?.display_name) return rows[0].display_name;
  } else {
    const u = loadLocalDb().users.find(x => x.id === session.id);
    if (u?.display_name) return u.display_name;
  }
  return session.handle;
}

app.post('/api/alpha', alphaLimiter, async (req, res) => {
  const session = requireUser(req, res);
  if (!session) return;
  if (!(await guardSpam(req, res, 'alpha-post'))) return;
  const content = String(req.body?.content || '').trim();
  if (content.length < 8) {
    return res.status(400).json({ error: 'Alpha post must be at least 8 characters.' });
  }
  if (content.length > ALPHA_CONTENT_MAX) {
    return res.status(400).json({ error: `Alpha post must be ${ALPHA_CONTENT_MAX} characters or fewer.` });
  }
  const sector = cleanAlphaSector(req.body?.sector) || 'Gaming';
  const image = parseDataImage(req.body?.image_url, ALPHA_IMAGE_MAX_BYTES);
  if (!image.ok) {
    return res.status(400).json({ error: 'Alpha image must be a JPEG, PNG or WebP image of 300KB or smaller.' });
  }
  const displayName = await alphaAuthorName(session);
  const post = {
    id: crypto.randomUUID(),
    author_user_id: session.id,
    author_name: displayName,
    author_handle: session.handle,
    sector,
    content,
    image_url: image.value,
    hidden: false,
    upvotes: 1,
    upvoted_by_me: false,
    reply_count: 0,
    replies: [],
    created_at: new Date().toISOString()
  };

  if (usePg) {
    await pool.query(
      `INSERT INTO alpha_posts (id, author_user_id, author_name, author_handle, sector, content, image_url, upvotes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,1)`,
      [post.id, post.author_user_id, post.author_name, post.author_handle, post.sector, post.content, post.image_url]
    );
    await pool.query('UPDATE users SET xp = xp + 5 WHERE id = $1', [session.id]);
  } else {
    const db = loadLocalDb();
    db.alpha_posts.unshift(post);
    const u = db.users.find(x => x.id === session.id);
    if (u) u.xp = Number(u.xp || 0) + 5;
    saveLocalDb(db);
  }
  res.status(201).json({ post });
});

// Replies: login required, same Turnstile/honeypot guard as posts, no XP
// (replies must not become an XP farm). Links in reply text are linkified
// client-side with the same safe rules as posts.
app.post('/api/alpha/:id/replies', alphaReplyLimiter, async (req, res) => {
  const session = requireUser(req, res);
  if (!session) return;
  if (!(await guardSpam(req, res, 'alpha-reply'))) return;
  const content = String(req.body?.content || '').trim();
  if (content.length < 2) {
    return res.status(400).json({ error: 'Reply must be at least 2 characters.' });
  }
  if (content.length > ALPHA_REPLY_MAX) {
    return res.status(400).json({ error: `Reply must be ${ALPHA_REPLY_MAX} characters or fewer.` });
  }
  const displayName = await alphaAuthorName(session);
  const reply = {
    id: crypto.randomUUID(),
    alpha_post_id: req.params.id,
    author_user_id: session.id,
    author_name: displayName,
    author_handle: session.handle,
    content,
    hidden: false,
    created_at: new Date().toISOString()
  };
  if (usePg) {
    const { rows } = await pool.query(
      'SELECT id FROM alpha_posts WHERE id = $1 AND hidden = FALSE', [req.params.id]
    ).catch(() => ({ rows: [] }));
    if (!rows[0]) return res.status(404).json({ error: 'Alpha post not found.' });
    await pool.query(
      `INSERT INTO alpha_replies (id, alpha_post_id, author_user_id, author_name, author_handle, content)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [reply.id, reply.alpha_post_id, reply.author_user_id, reply.author_name, reply.author_handle, reply.content]
    );
  } else {
    const db = loadLocalDb();
    const post = (db.alpha_posts || []).find(a => String(a.id) === String(req.params.id) && !a.hidden);
    if (!post) return res.status(404).json({ error: 'Alpha post not found.' });
    if (!Array.isArray(db.alpha_replies)) db.alpha_replies = [];
    db.alpha_replies.push(reply);
    saveLocalDb(db);
  }
  res.status(201).json({ reply });
});

app.post('/api/alpha/:id/upvote', async (req, res) => {
  const session = requireUser(req, res);
  if (!session) return;
  const { id } = req.params;
  if (usePg) {
    const visible = await pool.query(
      'SELECT id FROM alpha_posts WHERE id = $1 AND hidden = FALSE', [id]
    ).catch(() => ({ rows: [] }));
    if (!visible.rows[0]) return res.status(404).json({ error: 'Alpha post not found.' });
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
  const post = db.alpha_posts.find(x => String(x.id) === String(id) && !x.hidden);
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
  ensureDb().then(() => {
    app.listen(PORT, () => {
      console.log(`[AMPYFLY] Server running on http://localhost:${PORT}`);
      console.log(`[AMPYFLY] Private Admin Portal: http://localhost:${PORT}/#ops`);
    });
  }).catch(() => process.exit(1));
}
