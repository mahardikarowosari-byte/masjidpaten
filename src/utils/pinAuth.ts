const PIN_STORAGE_KEY = 'mbm_pin_credential_v1';
const FAIL_COUNT_KEY = 'mbm_pin_fail_count';
const LOCK_UNTIL_KEY = 'mbm_pin_lock_until';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

interface StoredPinCredential {
  salt: string;
  hash: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hashPinWithSalt(pin: string, saltHex: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${saltHex}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

function readCredential(): StoredPinCredential | null {
  try {
    const raw = localStorage.getItem(PIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPinCredential>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string' && parsed.salt && parsed.hash) {
      return { salt: parsed.salt, hash: parsed.hash };
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function hasConfiguredPin(): boolean {
  return readCredential() !== null;
}

export async function saveNewPin(pin: string): Promise<void> {
  if (!isValidFourDigitPin(pin)) {
    throw new Error('PIN harus terdiri dari 4 angka.');
  }
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);
  const hash = await hashPinWithSalt(pin, salt);
  localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify({ salt, hash }));
  clearFailedAttempts();
}

export async function verifyPin(pin: string): Promise<boolean> {
  const cred = readCredential();
  if (!cred || !isValidFourDigitPin(pin)) return false;
  const candidate = await hashPinWithSalt(pin, cred.salt);
  return timingSafeEqual(candidate, cred.hash);
}

export function getLockoutRemainingSec(): number {
  try {
    const lockUntil = Number(sessionStorage.getItem(LOCK_UNTIL_KEY) || '0');
    const remaining = lockUntil - Date.now();
    if (remaining <= 0) return 0;
    return Math.ceil(remaining / 1000);
  } catch {
    return 0;
  }
}

export function recordFailedAttempt(): number {
  try {
    const nextCount = Number(sessionStorage.getItem(FAIL_COUNT_KEY) || '0') + 1;
    if (nextCount >= MAX_FAILED_ATTEMPTS) {
      const lockUntil = Date.now() + LOCKOUT_MS;
      sessionStorage.setItem(LOCK_UNTIL_KEY, String(lockUntil));
      sessionStorage.setItem(FAIL_COUNT_KEY, '0');
      return Math.ceil(LOCKOUT_MS / 1000);
    }
    sessionStorage.setItem(FAIL_COUNT_KEY, String(nextCount));
    return 0;
  } catch {
    return 0;
  }
}

export function clearFailedAttempts(): void {
  try {
    sessionStorage.removeItem(FAIL_COUNT_KEY);
    sessionStorage.removeItem(LOCK_UNTIL_KEY);
  } catch {
    // Ignore storage errors
  }
}
