import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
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

export const BOOTSTRAPPED_ADMIN_EMAIL = 'pemudapaten051@gmail.com';

export function isUserAdmin(email: string | null | undefined, isAdminDocPresent: boolean): boolean {
  if (!email) return false;
  return email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() || isAdminDocPresent;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Compresses an uploaded image File into a crisp data URL small enough for Firestore document storage (< 250KB).
 */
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

export async function checkAdminDocument(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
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

export async function loadAllMosqueData(includeContacts: boolean): Promise<LoadedMosqueBundle> {
  let hasCloudData = false;

  // 1. Mosque Profile
  let profile: MosqueProfile = { ...DEFAULT_MOSQUE_PROFILE };
  try {
    const profileSnap = await getDoc(doc(db, 'mosque_profile', 'main'));
    if (profileSnap.exists()) {
      profile = profileSnap.data() as MosqueProfile;
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'mosque_profile/main');
  }

  // 2. Board Members
  let boardMembers: BoardMember[] = [...DEFAULT_BOARD_MEMBERS];
  try {
    const q = query(
      collection(db, 'board_members'),
      where('orderIndex', '>=', 0),
      orderBy('orderIndex', 'asc'),
      limit(100),
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      boardMembers = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BoardMember, 'id'>) }));
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'board_members');
  }

  // 2b. Admin-only private board contacts
  if (includeContacts) {
    try {
      const contactsSnap = await getDocs(query(collection(db, 'board_contacts'), limit(100)));
      const phoneMap: Record<string, string> = {};
      contactsSnap.forEach((d) => {
        const data = d.data() as { memberId: string; phone: string };
        phoneMap[data.memberId || d.id] = data.phone;
      });
      boardMembers = boardMembers.map((m) => ({
        ...m,
        phone: phoneMap[m.id] ?? m.phone ?? '',
      }));
    } catch {
      // Non-admin or no contacts yet
    }
  }

  // 3. Finance Ledgers & Transactions
  let ledgers: FinanceLedger[] = [...DEFAULT_FINANCE_LEDGERS];
  const transactionsByLedger: Record<string, FinanceTransaction[]> = {};

  try {
    const ledgerSnap = await getDocs(
      query(
        collection(db, 'finance_ledgers'),
        where('orderIndex', '>=', 0),
        orderBy('orderIndex', 'asc'),
        limit(30),
      ),
    );
    if (!ledgerSnap.empty) {
      ledgers = ledgerSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinanceLedger, 'id'>) }));
      hasCloudData = true;

      await Promise.all(
        ledgers.map(async (ledger) => {
          const txPath = `finance_ledgers/${ledger.id}/transactions`;
          try {
            const txSnap = await getDocs(
              query(collection(db, txPath), where('ledgerId', '==', ledger.id), limit(500)),
            );
            transactionsByLedger[ledger.id] = txSnap.docs
              .map((d) => ({
                id: d.id,
                ...(d.data() as Omit<FinanceTransaction, 'id'>),
              }))
              .sort((a, b) => a.date.localeCompare(b.date));
          } catch (err) {
            handleFirestoreError(err, OperationType.LIST, txPath);
          }
        }),
      );
    } else {
      Object.assign(transactionsByLedger, DEFAULT_FINANCE_TRANSACTIONS);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'finance_ledgers');
  }

  // 4. Friday Schedules
  let fridaySchedules: FridaySchedule[] = [...DEFAULT_FRIDAY_SCHEDULES];
  try {
    const fridaySnap = await getDocs(
      query(
        collection(db, 'friday_schedules'),
        where('date', '>=', '0000-00-00'),
        orderBy('date', 'asc'),
        limit(100),
      ),
    );
    if (!fridaySnap.empty) {
      fridaySchedules = fridaySnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<FridaySchedule, 'id'>),
      }));
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'friday_schedules');
  }

  // 5. Eid Schedules
  let eidSchedules: EidSchedule[] = [...DEFAULT_EID_SCHEDULES];
  try {
    const eidSnap = await getDocs(
      query(
        collection(db, 'eid_schedules'),
        where('date', '>=', '0000-00-00'),
        orderBy('date', 'asc'),
        limit(50),
      ),
    );
    if (!eidSnap.empty) {
      eidSchedules = eidSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<EidSchedule, 'id'>),
      }));
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'eid_schedules');
  }

  // 6. Prayer Config
  let prayerConfig: PrayerConfig = { ...DEFAULT_PRAYER_CONFIG };
  try {
    const prayerSnap = await getDoc(doc(db, 'prayer_config', 'main'));
    if (prayerSnap.exists()) {
      prayerConfig = {
        ...DEFAULT_PRAYER_CONFIG,
        ...(prayerSnap.data() as PrayerConfig),
      };
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'prayer_config/main');
  }

  // 7. Ramadhan Takjil
  let ramadhanTakjil: RamadhanTakjil[] = [...DEFAULT_RAMADHAN_TAKJIL];
  try {
    const takjilSnap = await getDocs(
      query(
        collection(db, 'ramadhan_takjil'),
        where('orderIndex', '>=', 0),
        orderBy('orderIndex', 'asc'),
        limit(60),
      ),
    );
    if (!takjilSnap.empty) {
      ramadhanTakjil = takjilSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RamadhanTakjil, 'id'>),
      }));
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'ramadhan_takjil');
  }

  // 8. Ramadhan Ngaji
  let ramadhanNgaji: RamadhanNgaji[] = [...DEFAULT_RAMADHAN_NGAJI];
  try {
    const ngajiSnap = await getDocs(
      query(
        collection(db, 'ramadhan_ngaji'),
        where('orderIndex', '>=', 0),
        orderBy('orderIndex', 'asc'),
        limit(100),
      ),
    );
    if (!ngajiSnap.empty) {
      ramadhanNgaji = ngajiSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RamadhanNgaji, 'id'>),
      }));
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'ramadhan_ngaji');
  }

  // 9. Inventory Items
  let inventoryItems: InventoryItem[] = [...DEFAULT_INVENTORY_ITEMS];
  try {
    const invSnap = await getDocs(
      query(
        collection(db, 'inventory_items'),
        where('orderIndex', '>=', 0),
        orderBy('orderIndex', 'asc'),
        limit(200),
      ),
    );
    if (!invSnap.empty) {
      inventoryItems = invSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<InventoryItem, 'id'>),
      }));
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'inventory_items');
  }

  // 10. Zakat Records
  let zakatRecords: ZakatRecord[] = [...DEFAULT_ZAKAT_RECORDS];
  try {
    const zakatSnap = await getDocs(
      query(
        collection(db, 'zakat_records'),
        where('orderIndex', '>=', 0),
        orderBy('orderIndex', 'asc'),
        limit(300),
      ),
    );
    if (!zakatSnap.empty) {
      zakatRecords = zakatSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ZakatRecord, 'id'>),
      }));
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'zakat_records');
  }

  // 11. Qurban Records
  let qurbanRecords: QurbanRecord[] = [...DEFAULT_QURBAN_RECORDS];
  try {
    const qurbanSnap = await getDocs(
      query(
        collection(db, 'qurban_records'),
        where('orderIndex', '>=', 0),
        orderBy('orderIndex', 'asc'),
        limit(100),
      ),
    );
    if (!qurbanSnap.empty) {
      qurbanRecords = qurbanSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<QurbanRecord, 'id'>),
      }));
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'qurban_records');
  }

  // 12. Agenda Events
  let agendaEvents: AgendaEvent[] = [...DEFAULT_AGENDA_EVENTS];
  try {
    const agendaSnap = await getDocs(
      query(
        collection(db, 'agenda_events'),
        where('date', '>=', '0000-00-00'),
        orderBy('date', 'asc'),
        limit(200),
      ),
    );
    if (!agendaSnap.empty) {
      agendaEvents = agendaSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AgendaEvent, 'id'>),
      }));
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'agenda_events');
  }

  // 10b. Zakat Recipients (Mustahik)
  let zakatRecipients: ZakatRecipient[] = [...DEFAULT_ZAKAT_RECIPIENTS];
  try {
    const recSnap = await getDocs(
      query(
        collection(db, 'zakat_recipients'),
        where('orderIndex', '>=', 0),
        orderBy('orderIndex', 'asc'),
        limit(300),
      ),
    );
    if (!recSnap.empty) {
      zakatRecipients = recSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ZakatRecipient, 'id'>),
      }));
      hasCloudData = true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'zakat_recipients');
  }

  return {
    profile,
    boardMembers,
    ledgers,
    transactionsByLedger,
    fridaySchedules,
    eidSchedules,
    ramadhanTakjil,
    ramadhanNgaji,
    inventoryItems,
    zakatRecords,
    zakatRecipients,
    qurbanRecords,
    agendaEvents,
    prayerConfig,
    hasCloudData,
  };
}

