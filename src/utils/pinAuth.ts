// PIN pengurus disimpan dan diverifikasi di server sendiri (cookie sesi
// httpOnly). Tidak ada PIN yang disimpan di perangkat/browser.

export interface PinStatus {
  configured: boolean;
  authenticated: boolean;
}

let cachedStatus: PinStatus | null = null;
let lockUntilMs = 0;

async function apiJson(path: string, init?: RequestInit): Promise<{ status: number; body: any }> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    // abaikan body non-JSON
  }
  return { status: res.status, body };
}

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export async function fetchPinStatus(): Promise<PinStatus> {
  const { body } = await apiJson('/api/pin/status');
  cachedStatus = {
    configured: Boolean(body?.configured),
    authenticated: Boolean(body?.authenticated),
  };
  return cachedStatus;
}

/** Status terakhir yang diketahui (untuk render awal); segarkan dengan fetchPinStatus(). */
export function hasConfiguredPin(): boolean {
  return Boolean(cachedStatus?.configured);
}

export async function saveNewPin(pin: string): Promise<void> {
  if (!isValidFourDigitPin(pin)) {
    throw new Error('PIN harus terdiri dari 4 angka.');
  }
  const status = cachedStatus ?? (await fetchPinStatus());
  if (status.configured) {
    const { status: code, body } = await apiJson('/api/pin/change', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    });
    if (code !== 200) {
      throw new Error(body?.error || 'Gagal menyimpan PIN di server.');
    }
  } else {
    const { status: code, body } = await apiJson('/api/pin/setup', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    });
    if (code !== 200) {
      throw new Error(body?.error || 'Gagal membuat PIN di server.');
    }
    cachedStatus = { configured: true, authenticated: true };
  }
  clearFailedAttempts();
}

export async function verifyPin(pin: string): Promise<boolean> {
  if (!isValidFourDigitPin(pin)) return false;
  const { status, body } = await apiJson('/api/pin/verify', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
  if ((status === 429 || status === 401) && body?.retryAfterSec) {
    lockUntilMs = Date.now() + Number(body.retryAfterSec) * 1000;
  }
  if (status === 200) {
    cachedStatus = { configured: true, authenticated: true };
    clearFailedAttempts();
    return true;
  }
  return false;
}

export async function logoutPin(): Promise<void> {
  try {
    await apiJson('/api/pin/logout', { method: 'POST', body: '{}' });
  } catch {
    // abaikan; sesi tetap dianggap keluar
  }
  if (cachedStatus) cachedStatus = { ...cachedStatus, authenticated: false };
}

export function getLockoutRemainingSec(): number {
  const remaining = lockUntilMs - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

export function recordFailedAttempt(): number {
  // Penguncian percobaan gagal ditangani server.
  return getLockoutRemainingSec();
}

export function clearFailedAttempts(): void {
  lockUntilMs = 0;
}
