// Layanan data Masjid Baitul Mahmud: seluruh data disimpan di server sendiri
// (API /api/state pada container yang sama), bukan Firebase/Google dan bukan
// localStorage. Cache bundle di memori; setiap mutasi menulis ulang state ke
// server sehingga sinkron di semua perangkat.
import type {
  AgendaEvent,
  BoardMember,
  EidSchedule,
  FinanceLedger,
  FinanceTransaction,
  FridaySchedule,
  InventoryItem,
  MosqueProfile,
  PrayerConfig,
  QurbanRecord,
  RamadhanNgaji,
  RamadhanTakjil,
  ZakatRecipient,
  ZakatRecord,
} from '../types/mosque';
import { FIELD_LIMITS } from '../types/mosque';
import {
  DEFAULT_AGENDA_EVENTS,
  DEFAULT_BOARD_MEMBERS,
  DEFAULT_EID_SCHEDULES,
  DEFAULT_FINANCE_LEDGERS,
  DEFAULT_FINANCE_TRANSACTIONS,
  DEFAULT_FRIDAY_SCHEDULES,
  DEFAULT_INVENTORY_ITEMS,
  DEFAULT_MOSQUE_PROFILE,
  DEFAULT_PRAYER_CONFIG,
  DEFAULT_QURBAN_RECORDS,
  DEFAULT_RAMADHAN_NGAJI,
  DEFAULT_RAMADHAN_TAKJIL,
  DEFAULT_ZAKAT_RECIPIENTS,
  DEFAULT_ZAKAT_RECORDS,
} from '../utils/defaultData';

export const BOOTSTRAPPED_ADMIN_EMAIL = '';