/**
 * Seeds initial Masjid Baitul Mahmud records into Firestore when an admin initializes cloud database.
 */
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
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Pengurus harus login terlebih dahulu.');

  const batch = writeBatch(db);
  const src = currentBundle ?? {
    profile: DEFAULT_MOSQUE_PROFILE,
    boardMembers: DEFAULT_BOARD_MEMBERS,
    ledgers: DEFAULT_FINANCE_LEDGERS,
    transactionsByLedger: DEFAULT_FINANCE_TRANSACTIONS,
    fridaySchedules: DEFAULT_FRIDAY_SCHEDULES,
    eidSchedules: DEFAULT_EID_SCHEDULES,
    ramadhanTakjil: DEFAULT_RAMADHAN_TAKJIL,
    ramadhanNgaji: DEFAULT_RAMADHAN_NGAJI,
    inventoryItems: DEFAULT_INVENTORY_ITEMS,
    zakatRecords: DEFAULT_ZAKAT_RECORDS,
    zakatRecipients: DEFAULT_ZAKAT_RECIPIENTS,
    qurbanRecords: DEFAULT_QURBAN_RECORDS,
    agendaEvents: DEFAULT_AGENDA_EVENTS,
    prayerConfig: DEFAULT_PRAYER_CONFIG,
  };

  const cleanProfile: Record<string, unknown> = {
    name: src.profile.name.slice(0, FIELD_LIMITS.MOSQUE_NAME_MAX),
    address: src.profile.address.slice(0, FIELD_LIMITS.ADDRESS_MAX),
    foundedYear: (src.profile.foundedYear ?? '').slice(0, 20),
    landArea: (src.profile.landArea ?? '').slice(0, 80),
    buildingArea: (src.profile.buildingArea ?? '').slice(0, 80),
    capacity: (src.profile.capacity ?? '').slice(0, 80),
    phone: (src.profile.phone ?? '').slice(0, 40),
    email: (src.profile.email ?? '').slice(0, 120),
    history: (src.profile.history ?? '').slice(0, 3000),
    vision: (src.profile.vision ?? '').slice(0, 1000),
    mission: (src.profile.mission ?? '').slice(0, 2000),
    facilities: (src.profile.facilities ?? '').slice(0, 1500),
    runningTextEnabled: src.profile.runningTextEnabled ?? true,
    runningText: (src.profile.runningText ?? '').slice(0, FIELD_LIMITS.RUNNING_TEXT_MAX),
    runningTextColor: (src.profile.runningTextColor ?? '#FEF3C7').slice(0, 20),
    runningTextBgColor: (src.profile.runningTextBgColor ?? '#0B3D25').slice(0, 20),
    runningTextSpeed: Math.min(120, Math.max(8, Number(src.profile.runningTextSpeed ?? 28))),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (src.profile.logoDataUrl) {
    cleanProfile.logoDataUrl = src.profile.logoDataUrl.slice(0, FIELD_LIMITS.LOGO_DATA_URL_MAX);
  }
  if (src.profile.heroPhotoDataUrl) {
    cleanProfile.heroPhotoDataUrl = src.profile.heroPhotoDataUrl.slice(0, FIELD_LIMITS.HERO_PHOTO_DATA_URL_MAX);
  }
  if (src.profile.tvBgPhotoDataUrl) {
    cleanProfile.tvBgPhotoDataUrl = src.profile.tvBgPhotoDataUrl.slice(0, FIELD_LIMITS.TV_BG_PHOTO_DATA_URL_MAX);
  }
  if (typeof src.profile.zakatFitrahRiceManual === 'number' && Number.isFinite(src.profile.zakatFitrahRiceManual)) {
    cleanProfile.zakatFitrahRiceManual = Math.max(0, Math.min(1000000, src.profile.zakatFitrahRiceManual));
  }
  if (typeof src.profile.zakatFitrahAmountManual === 'number' && Number.isFinite(src.profile.zakatFitrahAmountManual)) {
    cleanProfile.zakatFitrahAmountManual = Math.max(0, Math.min(100000000000, src.profile.zakatFitrahAmountManual));
  }
  if (typeof src.profile.zakatMalAmountManual === 'number' && Number.isFinite(src.profile.zakatMalAmountManual)) {
    cleanProfile.zakatMalAmountManual = Math.max(0, Math.min(100000000000, src.profile.zakatMalAmountManual));
  }
  if (typeof src.profile.fidyahRiceManual === 'number' && Number.isFinite(src.profile.fidyahRiceManual)) {
    cleanProfile.fidyahRiceManual = Math.max(0, Math.min(1000000, src.profile.fidyahRiceManual));
  }
  if (typeof src.profile.fidyahAmountManual === 'number' && Number.isFinite(src.profile.fidyahAmountManual)) {
    cleanProfile.fidyahAmountManual = Math.max(0, Math.min(100000000000, src.profile.fidyahAmountManual));
  }
  batch.set(doc(db, 'mosque_profile', 'main'), cleanProfile);

  batch.set(doc(db, 'prayer_config', 'main'), buildCleanPrayerConfigPayload(src.prayerConfig));

  for (const m of src.boardMembers) {
    batch.set(doc(db, 'board_members', m.id), {
      name: m.name.slice(0, FIELD_LIMITS.MEMBER_NAME_MAX),
      roleTitle: m.roleTitle.slice(0, FIELD_LIMITS.ROLE_TITLE_MAX),
      tier: m.tier,
      section: m.section.slice(0, FIELD_LIMITS.SECTION_MAX),
      ...(m.parentMemberId ? { parentMemberId: m.parentMemberId } : {}),
      ...(m.period ? { period: m.period.slice(0, 60) } : {}),
      ...(m.duty ? { duty: m.duty.slice(0, FIELD_LIMITS.DUTY_MAX) } : {}),
      orderIndex: m.orderIndex,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const l of src.ledgers) {
    batch.set(doc(db, 'finance_ledgers', l.id), {
      title: l.title.slice(0, FIELD_LIMITS.LEDGER_TITLE_MAX),
      description: (l.description ?? '').slice(0, FIELD_LIMITS.LEDGER_DESC_MAX),
      isDefault: l.isDefault,
      orderIndex: l.orderIndex,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const txs = src.transactionsByLedger[l.id] ?? [];
    for (const tx of txs) {
      batch.set(doc(db, `finance_ledgers/${l.id}/transactions`, tx.id), {
        ledgerId: l.id,
        date: tx.date,
        description: tx.description.slice(0, FIELD_LIMITS.TX_DESC_MAX),
        income: Math.max(0, Number(tx.income) || 0),
        expense: Math.max(0, Number(tx.expense) || 0),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  for (const f of src.fridaySchedules) {
    batch.set(doc(db, 'friday_schedules', f.id), {
      date: f.date,
      pasaran: (f.pasaran ?? '').slice(0, 40),
      imam: f.imam.slice(0, 120),
      khatib: f.khatib.slice(0, 120),
      muadzin: f.muadzin.slice(0, 120),
      khutbahTheme: (f.khutbahTheme ?? '').slice(0, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const e of src.eidSchedules) {
    batch.set(doc(db, 'eid_schedules', e.id), {
      holidayType: e.holidayType,
      hijriYear: e.hijriYear.slice(0, 30),
      date: e.date,
      time: e.time.slice(0, 20),
      location: (e.location ?? '').slice(0, 200),
      imam: e.imam.slice(0, 120),
      khatib: e.khatib.slice(0, 120),
      bilal: e.bilal.slice(0, 120),
      notes: (e.notes ?? '').slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const t of src.ramadhanTakjil) {
    batch.set(doc(db, 'ramadhan_takjil', t.id), {
      ramadhanDay: t.ramadhanDay,
      date: t.date,
      donorName: t.donorName.slice(0, 150),
      warga1: (t.warga1 ?? '').slice(0, 120),
      warga2: (t.warga2 ?? '').slice(0, 120),
      warga3: (t.warga3 ?? '').slice(0, 120),
      warga4: (t.warga4 ?? '').slice(0, 120),
      warga5: (t.warga5 ?? '').slice(0, 120),
      menu: (t.menu ?? '').slice(0, 200),
      portions: (t.portions ?? '').slice(0, 60),
      notes: (t.notes ?? '').slice(0, 300),
      orderIndex: t.orderIndex,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const n of src.ramadhanNgaji) {
    batch.set(doc(db, 'ramadhan_ngaji', n.id), {
      ramadhanDay: n.ramadhanDay,
      date: n.date,
      activityType: n.activityType.slice(0, 100),
      time: (n.time ?? '').slice(0, 40),
      leaderName: n.leaderName.slice(0, 150),
      topic: (n.topic ?? '').slice(0, 200),
      notes: (n.notes ?? '').slice(0, 300),
      orderIndex: n.orderIndex,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const item of src.inventoryItems ?? DEFAULT_INVENTORY_ITEMS) {
    batch.set(doc(db, 'inventory_items', item.id), {
      name: item.name.slice(0, FIELD_LIMITS.INVENTORY_NAME_MAX),
      category: item.category.slice(0, FIELD_LIMITS.INVENTORY_CATEGORY_MAX),
      quantity: Math.max(0, Number(item.quantity) || 0),
      unit: item.unit.slice(0, FIELD_LIMITS.INVENTORY_UNIT_MAX),
      condition: item.condition,
      ...(item.acquiredYear ? { acquiredYear: item.acquiredYear.slice(0, 20) } : {}),
      ...(item.location ? { location: item.location.slice(0, FIELD_LIMITS.INVENTORY_LOCATION_MAX) } : {}),
      ...(item.estimatedValue !== undefined ? { estimatedValue: Math.max(0, Number(item.estimatedValue) || 0) } : {}),
      ...(item.notes ? { notes: item.notes.slice(0, 300) } : {}),
      orderIndex: item.orderIndex,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const z of src.zakatRecords ?? DEFAULT_ZAKAT_RECORDS) {
    batch.set(doc(db, 'zakat_records', z.id), {
      recordType: z.recordType,
      year: z.year.slice(0, 20),
      date: z.date,
      donorName: z.donorName.slice(0, FIELD_LIMITS.ZAKAT_DONOR_MAX),
      soulCount: Math.max(0, Number(z.soulCount) || 0),
      riceKg: Math.max(0, Number(z.riceKg) || 0),
      amount: Math.max(0, Number(z.amount) || 0),
      status: z.status,
      ...(z.notes ? { notes: z.notes.slice(0, 300) } : {}),
      orderIndex: z.orderIndex,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const r of src.zakatRecipients ?? DEFAULT_ZAKAT_RECIPIENTS) {
    batch.set(doc(db, 'zakat_recipients', r.id), {
      year: r.year.slice(0, 20),
      programType: r.programType === 'Mal' || r.programType === 'Fidyah' ? r.programType : 'Fitrah',
      name: r.name.slice(0, FIELD_LIMITS.ZAKAT_RECIPIENT_NAME_MAX),
      category: r.category,
      shareWeight: Math.min(100, Math.max(0.5, Number(r.shareWeight) || 1)),
      status: r.status,
      ...(r.notes ? { notes: r.notes.slice(0, 300) } : {}),
      orderIndex: r.orderIndex,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const q of src.qurbanRecords ?? DEFAULT_QURBAN_RECORDS) {
    batch.set(doc(db, 'qurban_records', q.id), {
      year: q.year.slice(0, 20),
      animalType: q.animalType,
      groupLabel: q.groupLabel.slice(0, FIELD_LIMITS.QURBAN_GROUP_MAX),
      shohibulNames: q.shohibulNames.slice(0, FIELD_LIMITS.QURBAN_NAMES_MAX),
      estimatedWeightKg: Math.max(0, Number(q.estimatedWeightKg) || 0),
      portions: Math.max(0, Number(q.portions) || 0),
      status: q.status,
      ...(q.notes ? { notes: q.notes.slice(0, 300) } : {}),
      orderIndex: q.orderIndex,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const ev of src.agendaEvents ?? DEFAULT_AGENDA_EVENTS) {
    batch.set(doc(db, 'agenda_events', ev.id), {
      title: ev.title.slice(0, FIELD_LIMITS.AGENDA_TITLE_MAX),
      category: ev.category,
      date: ev.date,
      time: ev.time.slice(0, 40),
      location: ev.location.slice(0, 150),
      ...(ev.pic ? { pic: ev.pic.slice(0, 120) } : {}),
      status: ev.status,
      ...(ev.description ? { description: ev.description.slice(0, FIELD_LIMITS.AGENDA_DESC_MAX) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'initial_seed_batch');
  }
}

export async function saveMosqueProfileCloud(profile: MosqueProfile): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Belum login');
  const payload: Record<string, unknown> = {
    name: profile.name.slice(0, FIELD_LIMITS.MOSQUE_NAME_MAX),
    address: profile.address.slice(0, FIELD_LIMITS.ADDRESS_MAX),
    foundedYear: (profile.foundedYear ?? '').slice(0, 20),
    landArea: (profile.landArea ?? '').slice(0, 80),
    buildingArea: (profile.buildingArea ?? '').slice(0, 80),
    capacity: (profile.capacity ?? '').slice(0, 80),
    phone: (profile.phone ?? '').slice(0, 40),
    email: (profile.email ?? '').slice(0, 120),
    history: (profile.history ?? '').slice(0, 3000),
    vision: (profile.vision ?? '').slice(0, 1000),
    mission: (profile.mission ?? '').slice(0, 2000),
    facilities: (profile.facilities ?? '').slice(0, 1500),
    runningTextEnabled: profile.runningTextEnabled ?? true,
    runningText: (profile.runningText ?? '').slice(0, FIELD_LIMITS.RUNNING_TEXT_MAX),
    runningTextColor: (profile.runningTextColor ?? '#FEF3C7').slice(0, 20),
    runningTextBgColor: (profile.runningTextBgColor ?? '#0B3D25').slice(0, 20),
    runningTextSpeed: Math.min(120, Math.max(8, Number(profile.runningTextSpeed ?? 28))),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (profile.logoDataUrl) {
    payload.logoDataUrl = profile.logoDataUrl.slice(0, FIELD_LIMITS.LOGO_DATA_URL_MAX);
  }
  if (profile.heroPhotoDataUrl) {
    payload.heroPhotoDataUrl = profile.heroPhotoDataUrl.slice(0, FIELD_LIMITS.HERO_PHOTO_DATA_URL_MAX);
  }
  if (profile.tvBgPhotoDataUrl) {
    payload.tvBgPhotoDataUrl = profile.tvBgPhotoDataUrl.slice(0, FIELD_LIMITS.TV_BG_PHOTO_DATA_URL_MAX);
  }
  if (typeof profile.zakatFitrahRiceManual === 'number' && Number.isFinite(profile.zakatFitrahRiceManual)) {
    payload.zakatFitrahRiceManual = Math.max(0, Math.min(1000000, profile.zakatFitrahRiceManual));
  }
  if (typeof profile.zakatFitrahAmountManual === 'number' && Number.isFinite(profile.zakatFitrahAmountManual)) {
    payload.zakatFitrahAmountManual = Math.max(0, Math.min(100000000000, profile.zakatFitrahAmountManual));
  }
  if (typeof profile.zakatMalAmountManual === 'number' && Number.isFinite(profile.zakatMalAmountManual)) {
    payload.zakatMalAmountManual = Math.max(0, Math.min(100000000000, profile.zakatMalAmountManual));
  }
  if (typeof profile.fidyahRiceManual === 'number' && Number.isFinite(profile.fidyahRiceManual)) {
    payload.fidyahRiceManual = Math.max(0, Math.min(1000000, profile.fidyahRiceManual));
  }
  if (typeof profile.fidyahAmountManual === 'number' && Number.isFinite(profile.fidyahAmountManual)) {
    payload.fidyahAmountManual = Math.max(0, Math.min(100000000000, profile.fidyahAmountManual));
  }
  try {
    await setDoc(doc(db, 'mosque_profile', 'main'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'mosque_profile/main');
  }
}

export async function saveBoardMemberCloud(member: BoardMember, isEdit: boolean): Promise<void> {
  const path = `board_members/${member.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'board_members', member.id), {
        name: member.name.slice(0, FIELD_LIMITS.MEMBER_NAME_MAX),
        roleTitle: member.roleTitle.slice(0, FIELD_LIMITS.ROLE_TITLE_MAX),
        tier: member.tier,
        section: member.section.slice(0, FIELD_LIMITS.SECTION_MAX),
        parentMemberId: member.parentMemberId ?? '',
        period: (member.period ?? '').slice(0, 60),
        duty: (member.duty ?? '').slice(0, FIELD_LIMITS.DUTY_MAX),
        orderIndex: member.orderIndex,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'board_members', member.id), {
        name: member.name.slice(0, FIELD_LIMITS.MEMBER_NAME_MAX),
        roleTitle: member.roleTitle.slice(0, FIELD_LIMITS.ROLE_TITLE_MAX),
        tier: member.tier,
        section: member.section.slice(0, FIELD_LIMITS.SECTION_MAX),
        ...(member.parentMemberId ? { parentMemberId: member.parentMemberId } : {}),
        ...(member.period ? { period: member.period.slice(0, 60) } : {}),
        ...(member.duty ? { duty: member.duty.slice(0, FIELD_LIMITS.DUTY_MAX) } : {}),
        orderIndex: member.orderIndex,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (member.phone !== undefined) {
      await setDoc(doc(db, 'board_contacts', member.id), {
        memberId: member.id,
        phone: member.phone.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteBoardMemberCloud(memberId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'board_members', memberId));
    try {
      await deleteDoc(doc(db, 'board_contacts', memberId));
    } catch {
      // Optional contact doc may not exist
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `board_members/${memberId}`);
  }
}

export async function createFinanceLedgerCloud(ledger: FinanceLedger): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Belum login');
  try {
    await setDoc(doc(db, 'finance_ledgers', ledger.id), {
      title: ledger.title.slice(0, FIELD_LIMITS.LEDGER_TITLE_MAX),
      description: (ledger.description ?? '').slice(0, FIELD_LIMITS.LEDGER_DESC_MAX),
      isDefault: ledger.isDefault,
      orderIndex: ledger.orderIndex,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `finance_ledgers/${ledger.id}`);
  }
}

export async function updateFinanceLedgerCloud(ledger: FinanceLedger): Promise<void> {
  try {
    await updateDoc(doc(db, 'finance_ledgers', ledger.id), {
      title: ledger.title.slice(0, FIELD_LIMITS.LEDGER_TITLE_MAX),
      description: (ledger.description ?? '').slice(0, FIELD_LIMITS.LEDGER_DESC_MAX),
      orderIndex: ledger.orderIndex,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `finance_ledgers/${ledger.id}`);
  }
}

export async function deleteFinanceLedgerCloud(ledgerId: string): Promise<void> {
  try {
    const txSnap = await getDocs(
      query(
        collection(db, `finance_ledgers/${ledgerId}/transactions`),
        where('ledgerId', '==', ledgerId),
        limit(500),
      ),
    );
    const batch = writeBatch(db);
    txSnap.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'finance_ledgers', ledgerId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `finance_ledgers/${ledgerId}`);
  }
}

export async function saveTransactionCloud(tx: FinanceTransaction, isEdit: boolean): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Belum login');
  const txPath = `finance_ledgers/${tx.ledgerId}/transactions/${tx.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, `finance_ledgers/${tx.ledgerId}/transactions`, tx.id), {
        date: tx.date,
        description: tx.description.slice(0, FIELD_LIMITS.TX_DESC_MAX),
        income: Math.max(0, Number(tx.income) || 0),
        expense: Math.max(0, Number(tx.expense) || 0),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, `finance_ledgers/${tx.ledgerId}/transactions`, tx.id), {
        ledgerId: tx.ledgerId,
        date: tx.date,
        description: tx.description.slice(0, FIELD_LIMITS.TX_DESC_MAX),
        income: Math.max(0, Number(tx.income) || 0),
        expense: Math.max(0, Number(tx.expense) || 0),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, txPath);
  }
}

export async function batchImportTransactionsCloud(
  ledgerId: string,
  txList: FinanceTransaction[],
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Belum login');
  const chunkSize = 400;
  for (let i = 0; i < txList.length; i += chunkSize) {
    const chunk = txList.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const tx of chunk) {
      batch.set(doc(db, `finance_ledgers/${ledgerId}/transactions`, tx.id), {
        ledgerId,
        date: tx.date,
        description: tx.description.slice(0, FIELD_LIMITS.TX_DESC_MAX),
        income: Math.max(0, Number(tx.income) || 0),
        expense: Math.max(0, Number(tx.expense) || 0),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `finance_ledgers/${ledgerId}/transactions`);
    }
  }
}

export async function deleteTransactionCloud(ledgerId: string, txId: string): Promise<void> {
  const txPath = `finance_ledgers/${ledgerId}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, `finance_ledgers/${ledgerId}/transactions`, txId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, txPath);
  }
}

export async function batchDeleteTransactionsCloud(
  ledgerId: string,
  txIds: string[],
): Promise<void> {
  const chunkSize = 400;
  for (let i = 0; i < txIds.length; i += chunkSize) {
    const chunk = txIds.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const id of chunk) {
      batch.delete(doc(db, `finance_ledgers/${ledgerId}/transactions`, id));
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `finance_ledgers/${ledgerId}/transactions`);
    }
  }
}

export async function saveFridayScheduleCloud(item: FridaySchedule, isEdit: boolean): Promise<void> {
  const path = `friday_schedules/${item.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'friday_schedules', item.id), {
        date: item.date,
        pasaran: (item.pasaran ?? '').slice(0, 40),
        imam: item.imam.slice(0, 120),
        khatib: item.khatib.slice(0, 120),
        muadzin: item.muadzin.slice(0, 120),
        khutbahTheme: (item.khutbahTheme ?? '').slice(0, FIELD_LIMITS.KHUTBAH_THEME_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'friday_schedules', item.id), {
        date: item.date,
        pasaran: (item.pasaran ?? '').slice(0, 40),
        imam: item.imam.slice(0, 120),
        khatib: item.khatib.slice(0, 120),
        muadzin: item.muadzin.slice(0, 120),
        khutbahTheme: (item.khutbahTheme ?? '').slice(0, FIELD_LIMITS.KHUTBAH_THEME_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteFridayScheduleCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friday_schedules', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friday_schedules/${id}`);
  }
}

export async function saveEidScheduleCloud(item: EidSchedule, isEdit: boolean): Promise<void> {
  const path = `eid_schedules/${item.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'eid_schedules', item.id), {
        holidayType: item.holidayType,
        hijriYear: item.hijriYear.slice(0, 30),
        date: item.date,
        time: item.time.slice(0, 20),
        location: (item.location ?? '').slice(0, 200),
        imam: item.imam.slice(0, 120),
        khatib: item.khatib.slice(0, 120),
        bilal: item.bilal.slice(0, 120),
        notes: (item.notes ?? '').slice(0, FIELD_LIMITS.NOTES_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'eid_schedules', item.id), {
        holidayType: item.holidayType,
        hijriYear: item.hijriYear.slice(0, 30),
        date: item.date,
        time: item.time.slice(0, 20),
        location: (item.location ?? '').slice(0, 200),
        imam: item.imam.slice(0, 120),
        khatib: item.khatib.slice(0, 120),
        bilal: item.bilal.slice(0, 120),
        notes: (item.notes ?? '').slice(0, FIELD_LIMITS.NOTES_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteEidScheduleCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'eid_schedules', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `eid_schedules/${id}`);
  }
}

const VALID_REMINDER_PRAYERS = new Set(['imsak', 'subuh', 'dzuhur', 'ashar', 'maghrib', 'isya']);
const VALID_FARDHU_PRAYERS = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'] as const;

function buildCleanPrayerConfigPayload(config: PrayerConfig) {
  const reminderMinutesBefore = Math.min(
    30,
    Math.max(1, Math.round(Number(config.reminderMinutesBefore ?? 6) || 6)),
  );
  const rawPause = Math.min(
    15,
    Math.max(0, Math.round(Number(config.reminderPauseMinutesBefore ?? 1))),
  );
  const reminderPauseMinutesBefore =
    rawPause >= reminderMinutesBefore ? Math.max(0, reminderMinutesBefore - 1) : rawPause;

  const rawPrayers = Array.isArray(config.reminderPrayers)
    ? config.reminderPrayers
    : (DEFAULT_PRAYER_CONFIG.reminderPrayers ?? ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya']);
  const reminderPrayers = Array.from(
    new Set(rawPrayers.filter((k) => VALID_REMINDER_PRAYERS.has(String(k)))),
  ).slice(0, 6);

  const cleanAudioNames: Record<string, string> = {};
  if (config.reminderAudioNames && typeof config.reminderAudioNames === 'object') {
    for (const [k, v] of Object.entries(config.reminderAudioNames)) {
      if (VALID_REMINDER_PRAYERS.has(k) && typeof v === 'string' && v.trim()) {
        cleanAudioNames[k] = v.trim().slice(0, FIELD_LIMITS.REMINDER_AUDIO_NAME_MAX);
      }
    }
  }

  const cleanAudioUrls: Record<string, string> = {};
  if (config.reminderAudioUrls && typeof config.reminderAudioUrls === 'object') {
    for (const [k, v] of Object.entries(config.reminderAudioUrls)) {
      if (VALID_REMINDER_PRAYERS.has(k) && typeof v === 'string') {
        const trimmed = v.trim();
        if (/^https?:\/\//i.test(trimmed)) {
          cleanAudioUrls[k] = trimmed.slice(0, FIELD_LIMITS.REMINDER_AUDIO_URL_MAX);
        }
      }
    }
  }

  const defaultWaits = DEFAULT_PRAYER_CONFIG.iqomahWaitMinutes ?? {};
  const cleanIqomahWaits: Record<string, number> = {};
  for (const fk of VALID_FARDHU_PRAYERS) {
    const rawVal = config.iqomahWaitMinutes?.[fk] ?? defaultWaits[fk] ?? 10;
    cleanIqomahWaits[fk] = Math.min(30, Math.max(1, Math.round(Number(rawVal) || 10)));
  }

  return {
    locationName: String(config.locationName || DEFAULT_PRAYER_CONFIG.locationName).slice(0, 150),
    latitude: Number.isFinite(Number(config.latitude))
      ? Number(config.latitude)
      : DEFAULT_PRAYER_CONFIG.latitude,
    longitude: Number.isFinite(Number(config.longitude))
      ? Number(config.longitude)
      : DEFAULT_PRAYER_CONFIG.longitude,
    timezoneOffset: Number.isFinite(Number(config.timezoneOffset))
      ? Number(config.timezoneOffset)
      : 7,
    ihtiyatMinutes: Math.min(15, Math.max(-15, Number(config.ihtiyatMinutes) || 0)),
    method: String(config.method || 'Kemenag RI').slice(0, 60),
    reminderEnabled: Boolean(config.reminderEnabled ?? true),
    reminderMinutesBefore,
    reminderPauseMinutesBefore,
    reminderPrayers,
    reminderAudioName: String(config.reminderAudioName ?? '').slice(
      0,
      FIELD_LIMITS.REMINDER_AUDIO_NAME_MAX,
    ),
    reminderAudioNames: cleanAudioNames,
    reminderAudioUrls: cleanAudioUrls,
    reminderVolume: Math.min(100, Math.max(0, Math.round(Number(config.reminderVolume ?? 85)))),
    reminderLoop: Boolean(config.reminderLoop ?? true),
    adzanDisplayMinutes: Math.min(
      10,
      Math.max(1, Math.round(Number(config.adzanDisplayMinutes ?? 3) || 3)),
    ),
    iqomahEnabled: Boolean(config.iqomahEnabled ?? true),
    iqomahWaitMinutes: cleanIqomahWaits,
    iqomahReminderText: String(
      config.iqomahReminderText ??
        DEFAULT_PRAYER_CONFIG.iqomahReminderText ??
        '',
    ).slice(0, FIELD_LIMITS.IQOMAH_REMINDER_TEXT_MAX),
    updatedAt: serverTimestamp(),
  };
}

export async function savePrayerConfigCloud(config: PrayerConfig): Promise<void> {
  try {
    await setDoc(doc(db, 'prayer_config', 'main'), buildCleanPrayerConfigPayload(config));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'prayer_config/main');
  }
}

export async function saveRamadhanTakjilCloud(item: RamadhanTakjil, isEdit: boolean): Promise<void> {
  const path = `ramadhan_takjil/${item.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'ramadhan_takjil', item.id), {
        ramadhanDay: item.ramadhanDay,
        date: item.date,
        donorName: item.donorName.slice(0, 150),
        warga1: (item.warga1 ?? '').slice(0, 120),
        warga2: (item.warga2 ?? '').slice(0, 120),
        warga3: (item.warga3 ?? '').slice(0, 120),
        warga4: (item.warga4 ?? '').slice(0, 120),
        warga5: (item.warga5 ?? '').slice(0, 120),
        menu: (item.menu ?? '').slice(0, 200),
        portions: (item.portions ?? '').slice(0, 60),
        notes: (item.notes ?? '').slice(0, 300),
        orderIndex: item.orderIndex,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'ramadhan_takjil', item.id), {
        ramadhanDay: item.ramadhanDay,
        date: item.date,
        donorName: item.donorName.slice(0, 150),
        warga1: (item.warga1 ?? '').slice(0, 120),
        warga2: (item.warga2 ?? '').slice(0, 120),
        warga3: (item.warga3 ?? '').slice(0, 120),
        warga4: (item.warga4 ?? '').slice(0, 120),
        warga5: (item.warga5 ?? '').slice(0, 120),
        menu: (item.menu ?? '').slice(0, 200),
        portions: (item.portions ?? '').slice(0, 60),
        notes: (item.notes ?? '').slice(0, 300),
        orderIndex: item.orderIndex,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteRamadhanTakjilCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ramadhan_takjil', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `ramadhan_takjil/${id}`);
  }
}

export async function saveRamadhanNgajiCloud(item: RamadhanNgaji, isEdit: boolean): Promise<void> {
  const path = `ramadhan_ngaji/${item.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'ramadhan_ngaji', item.id), {
        ramadhanDay: item.ramadhanDay,
        date: item.date,
        activityType: item.activityType.slice(0, 100),
        time: (item.time ?? '').slice(0, 40),
        leaderName: item.leaderName.slice(0, 150),
        topic: (item.topic ?? '').slice(0, 200),
        notes: (item.notes ?? '').slice(0, 300),
        orderIndex: item.orderIndex,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'ramadhan_ngaji', item.id), {
        ramadhanDay: item.ramadhanDay,
        date: item.date,
        activityType: item.activityType.slice(0, 100),
        time: (item.time ?? '').slice(0, 40),
        leaderName: item.leaderName.slice(0, 150),
        topic: (item.topic ?? '').slice(0, 200),
        notes: (item.notes ?? '').slice(0, 300),
        orderIndex: item.orderIndex,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteRamadhanNgajiCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ramadhan_ngaji', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `ramadhan_ngaji/${id}`);
  }
}

// --- Inventory Items CRUD ---
export async function saveInventoryItemCloud(item: InventoryItem, isEdit: boolean): Promise<void> {
  const path = `inventory_items/${item.id}`;
  const common = {
    name: item.name.slice(0, FIELD_LIMITS.INVENTORY_NAME_MAX),
    category: item.category.slice(0, FIELD_LIMITS.INVENTORY_CATEGORY_MAX),
    quantity: Math.max(0, Number(item.quantity) || 0),
    unit: item.unit.slice(0, FIELD_LIMITS.INVENTORY_UNIT_MAX),
    condition: item.condition,
    acquiredYear: (item.acquiredYear ?? '').slice(0, 20),
    location: (item.location ?? '').slice(0, FIELD_LIMITS.INVENTORY_LOCATION_MAX),
    estimatedValue: Math.max(0, Number(item.estimatedValue) || 0),
    notes: (item.notes ?? '').slice(0, 300),
    orderIndex: item.orderIndex,
    updatedAt: serverTimestamp(),
  };
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'inventory_items', item.id), common);
    } else {
      await setDoc(doc(db, 'inventory_items', item.id), { ...common, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteInventoryItemCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'inventory_items', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `inventory_items/${id}`);
  }
}

// --- Zakat Records CRUD ---
export async function saveZakatRecordCloud(item: ZakatRecord, isEdit: boolean): Promise<void> {
  const path = `zakat_records/${item.id}`;
  const common = {
    recordType: item.recordType,
    year: item.year.slice(0, 20),
    date: item.date,
    donorName: item.donorName.slice(0, FIELD_LIMITS.ZAKAT_DONOR_MAX),
    soulCount: Math.max(0, Number(item.soulCount) || 0),
    riceKg: Math.max(0, Number(item.riceKg) || 0),
    amount: Math.max(0, Number(item.amount) || 0),
    status: item.status,
    notes: (item.notes ?? '').slice(0, 300),
    orderIndex: item.orderIndex,
    updatedAt: serverTimestamp(),
  };
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'zakat_records', item.id), common);
    } else {
      await setDoc(doc(db, 'zakat_records', item.id), { ...common, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteZakatRecordCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'zakat_records', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `zakat_records/${id}`);
  }
}

// --- Zakat Recipients CRUD ---
export async function saveZakatRecipientCloud(item: ZakatRecipient, isEdit: boolean): Promise<void> {
  const path = `zakat_recipients/${item.id}`;
  const common = {
    year: item.year.slice(0, 20),
    programType:
      item.programType === 'Mal' || item.programType === 'Fidyah' ? item.programType : 'Fitrah',
    name: item.name.slice(0, FIELD_LIMITS.ZAKAT_RECIPIENT_NAME_MAX),
    category: item.category,
    shareWeight: Math.min(100, Math.max(0.5, Number(item.shareWeight) || 1)),
    status: item.status,
    notes: (item.notes ?? '').slice(0, 300),
    orderIndex: item.orderIndex,
    updatedAt: serverTimestamp(),
  };
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'zakat_recipients', item.id), common);
    } else {
      await setDoc(doc(db, 'zakat_recipients', item.id), { ...common, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteZakatRecipientCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'zakat_recipients', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `zakat_recipients/${id}`);
  }
}

// --- Qurban Records CRUD ---
export async function saveQurbanRecordCloud(item: QurbanRecord, isEdit: boolean): Promise<void> {
  const path = `qurban_records/${item.id}`;
  const common = {
    year: item.year.slice(0, 20),
    animalType: item.animalType,
    groupLabel: item.groupLabel.slice(0, FIELD_LIMITS.QURBAN_GROUP_MAX),
    shohibulNames: item.shohibulNames.slice(0, FIELD_LIMITS.QURBAN_NAMES_MAX),
    estimatedWeightKg: Math.max(0, Number(item.estimatedWeightKg) || 0),
    portions: Math.max(0, Number(item.portions) || 0),
    status: item.status,
    notes: (item.notes ?? '').slice(0, 300),
    orderIndex: item.orderIndex,
    updatedAt: serverTimestamp(),
  };
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'qurban_records', item.id), common);
    } else {
      await setDoc(doc(db, 'qurban_records', item.id), { ...common, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteQurbanRecordCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'qurban_records', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `qurban_records/${id}`);
  }
}

// --- Agenda Events CRUD ---
export async function saveAgendaEventCloud(item: AgendaEvent, isEdit: boolean): Promise<void> {
  const path = `agenda_events/${item.id}`;
  const common = {
    title: item.title.slice(0, FIELD_LIMITS.AGENDA_TITLE_MAX),
    category: item.category,
    date: item.date,
    time: item.time.slice(0, 40),
    location: item.location.slice(0, 150),
    pic: (item.pic ?? '').slice(0, 120),
    status: item.status,
    description: (item.description ?? '').slice(0, FIELD_LIMITS.AGENDA_DESC_MAX),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'agenda_events', item.id), common);
    } else {
      await setDoc(doc(db, 'agenda_events', item.id), { ...common, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAgendaEventCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'agenda_events', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `agenda_events/${id}`);
  }
}

// --- Safe Chunked Restore Backup JSON to Firestore ---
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
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Pengurus harus login terlebih dahulu untuk memulihkan ke Cloud.');

  type SetOp = { ref: ReturnType<typeof doc>; payload: Record<string, unknown> };
  const ops: SetOp[] = [];
  const safeId = (raw: string | undefined, fallbackPrefix: string) =>
    raw && /^[a-zA-Z0-9_-]{1,128}$/.test(raw) ? raw : makeSafeId(fallbackPrefix);

  const cleanProfile: Record<string, unknown> = {
    name: String(data.profile.name || DEFAULT_MOSQUE_PROFILE.name).slice(0, FIELD_LIMITS.MOSQUE_NAME_MAX),
    address: String(data.profile.address || DEFAULT_MOSQUE_PROFILE.address).slice(0, FIELD_LIMITS.ADDRESS_MAX),
    foundedYear: String(data.profile.foundedYear ?? '').slice(0, 20),
    landArea: String(data.profile.landArea ?? '').slice(0, 80),
    buildingArea: String(data.profile.buildingArea ?? '').slice(0, 80),
    capacity: String(data.profile.capacity ?? '').slice(0, 80),
    phone: String(data.profile.phone ?? '').slice(0, 40),
    email: String(data.profile.email ?? '').slice(0, 120),
    history: String(data.profile.history ?? '').slice(0, 3000),
    vision: String(data.profile.vision ?? '').slice(0, 1000),
    mission: String(data.profile.mission ?? '').slice(0, 2000),
    facilities: String(data.profile.facilities ?? '').slice(0, 1500),
    runningTextEnabled: Boolean(data.profile.runningTextEnabled ?? true),
    runningText: String(data.profile.runningText ?? '').slice(0, FIELD_LIMITS.RUNNING_TEXT_MAX),
    runningTextColor: String(data.profile.runningTextColor ?? '#FEF3C7').slice(0, 20),
    runningTextBgColor: String(data.profile.runningTextBgColor ?? '#0B3D25').slice(0, 20),
    runningTextSpeed: Math.min(120, Math.max(8, Number(data.profile.runningTextSpeed ?? 28))),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (data.profile.logoDataUrl) {
    cleanProfile.logoDataUrl = String(data.profile.logoDataUrl).slice(0, FIELD_LIMITS.LOGO_DATA_URL_MAX);
  }
  if (data.profile.heroPhotoDataUrl) {
    cleanProfile.heroPhotoDataUrl = String(data.profile.heroPhotoDataUrl).slice(0, FIELD_LIMITS.HERO_PHOTO_DATA_URL_MAX);
  }
  if (data.profile.tvBgPhotoDataUrl) {
    cleanProfile.tvBgPhotoDataUrl = String(data.profile.tvBgPhotoDataUrl).slice(0, FIELD_LIMITS.TV_BG_PHOTO_DATA_URL_MAX);
  }
  if (typeof data.profile.zakatFitrahRiceManual === 'number' && Number.isFinite(data.profile.zakatFitrahRiceManual)) {
    cleanProfile.zakatFitrahRiceManual = Math.max(0, Math.min(1000000, data.profile.zakatFitrahRiceManual));
  }
  if (typeof data.profile.zakatFitrahAmountManual === 'number' && Number.isFinite(data.profile.zakatFitrahAmountManual)) {
    cleanProfile.zakatFitrahAmountManual = Math.max(0, Math.min(100000000000, data.profile.zakatFitrahAmountManual));
  }
  if (typeof data.profile.zakatMalAmountManual === 'number' && Number.isFinite(data.profile.zakatMalAmountManual)) {
    cleanProfile.zakatMalAmountManual = Math.max(0, Math.min(100000000000, data.profile.zakatMalAmountManual));
  }
  if (typeof data.profile.fidyahRiceManual === 'number' && Number.isFinite(data.profile.fidyahRiceManual)) {
    cleanProfile.fidyahRiceManual = Math.max(0, Math.min(1000000, data.profile.fidyahRiceManual));
  }
  if (typeof data.profile.fidyahAmountManual === 'number' && Number.isFinite(data.profile.fidyahAmountManual)) {
    cleanProfile.fidyahAmountManual = Math.max(0, Math.min(100000000000, data.profile.fidyahAmountManual));
  }
  ops.push({ ref: doc(db, 'mosque_profile', 'main'), payload: cleanProfile });

  ops.push({
    ref: doc(db, 'prayer_config', 'main'),
    payload: buildCleanPrayerConfigPayload(data.prayerConfig),
  });

  for (const m of data.boardMembers ?? []) {
    const id = safeId(m.id, 'pengurus');
    ops.push({
      ref: doc(db, 'board_members', id),
      payload: {
        name: String(m.name).slice(0, FIELD_LIMITS.MEMBER_NAME_MAX),
        roleTitle: String(m.roleTitle).slice(0, FIELD_LIMITS.ROLE_TITLE_MAX),
        tier: Math.min(6, Math.max(1, Number(m.tier) || 1)),
        section: String(m.section || 'Umum').slice(0, FIELD_LIMITS.SECTION_MAX),
        ...(m.parentMemberId ? { parentMemberId: String(m.parentMemberId).slice(0, 128) } : {}),
        ...(m.period ? { period: String(m.period).slice(0, 60) } : {}),
        ...(m.duty ? { duty: String(m.duty).slice(0, FIELD_LIMITS.DUTY_MAX) } : {}),
        orderIndex: Math.max(0, Number(m.orderIndex) || 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  // Write ledgers first so parent exists when transactions are created
  const ledgerBatch = writeBatch(db);
  for (const l of data.ledgers ?? []) {
    const lid = safeId(l.id, 'ledger');
    ledgerBatch.set(doc(db, 'finance_ledgers', lid), {
      title: String(l.title).slice(0, FIELD_LIMITS.LEDGER_TITLE_MAX),
      description: String(l.description ?? '').slice(0, FIELD_LIMITS.LEDGER_DESC_MAX),
      isDefault: Boolean(l.isDefault),
      orderIndex: Math.max(0, Number(l.orderIndex) || 0),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  if ((data.ledgers ?? []).length > 0) {
    await ledgerBatch.commit();
  }

  for (const l of data.ledgers ?? []) {
    const lid = safeId(l.id, 'ledger');
    for (const tx of data.transactionsByLedger?.[l.id] ?? []) {
      const txId = safeId(tx.id, 'tx');
      ops.push({
        ref: doc(db, `finance_ledgers/${lid}/transactions`, txId),
        payload: {
          ledgerId: lid,
          date: /^\d{4}-\d{2}-\d{2}$/.test(tx.date) ? tx.date : '2026-01-01',
          description: String(tx.description || '-').slice(0, FIELD_LIMITS.TX_DESC_MAX),
          income: Math.max(0, Number(tx.income) || 0),
          expense: Math.max(0, Number(tx.expense) || 0),
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    }
  }

  for (const f of data.fridaySchedules ?? []) {
    ops.push({
      ref: doc(db, 'friday_schedules', safeId(f.id, 'jumat')),
      payload: {
        date: f.date,
        pasaran: String(f.pasaran ?? '').slice(0, 40),
        imam: String(f.imam).slice(0, 120),
        khatib: String(f.khatib).slice(0, 120),
        muadzin: String(f.muadzin).slice(0, 120),
        khutbahTheme: String(f.khutbahTheme ?? '').slice(0, FIELD_LIMITS.KHUTBAH_THEME_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const e of data.eidSchedules ?? []) {
    ops.push({
      ref: doc(db, 'eid_schedules', safeId(e.id, 'eid')),
      payload: {
        holidayType: e.holidayType === 'Idul Adha' ? 'Idul Adha' : 'Idul Fitri',
        hijriYear: String(e.hijriYear).slice(0, 30),
        date: e.date,
        time: String(e.time).slice(0, 20),
        location: String(e.location ?? '').slice(0, 200),
        imam: String(e.imam).slice(0, 120),
        khatib: String(e.khatib).slice(0, 120),
        bilal: String(e.bilal).slice(0, 120),
        notes: String(e.notes ?? '').slice(0, FIELD_LIMITS.NOTES_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const t of data.ramadhanTakjil ?? []) {
    ops.push({
      ref: doc(db, 'ramadhan_takjil', safeId(t.id, 'takjil')),
      payload: {
        ramadhanDay: Math.min(30, Math.max(1, Number(t.ramadhanDay) || 1)),
        date: t.date,
        donorName: String(t.donorName || '-').slice(0, 150),
        warga1: String(t.warga1 ?? '').slice(0, 120),
        warga2: String(t.warga2 ?? '').slice(0, 120),
        warga3: String(t.warga3 ?? '').slice(0, 120),
        warga4: String(t.warga4 ?? '').slice(0, 120),
        warga5: String(t.warga5 ?? '').slice(0, 120),
        menu: String(t.menu ?? '').slice(0, 200),
        portions: String(t.portions ?? '').slice(0, 60),
        notes: String(t.notes ?? '').slice(0, 300),
        orderIndex: Math.max(0, Number(t.orderIndex) || 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const n of data.ramadhanNgaji ?? []) {
    ops.push({
      ref: doc(db, 'ramadhan_ngaji', safeId(n.id, 'ngaji')),
      payload: {
        ramadhanDay: Math.min(30, Math.max(1, Number(n.ramadhanDay) || 1)),
        date: n.date,
        activityType: String(n.activityType || 'Ngaji Ramadhan').slice(0, 100),
        time: String(n.time ?? '').slice(0, 40),
        leaderName: String(n.leaderName || '-').slice(0, 150),
        topic: String(n.topic ?? '').slice(0, 200),
        notes: String(n.notes ?? '').slice(0, 300),
        orderIndex: Math.max(0, Number(n.orderIndex) || 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const item of data.inventoryItems ?? []) {
    ops.push({
      ref: doc(db, 'inventory_items', safeId(item.id, 'inv')),
      payload: {
        name: String(item.name).slice(0, FIELD_LIMITS.INVENTORY_NAME_MAX),
        category: String(item.category).slice(0, FIELD_LIMITS.INVENTORY_CATEGORY_MAX),
        quantity: Math.max(0, Number(item.quantity) || 0),
        unit: String(item.unit).slice(0, FIELD_LIMITS.INVENTORY_UNIT_MAX),
        condition: item.condition,
        acquiredYear: String(item.acquiredYear ?? '').slice(0, 20),
        location: String(item.location ?? '').slice(0, FIELD_LIMITS.INVENTORY_LOCATION_MAX),
        estimatedValue: Math.max(0, Number(item.estimatedValue) || 0),
        notes: String(item.notes ?? '').slice(0, 300),
        orderIndex: Math.max(0, Number(item.orderIndex) || 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const z of data.zakatRecords ?? []) {
    ops.push({
      ref: doc(db, 'zakat_records', safeId(z.id, 'zakat')),
      payload: {
        recordType: z.recordType,
        year: String(z.year).slice(0, 20),
        date: z.date,
        donorName: String(z.donorName).slice(0, FIELD_LIMITS.ZAKAT_DONOR_MAX),
        soulCount: Math.max(0, Number(z.soulCount) || 0),
        riceKg: Math.max(0, Number(z.riceKg) || 0),
        amount: Math.max(0, Number(z.amount) || 0),
        status: z.status,
        notes: String(z.notes ?? '').slice(0, 300),
        orderIndex: Math.max(0, Number(z.orderIndex) || 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const r of data.zakatRecipients ?? []) {
    ops.push({
      ref: doc(db, 'zakat_recipients', safeId(r.id, 'mustahik')),
      payload: {
        year: String(r.year).slice(0, 20),
        programType: r.programType === 'Mal' || r.programType === 'Fidyah' ? r.programType : 'Fitrah',
        name: String(r.name).slice(0, FIELD_LIMITS.ZAKAT_RECIPIENT_NAME_MAX),
        category: r.category,
        shareWeight: Math.min(100, Math.max(0.5, Number(r.shareWeight) || 1)),
        status: r.status,
        notes: String(r.notes ?? '').slice(0, 300),
        orderIndex: Math.max(0, Number(r.orderIndex) || 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const q of data.qurbanRecords ?? []) {
    ops.push({
      ref: doc(db, 'qurban_records', safeId(q.id, 'qurban')),
      payload: {
        year: String(q.year).slice(0, 20),
        animalType: q.animalType,
        groupLabel: String(q.groupLabel).slice(0, FIELD_LIMITS.QURBAN_GROUP_MAX),
        shohibulNames: String(q.shohibulNames).slice(0, FIELD_LIMITS.QURBAN_NAMES_MAX),
        estimatedWeightKg: Math.max(0, Number(q.estimatedWeightKg) || 0),
        portions: Math.max(0, Number(q.portions) || 0),
        status: q.status,
        notes: String(q.notes ?? '').slice(0, 300),
        orderIndex: Math.max(0, Number(q.orderIndex) || 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  for (const ev of data.agendaEvents ?? []) {
    ops.push({
      ref: doc(db, 'agenda_events', safeId(ev.id, 'agenda')),
      payload: {
        title: String(ev.title).slice(0, FIELD_LIMITS.AGENDA_TITLE_MAX),
        category: ev.category,
        date: ev.date,
        time: String(ev.time).slice(0, 40),
        location: String(ev.location).slice(0, 150),
        pic: String(ev.pic ?? '').slice(0, 120),
        status: ev.status,
        description: String(ev.description ?? '').slice(0, FIELD_LIMITS.AGENDA_DESC_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  const chunkSize = 350;
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + chunkSize)) {
      batch.set(op.ref, op.payload);
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'restore_backup_json');
    }
  }
}
