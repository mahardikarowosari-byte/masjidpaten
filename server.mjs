// Server Masjid Baitul Mahmud: menyajikan aplikasi (dist) dan API penyimpanan
// data di server sendiri. State aplikasi + kredensial PIN disimpan sebagai
// file JSON pada DATA_DIR (volume persisten di Coolify, default /data).
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || (fs.existsSync('/data') ? '/data' : path.join(__dirname, 'data'));
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const AUTH_FILE = path.join(DATA_DIR, 'auth.json');
const SESSION_COOKIE = 'mbm_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 hari
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

fs.mkdirSync(DATA_DIR, { recursive: true });

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value));
  fs.renameSync(tmp, file);
}

// --- Auth (PIN pengurus, hash+salt, sesi cookie httpOnly) ---
let auth = readJson(AUTH_FILE, { pin: null, sessions: {} });
if (!auth || typeof auth !== 'object') auth = { pin: null, sessions: {} };
if (!auth.sessions || typeof auth.sessions !== 'object') auth.sessions = {};

function saveAuth() {
  writeJsonAtomic(AUTH_FILE, auth);
}

function hashPin(pin, saltHex) {
  return crypto.scryptSync(String(pin), Buffer.from(saltHex, 'hex'), 64).toString('hex');
}

function makePinCredential(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashPin(pin, salt) };
}

function verifyPinValue(pin) {
  if (!auth.pin) return false;
  const candidate = Buffer.from(hashPin(pin, auth.pin.salt), 'hex');
  const expected = Buffer.from(auth.pin.hash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function isAuthenticated(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return false;
  const expiresAt = auth.sessions[token];
  if (!expiresAt || expiresAt < Date.now()) {
    if (expiresAt) {
      delete auth.sessions[token];
      saveAuth();
    }
    return false;
  }
  return true;
}

function setSessionCookie(req, res) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  for (const [t, exp] of Object.entries(auth.sessions)) {
    if (exp < now) delete auth.sessions[t];
  }
  auth.sessions[token] = now + SESSION_TTL_MS;
  saveAuth();
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secure ? '; Secure' : ''}`,
  );
}

const failedAttempts = new Map(); // ip -> {count, lockUntil}
function lockoutRemainingSec(ip) {
  const rec = failedAttempts.get(ip);
  if (!rec || !rec.lockUntil) return 0;
  const remaining = rec.lockUntil - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}
function recordFailure(ip) {
  const rec = failedAttempts.get(ip) || { count: 0, lockUntil: 0 };
  rec.count += 1;
  if (rec.count >= MAX_FAILED_ATTEMPTS) {
    rec.lockUntil = Date.now() + LOCKOUT_MS;
    rec.count = 0;
  }
  failedAttempts.set(ip, rec);
  return lockoutRemainingSec(ip);
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '25mb' }));

function isValidPin(pin) {
  return typeof pin === 'string' && /^\d{4}$/.test(pin);
}

app.get('/api/pin/status', (req, res) => {
  res.json({ configured: Boolean(auth.pin), authenticated: isAuthenticated(req) });
});

app.post('/api/pin/setup', (req, res) => {
  if (auth.pin) return res.status(409).json({ error: 'PIN sudah dibuat.' });
  const pin = req.body?.pin;
  if (!isValidPin(pin)) return res.status(400).json({ error: 'PIN harus terdiri dari 4 angka.' });
  auth.pin = makePinCredential(pin);
  saveAuth();
  setSessionCookie(req, res);
  return res.json({ ok: true, configured: true, authenticated: true });
});

app.post('/api/pin/verify', (req, res) => {
  const ip = req.ip || 'unknown';
  const lockedFor = lockoutRemainingSec(ip);
  if (lockedFor > 0) {
    return res.status(429).json({ error: 'Terlalu banyak percobaan.', retryAfterSec: lockedFor });
  }
  if (!auth.pin) return res.status(409).json({ error: 'PIN belum dibuat.' });
  const pin = req.body?.pin;
  if (!isValidPin(pin) || !verifyPinValue(pin)) {
    const retryAfterSec = recordFailure(ip);
    return res.status(401).json({ error: 'PIN salah.', retryAfterSec });
  }
  failedAttempts.delete(ip);
  setSessionCookie(req, res);
  return res.json({ ok: true, authenticated: true });
});

app.post('/api/pin/change', (req, res) => {
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Sesi PIN tidak valid.' });
  const pin = req.body?.pin ?? req.body?.newPin;
  if (!isValidPin(pin)) return res.status(400).json({ error: 'PIN harus terdiri dari 4 angka.' });
  auth.pin = makePinCredential(pin);
  saveAuth();
  return res.json({ ok: true });
});

app.post('/api/pin/logout', (req, res) => {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token && auth.sessions[token]) {
    delete auth.sessions[token];
    saveAuth();
  }
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
  res.json({ ok: true });
});

// --- State aplikasi ---
app.get('/api/state', (req, res) => {
  const authenticated = isAuthenticated(req);
  let state = readJson(STATE_FILE, null);
  if (state && !authenticated && Array.isArray(state.boardMembers)) {
    state = {
      ...state,
      boardMembers: state.boardMembers.map((m) => ({ ...m, phone: '' })),
    };
  }
  res.json({ state, authenticated });
});

app.put('/api/state', (req, res) => {
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Sesi PIN tidak valid.' });
  const state = req.body?.state ?? req.body;
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    return res.status(400).json({ error: 'State tidak valid.' });
  }
  writeJsonAtomic(STATE_FILE, state);
  return res.json({ ok: true });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan.' }));

const distDir = path.join(__dirname, 'dist');
// index.html tidak boleh tersimpan di cache: sesudah deploy, halaman lama
// yang menunjuk bundle lama adalah penyebab tampilan kosong. Aset ber-hash
// tetap boleh di-cache lama.
app.use(express.static(distDir, {
  setHeaders(res, filePath) {
    if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
      // index dan service worker tidak boleh tersimpan lama di cache.
      res.setHeader('Cache-Control', 'no-store');
    }
    if (filePath.endsWith('manifest.webmanifest')) {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
    }
    if (filePath.endsWith('sw.js')) {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Service-Worker-Allowed', '/');
    }
  },
}));
app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Masjid Baitul Mahmud server listening on port ${PORT}, DATA_DIR=${DATA_DIR}`);
});