export function isUserAdmin(
  _email: string | null | undefined,
  _isAdminDocPresent: boolean,
): boolean {
  // Akses pengurus kini ditentukan sesi PIN server, bukan akun Google.
  return false;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function compressImageToDataUrl(
  file: File,
  maxDim = 256,
  maxBytes: number = FIELD_LIMITS.LOGO_DATA_URL_MAX,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        const tryDraw = (targetMax: number): HTMLCanvasElement | null => {
          const canvas = document.createElement('canvas');
          let { width, height } = img;
          if (width > targetMax || height > targetMax) {
            if (width > height) {
              height = Math.round((height * targetMax) / width);
              width = targetMax;
            } else {
              width = Math.round((width * targetMax) / height);
              height = targetMax;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          return canvas;
        };

        const initialCanvas = tryDraw(maxDim);
        if (!initialCanvas) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        if (maxDim <= 300) {
          const pngUrl = initialCanvas.toDataURL('image/png');
          if (pngUrl.length <= maxBytes) {
            resolve(pngUrl);
            return;
          }
        }

        // Step quality cleanly first at full resolution so the image stays sharp and valid
        const dims = [maxDim, Math.round(maxDim * 0.8), Math.round(maxDim * 0.65), 800, 640];
        const uniqueDims = dims.filter((d, i) => d > 0 && dims.indexOf(d) === i && d <= maxDim);
        const qualities = [0.9, 0.82, 0.74, 0.66, 0.58, 0.5];

        for (const d of uniqueDims) {
          const canvas = d === maxDim ? initialCanvas : tryDraw(d);
          if (!canvas) continue;
          for (const q of qualities) {
            const webpUrl = canvas.toDataURL('image/webp', q);
            if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= maxBytes) {
              resolve(webpUrl);
              return;
            }
            const jpegUrl = canvas.toDataURL('image/jpeg', q);
            if (jpegUrl.length <= maxBytes) {
              resolve(jpegUrl);
              return;
            }
          }
        }

        reject(new Error('Ukuran gambar terlalu besar. Gunakan foto yang lebih ringan (PNG/JPG/WEBP).'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}


export async function checkAdminDocument(_uid: string): Promise<boolean> {
  return false;
}

export interface LoadedMosqueBundle {
  profile: MosqueProfile;
  boardMembers: BoardMember[];
  ledgers: FinanceLedger[];
  transactionsByLedger: Record<string, FinanceTransaction[]>;
  fridaySchedules: FridaySchedule[];
  eidSchedules: EidSchedule[];
  ramadhanTakjil: RamadhanTakjil[];
  ramadhanNgaji: RamadhanNgaji[];
  inventoryItems: InventoryItem[];
  zakatRecords: ZakatRecord[];
  zakatRecipients: ZakatRecipient[];
  qurbanRecords: QurbanRecord[];
  agendaEvents: AgendaEvent[];
  prayerConfig: PrayerConfig;
  hasCloudData: boolean;
}

type MosqueState = Omit<LoadedMosqueBundle, 'hasCloudData'>;

function defaultState(): MosqueState {
  return {
    profile: { ...DEFAULT_MOSQUE_PROFILE },
    boardMembers: [...DEFAULT_BOARD_MEMBERS],
    ledgers: [...DEFAULT_FINANCE_LEDGERS],
    transactionsByLedger: { ...DEFAULT_FINANCE_TRANSACTIONS },
    fridaySchedules: [...DEFAULT_FRIDAY_SCHEDULES],
    eidSchedules: [...DEFAULT_EID_SCHEDULES],
    ramadhanTakjil: [...DEFAULT_RAMADHAN_TAKJIL],
    ramadhanNgaji: [...DEFAULT_RAMADHAN_NGAJI],
    inventoryItems: [...DEFAULT_INVENTORY_ITEMS],
    zakatRecords: [...DEFAULT_ZAKAT_RECORDS],
    zakatRecipients: [...DEFAULT_ZAKAT_RECIPIENTS],
    qurbanRecords: [...DEFAULT_QURBAN_RECORDS],
    agendaEvents: [...DEFAULT_AGENDA_EVENTS],
    prayerConfig: { ...DEFAULT_PRAYER_CONFIG },
  };
}

function normalizeState(raw: Partial<MosqueState> | null | undefined): MosqueState {
  const d = defaultState();
  if (!raw || typeof raw !== 'object') return d;
  const arr = <T,>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) ? (v as T[]) : fallback);
  return {
    profile: { ...d.profile, ...(raw.profile ?? {}) },
    boardMembers: arr(raw.boardMembers, d.boardMembers),
    ledgers: arr(raw.ledgers, d.ledgers),
    transactionsByLedger:
      raw.transactionsByLedger && typeof raw.transactionsByLedger === 'object'
        ? raw.transactionsByLedger
        : d.transactionsByLedger,
    fridaySchedules: arr(raw.fridaySchedules, d.fridaySchedules),
    eidSchedules: arr(raw.eidSchedules, d.eidSchedules),
    ramadhanTakjil: arr(raw.ramadhanTakjil, d.ramadhanTakjil),
    ramadhanNgaji: arr(raw.ramadhanNgaji, d.ramadhanNgaji),
    inventoryItems: arr(raw.inventoryItems, d.inventoryItems),
    zakatRecords: arr(raw.zakatRecords, d.zakatRecords),
    zakatRecipients: arr(raw.zakatRecipients, d.zakatRecipients),
    qurbanRecords: arr(raw.qurbanRecords, d.qurbanRecords),
    agendaEvents: arr(raw.agendaEvents, d.agendaEvents),
    prayerConfig: { ...d.prayerConfig, ...(raw.prayerConfig ?? {}) },
  };
}

let cache: MosqueState | null = null;
let cacheHasServerData = false;

async function fetchServerState(): Promise<{ state: MosqueState | null; authenticated: boolean }> {
  const res = await fetch('/api/state', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('Gagal memuat data dari server.');
  const body = await res.json();
  return {
    state: body?.state ? normalizeState(body.state) : null,
    authenticated: Boolean(body?.authenticated),
  };
}

async function putServerState(state: MosqueState): Promise<void> {
  const res = await fetch('/api/state', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state }),
  });
  if (res.status === 401) {
    throw new Error('Sesi PIN pengurus tidak valid. Masuk kembali dengan PIN.');
  }
  if (!res.ok) throw new Error('Gagal menyimpan data ke server.');
}

export async function loadAllMosqueData(includeContacts: boolean): Promise<LoadedMosqueBundle> {
  const { state, authenticated } = await fetchServerState();
  if (state) {
    cache = state;
    cacheHasServerData = true;
    return { ...state, hasCloudData: true };
  }
  // Server masih kosong: tampilkan data bawaan; bila sesi PIN valid, seed ke server.
  const defaults = defaultState();
  cache = defaults;
  cacheHasServerData = false;
  if (authenticated || includeContacts) {
    try {
      await putServerState(defaults);
      cacheHasServerData = true;
      return { ...defaults, hasCloudData: true };
    } catch {
      // Sesi belum valid: tetap tampilkan bawaan tanpa menyimpan.
    }
  }
  return { ...defaults, hasCloudData: false };
}

async function ensureCache(): Promise<MosqueState> {
  if (cache) return cache;
  const bundle = await loadAllMosqueData(true);
  const { hasCloudData: _ignored, ...state } = bundle;
  return state;
}

