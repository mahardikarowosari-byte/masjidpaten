export type MenuTab =
  | 'dasbor'
  | 'profil'
  | 'pengurus'
  | 'struktur'
  | 'keuangan'
  | 'jadwal-sholat'
  | 'jadwal-masjid'
  | 'inventaris'
  | 'zakat-qurban'
  | 'agenda'
  | 'layar-tv'
  | 'pengaturan';

export interface MosqueProfile {
  name: string;
  address: string;
  logoDataUrl?: string;
  heroPhotoDataUrl?: string;
  tvBgPhotoDataUrl?: string;
  foundedYear?: string;
  landArea?: string;
  buildingArea?: string;
  capacity?: string;
  phone?: string;
  email?: string;
  history?: string;
  vision?: string;
  mission?: string;
  facilities?: string;
  runningTextEnabled?: boolean;
  runningText?: string;
  runningTextColor?: string;
  runningTextBgColor?: string;
  runningTextSpeed?: number;
  zakatFitrahRiceManual?: number;
  zakatFitrahAmountManual?: number;
  zakatMalAmountManual?: number;
  fidyahRiceManual?: number;
  fidyahAmountManual?: number;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface BoardMember {
  id: string;
  name: string;
  roleTitle: string;
  tier: number;
  section: string;
  parentMemberId?: string;
  period?: string;
  duty?: string;
  orderIndex: number;
  phone?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FinanceLedger {
  id: string;
  title: string;
  description?: string;
  isDefault: boolean;
  orderIndex: number;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FinanceTransaction {
  id: string;
  ledgerId: string;
  date: string; // YYYY-MM-DD
  description: string;
  income: number;
  expense: number;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FinanceTransactionWithBalance extends FinanceTransaction {
  no: number;
  balance: number;
}

export interface FridaySchedule {
  id: string;
  date: string; // YYYY-MM-DD
  pasaran?: string;
  imam: string;
  khatib: string;
  muadzin: string;
  khutbahTheme?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EidSchedule {
  id: string;
  holidayType: 'Idul Fitri' | 'Idul Adha';
  hijriYear: string;
  date: string; // YYYY-MM-DD
  time: string;
  location?: string;
  imam: string;
  khatib: string;
  bilal: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RamadhanTakjil {
  id: string;
  ramadhanDay: number;
  date: string; // YYYY-MM-DD
  donorName: string;
  warga1?: string;
  warga2?: string;
  warga3?: string;
  warga4?: string;
  warga5?: string;
  menu?: string;
  portions?: string;
  notes?: string;
  orderIndex: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RamadhanNgaji {
  id: string;
  ramadhanDay: number;
  date: string; // YYYY-MM-DD
  activityType: string;
  time?: string;
  leaderName: string;
  topic?: string;
  notes?: string;
  orderIndex: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ReminderPrayerKey = 'imsak' | 'subuh' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya';
export type FardhuPrayerKey = 'subuh' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya';

export interface PrayerConfig {
  locationName: string;
  latitude: number;
  longitude: number;
  timezoneOffset: number;
  ihtiyatMinutes: number;
  method: string;
  reminderEnabled?: boolean;
  reminderMinutesBefore?: number;
  reminderPauseMinutesBefore?: number;
  reminderPrayers?: ReminderPrayerKey[];
  reminderAudioName?: string;
  reminderAudioNames?: Partial<Record<ReminderPrayerKey, string>>;
  reminderAudioUrls?: Partial<Record<ReminderPrayerKey, string>>;
  reminderVolume?: number;
  reminderLoop?: boolean;
  adzanDisplayMinutes?: number;
  iqomahEnabled?: boolean;
  iqomahWaitMinutes?: Partial<Record<FardhuPrayerKey, number>>;
  iqomahReminderText?: string;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  condition: 'Baik' | 'Perlu Perbaikan' | 'Rusak';
  acquiredYear?: string;
  location?: string;
  estimatedValue?: number;
  notes?: string;
  orderIndex: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ZakatRecord {
  id: string;
  recordType: 'Fitrah' | 'Mal' | 'Fidyah' | 'Infaq Zakat';
  year: string;
  date: string; // YYYY-MM-DD
  donorName: string;
  soulCount: number;
  riceKg: number;
  amount: number;
  status: 'Diterima' | 'Tersalurkan';
  notes?: string;
  orderIndex: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ZakatProgramType = 'Fitrah' | 'Mal' | 'Fidyah';

export interface ZakatRecipient {
  id: string;
  year: string;
  programType?: ZakatProgramType;
  name: string;
  category:
    | 'Fakir'
    | 'Miskin'
    | 'Amil'
    | 'Muallaf'
    | 'Riqab'
    | 'Gharim'
    | 'Fisabilillah'
    | 'Ibnu Sabil';
  shareWeight: number;
  status: 'Terdaftar' | 'Diterima';
  notes?: string;
  orderIndex: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QurbanRecord {
  id: string;
  year: string;
  animalType: 'Sapi' | 'Kerbau' | 'Kambing' | 'Domba';
  groupLabel: string;
  shohibulNames: string;
  estimatedWeightKg: number;
  portions: number;
  status: 'Terdaftar' | 'Disembelih' | 'Terbagikan';
  notes?: string;
  orderIndex: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AgendaEvent {
  id: string;
  title: string;
  category:
    | 'Pengajian Rutin'
    | 'TPA / Pendidikan'
    | 'Kerja Bakti'
    | 'Santunan Sosial'
    | 'Rapat Takmir'
    | 'Hari Besar Islam'
    | 'Lainnya';
  date: string; // YYYY-MM-DD
  time: string;
  location: string;
  pic?: string;
  status: 'Mendatang' | 'Berlangsung' | 'Selesai';
  description?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const FIELD_LIMITS = {
  MOSQUE_NAME_MAX: 150,
  ADDRESS_MAX: 300,
  LOGO_DATA_URL_MAX: 300000,
  HERO_PHOTO_DATA_URL_MAX: 350000,
  TV_BG_PHOTO_DATA_URL_MAX: 350000,
  MEMBER_NAME_MAX: 120,
  ROLE_TITLE_MAX: 120,
  SECTION_MAX: 100,
  DUTY_MAX: 300,
  LEDGER_TITLE_MAX: 100,
  LEDGER_DESC_MAX: 300,
  TX_DESC_MAX: 300,
  KHUTBAH_THEME_MAX: 200,
  NOTES_MAX: 400,
  RUNNING_TEXT_MAX: 500,
  INVENTORY_NAME_MAX: 150,
  INVENTORY_CATEGORY_MAX: 80,
  INVENTORY_UNIT_MAX: 40,
  INVENTORY_LOCATION_MAX: 120,
  ZAKAT_DONOR_MAX: 150,
  ZAKAT_RECIPIENT_NAME_MAX: 150,
  QURBAN_GROUP_MAX: 80,
  QURBAN_NAMES_MAX: 400,
  AGENDA_TITLE_MAX: 150,
  AGENDA_DESC_MAX: 500,
  REMINDER_AUDIO_NAME_MAX: 150,
  REMINDER_AUDIO_URL_MAX: 500,
  IQOMAH_REMINDER_TEXT_MAX: 250,
} as const;
