import type { PrayerConfig } from '../types/mosque';

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];
const BULAN_MASEHI_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const BULAN_HIJRI_ID = [
  'Muharram',
  'Safar',
  "Rabi'ul Awal",
  "Rabi'ul Akhir",
  'Jumadil Awal',
  'Jumadil Akhir',
  'Rajab',
  "Sya'ban",
  'Ramadhan',
  'Syawal',
  "Dzulqa'dah",
  'Dzulhijjah',
];

const PASARAN_JAWA = ['Manis', 'Paing', 'Pon', 'Wage', 'Kliwon'];

export function formatNationalDate(date: Date): { dayName: string; fullDate: string; timeStr: string } {
  const dayName = HARI_ID[date.getDay()];
  const day = date.getDate();
  const month = BULAN_MASEHI_ID[date.getMonth()];
  const year = date.getFullYear();

  const pad = (n: number) => String(n).padStart(2, '0');
  const timeStr = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} WIB`;

  return {
    dayName,
    fullDate: `${dayName}, ${day} ${month} ${year}`,
    timeStr,
  };
}

/**
 * Formats a Date into accurate Hijri date in Bahasa Indonesia using Intl Islamic Umm al-Qura calendar,
 * with a mathematical Kuwaiti tabular fallback if browser ICU omits numeric month parts.
 */
export function formatHijriDate(date: Date): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const parts = formatter.formatToParts(date);
    const dayPart = parts.find((p) => p.type === 'day')?.value;
    const monthPart = parts.find((p) => p.type === 'month')?.value;
    const yearPart = parts.find((p) => p.type === 'year')?.value;

    if (dayPart && monthPart && yearPart) {
      const mIdx = parseInt(monthPart, 10) - 1;
      const monthName = BULAN_HIJRI_ID[mIdx] ?? monthPart;
      const cleanYear = yearPart.replace(/\D/g, '');
      return `${dayPart} ${monthName} ${cleanYear} H`;
    }
  } catch {
    // Fallback to algorithmic conversion below
  }

  return algorithmicHijri(date);
}

function algorithmicHijri(date: Date): string {
  const d = date.getDate();
  const m = date.getMonth() + 1;
  const y = date.getFullYear();

  const jd =
    Math.floor((1461 * (y + 4800 + Math.floor((m - 14) / 12))) / 4) +
    Math.floor((367 * (m - 2 - 12 * Math.floor((m - 14) / 12))) / 12) -
    Math.floor((3 * Math.floor((y + 4900 + Math.floor((m - 14) / 12)) / 100)) / 4) +
    d -
    32075;

  let l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const hMonth = Math.floor((24 * l) / 709);
  const hDay = l - Math.floor((709 * hMonth) / 24);
  const hYear = 30 * n + j - 30;

  return `${hDay} ${BULAN_HIJRI_ID[hMonth - 1] ?? ''} ${hYear} H`;
}

export function getPasaranJawa(yyyyMmDd: string): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  if (!y || !m || !d) return '';
  const target = Date.UTC(y, m - 1, d);
  // Reference: 1970-01-01 was Kamis Wage (index 3 in ['Legi','Pahing','Pon','Wage','Kliwon'])
  const diffDays = Math.round(target / 86400000);
  const pasaranIdx = (((diffDays + 3) % 5) + 5) % 5;
  const dayOfWeek = new Date(target).getUTCDay();
  return `${HARI_ID[dayOfWeek]} ${PASARAN_JAWA[pasaranIdx]}`;
}

export function formatDateIndo(yyyyMmDd: string): string {
  if (!yyyyMmDd || !/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return yyyyMmDd;
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const monthName = BULAN_MASEHI_ID[m - 1] ?? String(m);
  return `${String(d).padStart(2, '0')} ${monthName} ${y}`;
}

export function formatDateShort(yyyyMmDd: string): string {
  if (!yyyyMmDd || !/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return yyyyMmDd;
  const [y, m, d] = yyyyMmDd.split('-');
  return `${d}/${m}/${y}`;
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export interface DailyPrayerTimes {
  imsak: string;
  subuh: string;
  terbit: string;
  dhuha: string;
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
  rawMinutes: Record<'imsak' | 'subuh' | 'terbit' | 'dhuha' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya', number>;
}

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

function fixAngle(a: number): number {
  let res = a - 360 * Math.floor(a / 360);
  return res < 0 ? res + 360 : res;
}

function fixHour(h: number): number {
  let res = h - 24 * Math.floor(h / 24);
  return res < 0 ? res + 24 : res;
}

function julianDay(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

function sunPosition(jd: number): { decl: number; eqTime: number } {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * Math.sin(g * D2R) + 0.02 * Math.sin(2 * g * D2R));
  const e = 23.439 - 0.00000036 * D;
  const RA = Math.atan2(Math.cos(e * D2R) * Math.sin(L * D2R), Math.cos(L * D2R)) * R2D / 15;
  const decl = Math.asin(Math.sin(e * D2R) * Math.sin(L * D2R)) * R2D;
  const eqTime = q / 15 - fixHour(RA);
  return { decl, eqTime };
}

function computeHourAngle(lat: number, decl: number, angle: number): number {
  const cosHA =
    (-Math.sin(angle * D2R) - Math.sin(lat * D2R) * Math.sin(decl * D2R)) /
    (Math.cos(lat * D2R) * Math.cos(decl * D2R));
  if (cosHA < -1 || cosHA > 1) return 0;
  return (Math.acos(cosHA) * R2D) / 15;
}

function formatMinutesToHHMM(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Astronomical calculation aligned with Kemenag RI standard (Fajr 20°, Isha 18°, Ashar Syafi'i, Ihtiyat +2 min).
 */
export function calculatePrayerTimes(date: Date, config: PrayerConfig): DailyPrayerTimes {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();

  const jd = julianDay(year, month, day) - config.longitude / 360;
  const { decl, eqTime } = sunPosition(jd + 0.5);

  const transit = 12 + config.timezoneOffset - config.longitude / 15 - eqTime;

  const fajrAngle = config.method.includes('MWL') ? 18 : 20;
  const ishaAngle = config.method.includes('MWL') ? 17 : 18;

  const subuhHour = transit - computeHourAngle(config.latitude, decl, fajrAngle);
  const terbitHour = transit - computeHourAngle(config.latitude, decl, 0.833);
  const dhuhaHour = transit - computeHourAngle(config.latitude, decl, -4.5);
  const dzuhurHour = transit;

  // Syafi'i Asr shadow factor = 1
  const asrAlt = Math.atan(1 / (1 + Math.tan(Math.abs(config.latitude - decl) * D2R))) * R2D;
  const asharHour = transit + computeHourAngle(config.latitude, decl, -asrAlt);

  const maghribHour = transit + computeHourAngle(config.latitude, decl, 0.833);
  const isyaHour = transit + computeHourAngle(config.latitude, decl, ishaAngle);

  const ihtiyat = config.ihtiyatMinutes;
  const subuhMin = Math.round(subuhHour * 60) + ihtiyat;
  const imsakMin = subuhMin - 10;
  const terbitMin = Math.round(terbitHour * 60) - 1;
  const dhuhaMin = Math.round(dhuhaHour * 60) + ihtiyat;
  const dzuhurMin = Math.round(dzuhurHour * 60) + ihtiyat;
  const asharMin = Math.round(asharHour * 60) + ihtiyat;
  const maghribMin = Math.round(maghribHour * 60) + ihtiyat;
  const isyaMin = Math.round(isyaHour * 60) + ihtiyat;

  return {
    imsak: formatMinutesToHHMM(imsakMin),
    subuh: formatMinutesToHHMM(subuhMin),
    terbit: formatMinutesToHHMM(terbitMin),
    dhuha: formatMinutesToHHMM(dhuhaMin),
    dzuhur: formatMinutesToHHMM(dzuhurMin),
    ashar: formatMinutesToHHMM(asharMin),
    maghrib: formatMinutesToHHMM(maghribMin),
    isya: formatMinutesToHHMM(isyaMin),
    rawMinutes: {
      imsak: imsakMin,
      subuh: subuhMin,
      terbit: terbitMin,
      dhuha: dhuhaMin,
      dzuhur: dzuhurMin,
      ashar: asharMin,
      maghrib: maghribMin,
      isya: isyaMin,
    },
  };
}