async function mutate(fn: (state: MosqueState) => void): Promise<void> {
  const current = await ensureCache();
  const next: MosqueState = JSON.parse(JSON.stringify(current)) as MosqueState;
  fn(next);
  await putServerState(next);
  cache = next;
  cacheHasServerData = true;
}

function upsert<T extends { id: string }>(list: T[], item: T, isEdit: boolean): T[] {
  if (isEdit && list.some((x) => x.id === item.id)) {
    return list.map((x) => (x.id === item.id ? item : x));
  }
  return [...list.filter((x) => x.id !== item.id), item];
}

export async function seedInitialCloudData(currentBundle?: {
  profile: MosqueProfile;
  boardMembers: BoardMember[];
  ledgers: FinanceLedger[];
  transactionsByLedger: Record<string, FinanceTransaction[]>;
  fridaySchedules: FridaySchedule[];
  eidSchedules: EidSchedule[];
  ramadhanTakjil: RamadhanTakjil[];
  ramadhanNgaji: RamadhanNgaji[];
  inventoryItems?: InventoryItem[];
  zakatRecords?: ZakatRecord[];
  zakatRecipients?: ZakatRecipient[];
  qurbanRecords?: QurbanRecord[];
  agendaEvents?: AgendaEvent[];
  prayerConfig: PrayerConfig;
}): Promise<void> {
  if (cacheHasServerData) return;
  const state = normalizeState(currentBundle ?? defaultState());
  await putServerState(state);
  cache = state;
  cacheHasServerData = true;
}

export async function saveMosqueProfileCloud(profile: MosqueProfile): Promise<void> {
  await mutate((s) => {
    s.profile = profile;
  });
}

export async function saveBoardMemberCloud(member: BoardMember, isEdit: boolean): Promise<void> {
  await mutate((s) => {
    s.boardMembers = upsert(s.boardMembers, member, isEdit);
  });
}

export async function deleteBoardMemberCloud(memberId: string): Promise<void> {
  await mutate((s) => {
    s.boardMembers = s.boardMembers.filter((m) => m.id !== memberId);
  });
}

export async function createFinanceLedgerCloud(ledger: FinanceLedger): Promise<void> {
  await mutate((s) => {
    s.ledgers = upsert(s.ledgers, ledger, false);
    if (!s.transactionsByLedger[ledger.id]) s.transactionsByLedger[ledger.id] = [];
  });
}

export async function updateFinanceLedgerCloud(ledger: FinanceLedger): Promise<void> {
  await mutate((s) => {
    s.ledgers = upsert(s.ledgers, ledger, true);
  });
}

export async function deleteFinanceLedgerCloud(ledgerId: string): Promise<void> {
  await mutate((s) => {
    s.ledgers = s.ledgers.filter((l) => l.id !== ledgerId);
    delete s.transactionsByLedger[ledgerId];
  });
}

export async function saveTransactionCloud(tx: FinanceTransaction, isEdit: boolean): Promise<void> {
  await mutate((s) => {
    s.transactionsByLedger[tx.ledgerId] = upsert(
      s.transactionsByLedger[tx.ledgerId] ?? [],
      tx,
      isEdit,
    );
  });
}

export async function batchImportTransactionsCloud(
  ledgerId: string,
  txList: FinanceTransaction[],
): Promise<void> {
  await mutate((s) => {
    const existing = s.transactionsByLedger[ledgerId] ?? [];
    const ids = new Set(txList.map((t) => t.id));
    s.transactionsByLedger[ledgerId] = [...existing.filter((t) => !ids.has(t.id)), ...txList];
  });
}

export async function deleteTransactionCloud(ledgerId: string, txId: string): Promise<void> {
  await mutate((s) => {
    s.transactionsByLedger[ledgerId] = (s.transactionsByLedger[ledgerId] ?? []).filter(
      (t) => t.id !== txId,
    );
  });
}

export async function batchDeleteTransactionsCloud(
  ledgerId: string,
  txIds: string[],
): Promise<void> {
  await mutate((s) => {
    const ids = new Set(txIds);
    s.transactionsByLedger[ledgerId] = (s.transactionsByLedger[ledgerId] ?? []).filter(
      (t) => !ids.has(t.id),
    );
  });
}

export async function saveFridayScheduleCloud(item: FridaySchedule, isEdit: boolean): Promise<void> {
  await mutate((s) => {
    s.fridaySchedules = upsert(s.fridaySchedules, item, isEdit);
  });
}

export async function deleteFridayScheduleCloud(id: string): Promise<void> {
  await mutate((s) => {
    s.fridaySchedules = s.fridaySchedules.filter((x) => x.id !== id);
  });
}

export async function saveEidScheduleCloud(item: EidSchedule, isEdit: boolean): Promise<void> {
  await mutate((s) => {
    s.eidSchedules = upsert(s.eidSchedules, item, isEdit);
  });
}

export async function deleteEidScheduleCloud(id: string): Promise<void> {
  await mutate((s) => {
    s.eidSchedules = s.eidSchedules.filter((x) => x.id !== id);
  });
}

export async function savePrayerConfigCloud(config: PrayerConfig): Promise<void> {
  await mutate((s) => {
    s.prayerConfig = config;
  });
}

export async function saveRamadhanTakjilCloud(item: RamadhanTakjil, isEdit: boolean): Promise<void> {
  await mutate((s) => {
    s.ramadhanTakjil = upsert(s.ramadhanTakjil, item, isEdit);
  });
}

export async function deleteRamadhanTakjilCloud(id: string): Promise<void> {
  await mutate((s) => {
    s.ramadhanTakjil = s.ramadhanTakjil.filter((x) => x.id !== id);
  });
}

export async function saveRamadhanNgajiCloud(item: RamadhanNgaji, isEdit: boolean): Promise<void> {
  await mutate((s) => {
    s.ramadhanNgaji = upsert(s.ramadhanNgaji, item, isEdit);
  });
}

export async function deleteRamadhanNgajiCloud(id: string): Promise<void> {
  await mutate((s) => {
    s.ramadhanNgaji = s.ramadhanNgaji.filter((x) => x.id !== id);
  });
}

export async function saveInventoryItemCloud(item: InventoryItem, isEdit: boolean): Promise<void> {
  await mutate((s) => {
    s.inventoryItems = upsert(s.inventoryItems, item, isEdit);
  });
}

export async function deleteInventoryItemCloud(id: string): Promise<void> {
  await mutate((s) => {
    s.inventoryItems = s.inventoryItems.filter((x) => x.id !== id);
  });
}

export async function saveZakatRecordCloud(item: ZakatRecord, isEdit: boolean): Promise<void> {
  await mutate((s) => {
    s.zakatRecords = upsert(s.zakatRecords, item, isEdit);
  });
}

export async function deleteZakatRecordCloud(id: string): Promise<void> {
  await mutate((s) => {
    s.zakatRecords = s.zakatRecords.filter((x) => x.id !== id);
  });
}

export async function saveZakatRecipientCloud(
  item: ZakatRecipient,
  isEdit: boolean,
): Promise<void> {
  await mutate((s) => {
    s.zakatRecipients = upsert(s.zakatRecipients, item, isEdit);
  });
}

export async function deleteZakatRecipientCloud(id: string): Promise<void> {
  await mutate((s) => {
    s.zakatRecipients = s.zakatRecipients.filter((x) => x.id !== id);
  });
}

export async function saveQurbanRecordCloud(item: QurbanRecord, isEdit: boolean): Promise<void> {
  await mutate((s) => {
    s.qurbanRecords = upsert(s.qurbanRecords, item, isEdit);
  });
}

export async function deleteQurbanRecordCloud(id: string): Promise<void> {
  await mutate((s) => {
    s.qurbanRecords = s.qurbanRecords.filter((x) => x.id !== id);
  });
}

export async function saveAgendaEventCloud(item: AgendaEvent, isEdit: boolean): Promise<void> {
  await mutate((s) => {
    s.agendaEvents = upsert(s.agendaEvents, item, isEdit);
  });
}

export async function deleteAgendaEventCloud(id: string): Promise<void> {
  await mutate((s) => {
    s.agendaEvents = s.agendaEvents.filter((x) => x.id !== id);
  });
}

export interface MosqueBackupData {
  profile: MosqueProfile;
  boardMembers: BoardMember[];
  ledgers: FinanceLedger[];
  transactionsByLedger: Record<string, FinanceTransaction[]>;
  fridaySchedules: FridaySchedule[];
  eidSchedules: EidSchedule[];
  ramadhanTakjil: RamadhanTakjil[];
  ramadhanNgaji: RamadhanNgaji[];
  inventoryItems?: InventoryItem[];
  zakatRecords?: ZakatRecord[];
  zakatRecipients?: ZakatRecipient[];
  qurbanRecords?: QurbanRecord[];
  agendaEvents?: AgendaEvent[];
  prayerConfig: PrayerConfig;
}

export async function restoreBackupToCloud(data: MosqueBackupData): Promise<void> {
  const state = normalizeState(data);
  await putServerState(state);
  cache = state;
  cacheHasServerData = true;
}
