import React, { useEffect, useMemo, useState } from 'react';
import {
  Edit2,
  HandHeart,
  HeartHandshake,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  MosqueProfile,
  QurbanRecord,
  ZakatProgramType,
  ZakatRecipient,
  ZakatRecord,
} from '../types/mosque';
import { FIELD_LIMITS } from '../types/mosque';
import { confirmAction, notifyWarning } from '../utils/alerts';
import { formatDateIndo, formatRupiah } from '../utils/islamicDates';
import { escapeHtml, openPrintTab } from '../utils/printHelper';
import { makeSafeId } from '../services/mosqueDataService';

interface ZakatQurbanViewProps {
  profile: MosqueProfile;
  zakatRecords: ZakatRecord[];
  zakatRecipients: ZakatRecipient[];
  qurbanRecords: QurbanRecord[];
  onSaveZakat: (item: ZakatRecord, isEdit: boolean) => Promise<void>;
  onDeleteZakat: (id: string) => Promise<void>;
  onSaveRecipient: (item: ZakatRecipient, isEdit: boolean) => Promise<void>;
  onDeleteRecipient: (id: string) => Promise<void>;
  onSaveZakatPool: (pool: {
    programLabel: string;
    fitrahRiceKg?: number;
    fitrahAmount?: number;
    malAmount?: number;
    fidyahRiceKg?: number;
    fidyahAmount?: number;
  }) => Promise<void>;
  onSaveQurban: (item: QurbanRecord, isEdit: boolean) => Promise<void>;
  onDeleteQurban: (id: string) => Promise<void>;
}

const PROGRAM_META: Record<
  ZakatProgramType,
  {
    label: string;
    shortLabel: string;
    hasRice: boolean;
    hasSoulsLabel: string;
    description: string;
  }
> = {
  Fitrah: {
    label: 'Zakat Fitrah',
    shortLabel: 'Fitrah',
    hasRice: true,
    hasSoulsLabel: 'Jiwa',
    description:
      'Isi manual total beras & uang Zakat Fitrah yang terkumpul, lalu sistem langsung membagi & menghitung persentase pada setiap nama penerima.',
  },
  Mal: {
    label: 'Zakat Mal',
    shortLabel: 'Mal',
    hasRice: false,
    hasSoulsLabel: 'Muzakki',
    description:
      'Isi manual total uang Zakat Mal (harta) yang diperoleh, lalu sistem langsung membagi & menghitung persentase pada setiap nama penerima.',
  },
  Fidyah: {
    label: 'Fidyah',
    shortLabel: 'Fidyah',
    hasRice: true,
    hasSoulsLabel: 'Hari',
    description:
      'Isi manual total beras & uang Fidyah yang terkumpul, lalu sistem langsung membagi & menghitung persentase pada setiap nama penerima.',
  },
};

const ZAKAT_STATUS: ZakatRecord['status'][] = ['Diterima', 'Tersalurkan'];
const ASNAF_CATEGORIES: ZakatRecipient['category'][] = [
  'Fakir',
  'Miskin',
  'Amil',
  'Muallaf',
  'Riqab',
  'Gharim',
  'Fisabilillah',
  'Ibnu Sabil',
];
const RECIPIENT_STATUS: ZakatRecipient['status'][] = ['Terdaftar', 'Diterima'];
const ANIMAL_TYPES: QurbanRecord['animalType'][] = ['Sapi', 'Kerbau', 'Kambing', 'Domba'];
const QURBAN_STATUS: QurbanRecord['status'][] = ['Terdaftar', 'Disembelih', 'Terbagikan'];

function formatKg(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0 kg';
  const rounded = Math.round(value * 100) / 100;
  return `${rounded.toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg`;
}

function formatKwintal(valueKg: number): string {
  if (!Number.isFinite(valueKg) || valueKg === 0) return '0 kwintal';
  const kw = Math.round((valueKg / 100) * 1000) / 1000;
  return `${kw.toLocaleString('id-ID', { maximumFractionDigits: 3 })} kwintal`;
}

function formatPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0%';
  return `${value.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

function floorTo2(value: number): number {
  return Math.floor((value + 1e-9) * 100) / 100;
}

function normalizeProgram(raw?: string): ZakatProgramType {
  if (raw === 'Mal' || raw === 'Fidyah') return raw;
  return 'Fitrah';
}

export const ZakatQurbanView: React.FC<ZakatQurbanViewProps> = ({
  profile,
  zakatRecords,
  zakatRecipients,
  qurbanRecords,
  onSaveZakat,
  onDeleteZakat,
  onSaveRecipient,
  onDeleteRecipient,
  onSaveZakatPool,
  onSaveQurban,
  onDeleteQurban,
}) => {
  const [subTab, setSubTab] = useState<ZakatProgramType | 'qurban'>('Fitrah');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [recipientSearch, setRecipientSearch] = useState('');
  const [donorSearch, setDonorSearch] = useState('');

  // Manual pool drafts per program (so typing is instant & independent per tab)
  const [fitrahRiceDraft, setFitrahRiceDraft] = useState('0');
  const [fitrahRpDraft, setFitrahRpDraft] = useState('0');
  const [malRpDraft, setMalRpDraft] = useState('0');
  const [fidyahRiceDraft, setFidyahRiceDraft] = useState('0');
  const [fidyahRpDraft, setFidyahRpDraft] = useState('0');

  const [dirtyMap, setDirtyMap] = useState<Record<ZakatProgramType, boolean>>({
    Fitrah: false,
    Mal: false,
    Fidyah: false,
  });
  const [initMap, setInitMap] = useState<Record<ZakatProgramType, boolean>>({
    Fitrah: false,
    Mal: false,
    Fidyah: false,
  });
  const [savingPool, setSavingPool] = useState(false);

  // Donor / Muzakki Modal
  const [zakatModalOpen, setZakatModalOpen] = useState(false);
  const [editingZakat, setEditingZakat] = useState<ZakatRecord | null>(null);
  const [zakatForm, setZakatForm] = useState({
    recordType: 'Fitrah' as ZakatRecord['recordType'],
    year: '1448 H',
    date: new Date().toISOString().slice(0, 10),
    donorName: '',
    soulCount: '1',
    riceKg: '2.5',
    riceUnit: 'kg' as 'kg' | 'kwintal',
    amount: '0',
    status: 'Diterima' as ZakatRecord['status'],
    notes: '',
  });

  // Recipient (Mustahik) Modal
  const [recipientModalOpen, setRecipientModalOpen] = useState(false);
  const [editingRecipient, setEditingRecipient] = useState<ZakatRecipient | null>(null);
  const [recipientForm, setRecipientForm] = useState({
    programType: 'Fitrah' as ZakatProgramType,
    year: '1448 H',
    name: '',
    category: 'Fakir' as ZakatRecipient['category'],
    shareWeight: '1',
    status: 'Terdaftar' as ZakatRecipient['status'],
    notes: '',
  });

  // Qurban Modal
  const [qurbanModalOpen, setQurbanModalOpen] = useState(false);
  const [editingQurban, setEditingQurban] = useState<QurbanRecord | null>(null);
  const [qurbanForm, setQurbanForm] = useState({
    year: '1448 H',
    animalType: 'Sapi' as QurbanRecord['animalType'],
    groupLabel: '',
    shohibulNames: '',
    estimatedWeightKg: '0',
    portions: '0',
    status: 'Terdaftar' as QurbanRecord['status'],
    notes: '',
  });

  const [saving, setSaving] = useState(false);

  const activeProgram: ZakatProgramType =
    subTab === 'qurban' ? 'Fitrah' : subTab;

  // Available Hijri years
  const availableYears = useMemo(() => {
    const set = new Set<string>();
    zakatRecords.forEach((z) => {
      if (z.year?.trim()) set.add(z.year.trim());
    });
    zakatRecipients.forEach((r) => {
      if (r.year?.trim()) set.add(r.year.trim());
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [zakatRecords, zakatRecipients]);

  const defaultYearForNew = useMemo(() => {
    if (selectedYear !== 'ALL') return selectedYear;
    return availableYears[0] || '1448 H';
  }, [selectedYear, availableYears]);

  // Scoped records per program
  const recordsByProgram = useMemo(() => {
    const yearFiltered =
      selectedYear === 'ALL'
        ? zakatRecords
        : zakatRecords.filter((z) => z.year.trim() === selectedYear);

    const map: Record<ZakatProgramType, ZakatRecord[]> = {
      Fitrah: [],
      Mal: [],
      Fidyah: [],
    };
    for (const z of yearFiltered) {
      if (z.recordType === 'Fitrah') map.Fitrah.push(z);
      else if (z.recordType === 'Fidyah') map.Fidyah.push(z);
      else map.Mal.push(z); // Mal & legacy Infaq Zakat
    }
    map.Fitrah.sort((a, b) => a.orderIndex - b.orderIndex || a.date.localeCompare(b.date));
    map.Mal.sort((a, b) => a.orderIndex - b.orderIndex || a.date.localeCompare(b.date));
    map.Fidyah.sort((a, b) => a.orderIndex - b.orderIndex || a.date.localeCompare(b.date));
    return map;
  }, [zakatRecords, selectedYear]);

  // Scoped recipients per program
  const recipientsByProgram = useMemo(() => {
    const yearFiltered =
      selectedYear === 'ALL'
        ? zakatRecipients
        : zakatRecipients.filter((r) => r.year.trim() === selectedYear);

    const map: Record<ZakatProgramType, ZakatRecipient[]> = {
      Fitrah: [],
      Mal: [],
      Fidyah: [],
    };
    for (const r of yearFiltered) {
      const p = normalizeProgram(r.programType);
      map[p].push(r);
    }
    (Object.keys(map) as ZakatProgramType[]).forEach((k) => {
      map[k].sort((a, b) => a.orderIndex - b.orderIndex || a.name.localeCompare(b.name));
    });
    return map;
  }, [zakatRecipients, selectedYear]);

  // Auto-summed totals from muzakki records per program
  const recordSums = useMemo(() => {
    const sumFor = (list: ZakatRecord[]) =>
      list.reduce(
        (acc, z) => ({
          souls: acc.souls + (Number(z.soulCount) || 0),
          riceKg: Math.round((acc.riceKg + (Number(z.riceKg) || 0)) * 100) / 100,
          amount: acc.amount + (Number(z.amount) || 0),
        }),
        { souls: 0, riceKg: 0, amount: 0 },
      );

    return {
      Fitrah: sumFor(recordsByProgram.Fitrah),
      Mal: sumFor(recordsByProgram.Mal),
      Fidyah: sumFor(recordsByProgram.Fidyah),
    };
  }, [recordsByProgram]);

  const savedFlags = useMemo(
    () => ({
      Fitrah:
        typeof profile.zakatFitrahRiceManual === 'number' ||
        typeof profile.zakatFitrahAmountManual === 'number',
      Mal: typeof profile.zakatMalAmountManual === 'number',
      Fidyah:
        typeof profile.fidyahRiceManual === 'number' ||
        typeof profile.fidyahAmountManual === 'number',
    }),
    [profile],
  );

  // Initialize / sync drafts from saved profile or record sums
  useEffect(() => {
    if (!dirtyMap.Fitrah) {
      if (savedFlags.Fitrah) {
        setFitrahRiceDraft(String(Math.max(0, Number(profile.zakatFitrahRiceManual ?? 0))));
        setFitrahRpDraft(String(Math.max(0, Number(profile.zakatFitrahAmountManual ?? 0))));
        if (!initMap.Fitrah) setInitMap((m) => ({ ...m, Fitrah: true }));
      } else if (!initMap.Fitrah) {
        setFitrahRiceDraft(String(recordSums.Fitrah.riceKg));
        setFitrahRpDraft(String(recordSums.Fitrah.amount));
        setInitMap((m) => ({ ...m, Fitrah: true }));
      }
    }
    if (!dirtyMap.Mal) {
      if (savedFlags.Mal) {
        setMalRpDraft(String(Math.max(0, Number(profile.zakatMalAmountManual ?? 0))));
        if (!initMap.Mal) setInitMap((m) => ({ ...m, Mal: true }));
      } else if (!initMap.Mal) {
        setMalRpDraft(String(recordSums.Mal.amount));
        setInitMap((m) => ({ ...m, Mal: true }));
      }
    }
    if (!dirtyMap.Fidyah) {
      if (savedFlags.Fidyah) {
        setFidyahRiceDraft(String(Math.max(0, Number(profile.fidyahRiceManual ?? 0))));
        setFidyahRpDraft(String(Math.max(0, Number(profile.fidyahAmountManual ?? 0))));
        if (!initMap.Fidyah) setInitMap((m) => ({ ...m, Fidyah: true }));
      } else if (!initMap.Fidyah) {
        setFidyahRiceDraft(String(recordSums.Fidyah.riceKg));
        setFidyahRpDraft(String(recordSums.Fidyah.amount));
        setInitMap((m) => ({ ...m, Fidyah: true }));
      }
    }
  }, [
    dirtyMap,
    initMap,
    savedFlags,
    profile.zakatFitrahRiceManual,
    profile.zakatFitrahAmountManual,
    profile.zakatMalAmountManual,
    profile.fidyahRiceManual,
    profile.fidyahAmountManual,
    recordSums,
  ]);

  // Active pool for the current program
  const currentPool = useMemo(() => {
    if (activeProgram === 'Fitrah') {
      return {
        riceKg: Math.max(0, Math.round((Number(fitrahRiceDraft) || 0) * 100) / 100),
        amount: Math.max(0, Math.round(Number(fitrahRpDraft) || 0)),
      };
    }
    if (activeProgram === 'Mal') {
      return {
        riceKg: 0,
        amount: Math.max(0, Math.round(Number(malRpDraft) || 0)),
      };
    }
    return {
      riceKg: Math.max(0, Math.round((Number(fidyahRiceDraft) || 0) * 100) / 100),
      amount: Math.max(0, Math.round(Number(fidyahRpDraft) || 0)),
    };
  }, [activeProgram, fitrahRiceDraft, fitrahRpDraft, malRpDraft, fidyahRiceDraft, fidyahRpDraft]);

  const currentRecipients = recipientsByProgram[activeProgram];
  const currentRecords = recordsByProgram[activeProgram];
  const currentMeta = PROGRAM_META[activeProgram];

  // Live percentage & payout calculation per recipient row
  const distribution = useMemo(() => {
    const totalWeight = currentRecipients.reduce(
      (sum, r) => sum + Math.max(0.5, Number(r.shareWeight) || 1),
      0,
    );

    const perUnitRice =
      currentMeta.hasRice && totalWeight > 0 ? floorTo2(currentPool.riceKg / totalWeight) : 0;
    const perUnitAmount = totalWeight > 0 ? Math.floor(currentPool.amount / totalWeight) : 0;
    const perUnitPercent = totalWeight > 0 ? (1 / totalWeight) * 100 : 0;

    let distributedRice = 0;
    let distributedAmount = 0;

    const rows = currentRecipients.map((recipient) => {
      const weight = Math.max(0.5, Number(recipient.shareWeight) || 1);
      const percent = totalWeight > 0 ? (weight / totalWeight) * 100 : 0;
      const riceShare =
        currentMeta.hasRice && totalWeight > 0
          ? floorTo2((currentPool.riceKg * weight) / totalWeight)
          : 0;
      const amountShare =
        totalWeight > 0 ? Math.floor((currentPool.amount * weight) / totalWeight) : 0;

      distributedRice += riceShare;
      distributedAmount += amountShare;

      return {
        recipient,
        weight,
        percent,
        riceShare,
        amountShare,
      };
    });

    distributedRice = Math.round(distributedRice * 100) / 100;
    const remainderRice = currentMeta.hasRice
      ? Math.max(0, Math.round((currentPool.riceKg - distributedRice) * 100) / 100)
      : 0;
    const remainderAmount = Math.max(0, currentPool.amount - distributedAmount);

    return {
      totalRecipients: currentRecipients.length,
      totalWeight: Math.round(totalWeight * 100) / 100,
      perUnitRice,
      perUnitAmount,
      perUnitPercent,
      rows,
      distributedRice,
      distributedAmount,
      remainderRice,
      remainderAmount,
    };
  }, [currentRecipients, currentPool, currentMeta.hasRice]);

  const filteredDistributionRows = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    if (!q) return distribution.rows;
    return distribution.rows.filter(({ recipient }) =>
      `${recipient.name} ${recipient.category} ${recipient.year} ${recipient.status} ${recipient.notes ?? ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [distribution.rows, recipientSearch]);

  const filteredDonorRecords = useMemo(() => {
    const q = donorSearch.trim().toLowerCase();
    if (!q) return currentRecords;
    return currentRecords.filter((z) =>
      `${z.donorName} ${z.recordType} ${z.year} ${z.notes ?? ''}`.toLowerCase().includes(q),
    );
  }, [currentRecords, donorSearch]);

  const filteredQurban = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    return [...qurbanRecords]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .filter((r) => {
        if (!q) return true;
        return `${r.groupLabel} ${r.animalType} ${r.shohibulNames} ${r.year} ${r.notes ?? ''}`
          .toLowerCase()
          .includes(q);
      });
  }, [qurbanRecords, recipientSearch]);

  const qurbanTotals = useMemo(() => {
    return qurbanRecords.reduce(
      (acc, r) => ({
        sapi: acc.sapi + (r.animalType === 'Sapi' || r.animalType === 'Kerbau' ? 1 : 0),
        kambing: acc.kambing + (r.animalType === 'Kambing' || r.animalType === 'Domba' ? 1 : 0),
        portions: acc.portions + (Number(r.portions) || 0),
        weightKg: acc.weightKg + (Number(r.estimatedWeightKg) || 0),
      }),
      { sapi: 0, kambing: 0, portions: 0, weightKg: 0 },
    );
  }, [qurbanRecords]);

  // --- Manual Pool Actions ---
  const handlePullFromRecords = () => {
    const sum = recordSums[activeProgram];
    if (activeProgram === 'Fitrah') {
      setFitrahRiceDraft(String(sum.riceKg));
      setFitrahRpDraft(String(sum.amount));
    } else if (activeProgram === 'Mal') {
      setMalRpDraft(String(sum.amount));
    } else {
      setFidyahRiceDraft(String(sum.riceKg));
      setFidyahRpDraft(String(sum.amount));
    }
    setDirtyMap((m) => ({ ...m, [activeProgram]: true }));
  };

  const handleResetPoolToZero = () => {
    if (activeProgram === 'Fitrah') {
      setFitrahRiceDraft('0');
      setFitrahRpDraft('0');
    } else if (activeProgram === 'Mal') {
      setMalRpDraft('0');
    } else {
      setFidyahRiceDraft('0');
      setFidyahRpDraft('0');
    }
    setDirtyMap((m) => ({ ...m, [activeProgram]: true }));
  };

  const handleSaveCurrentPool = async () => {
    setSavingPool(true);
    try {
      if (activeProgram === 'Fitrah') {
        await onSaveZakatPool({
          programLabel: 'Zakat Fitrah',
          fitrahRiceKg: currentPool.riceKg,
          fitrahAmount: currentPool.amount,
        });
      } else if (activeProgram === 'Mal') {
        await onSaveZakatPool({
          programLabel: 'Zakat Mal',
          malAmount: currentPool.amount,
        });
      } else {
        await onSaveZakatPool({
          programLabel: 'Fidyah',
          fidyahRiceKg: currentPool.riceKg,
          fidyahAmount: currentPool.amount,
        });
      }
      setDirtyMap((m) => ({ ...m, [activeProgram]: false }));
    } finally {
      setSavingPool(false);
    }
  };

  // --- Modal Preview for Recipient ---
  const recipientModalPreview = useMemo(() => {
    const w = Math.max(0.5, Number(recipientForm.shareWeight) || 1);
    const prevWeight = editingRecipient ? Math.max(0.5, Number(editingRecipient.shareWeight) || 1) : 0;
    const totalW = distribution.totalWeight - prevWeight + w;
    const pct = totalW > 0 ? (w / totalW) * 100 : 100;
    const rice = currentMeta.hasRice && totalW > 0 ? floorTo2((currentPool.riceKg * w) / totalW) : 0;
    const rp = totalW > 0 ? Math.floor((currentPool.amount * w) / totalW) : 0;
    return { pct, rice, rp };
  }, [recipientForm.shareWeight, editingRecipient, distribution.totalWeight, currentMeta.hasRice, currentPool]);

  // --- Donor / Muzakki CRUD ---
  const openAddZakat = () => {
    setEditingZakat(null);
    setZakatForm({
      recordType: activeProgram,
      year: defaultYearForNew,
      date: new Date().toISOString().slice(0, 10),
      donorName: '',
      soulCount: '1',
      riceKg: activeProgram === 'Fitrah' ? '2.5' : '0',
      riceUnit: 'kg',
      amount: '0',
      status: 'Diterima',
      notes: '',
    });
    setZakatModalOpen(true);
  };

  const openEditZakat = (item: ZakatRecord) => {
    setEditingZakat(item);
    setZakatForm({
      recordType: item.recordType,
      year: item.year,
      date: item.date,
      donorName: item.donorName,
      soulCount: String(item.soulCount),
      riceKg: String(item.riceKg),
      riceUnit: 'kg',
      amount: String(item.amount),
      status: item.status,
      notes: item.notes ?? '',
    });
    setZakatModalOpen(true);
  };

  const submitZakat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zakatForm.donorName.trim()) {
      await notifyWarning('Nama Kosong', 'Masukkan nama muzakki / pemberi.');
      return;
    }
    setSaving(true);
    try {
      const rawRice = Math.max(0, Number(zakatForm.riceKg) || 0);
      const riceInKg =
        zakatForm.recordType === 'Mal'
          ? 0
          : Math.round((zakatForm.riceUnit === 'kwintal' ? rawRice * 100 : rawRice) * 100) / 100;
      const payload: ZakatRecord = {
        id: editingZakat ? editingZakat.id : makeSafeId('zakat'),
        recordType: zakatForm.recordType,
        year: (zakatForm.year.trim() || '1448 H').slice(0, 20),
        date: zakatForm.date,
        donorName: zakatForm.donorName.trim().slice(0, FIELD_LIMITS.ZAKAT_DONOR_MAX),
        soulCount: Math.max(0, Number(zakatForm.soulCount) || 0),
        riceKg: riceInKg,
        amount: Math.max(0, Number(zakatForm.amount) || 0),
        status: zakatForm.status,
        notes: zakatForm.notes.trim().slice(0, 300),
        orderIndex: editingZakat
          ? editingZakat.orderIndex
          : Math.max(0, ...zakatRecords.map((z) => z.orderIndex)) + 1,
      };
      await onSaveZakat(payload, Boolean(editingZakat));
      setZakatModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const removeZakat = async (item: ZakatRecord) => {
    const ok = await confirmAction({
      title: `Hapus Catatan ${item.recordType}?`,
      text: `Data atas nama "${item.donorName}" akan dihapus.`,
      confirmText: 'Ya, Hapus',
      isDanger: true,
    });
    if (ok) await onDeleteZakat(item.id);
  };

  // --- Recipient CRUD ---
  const openAddRecipient = () => {
    setEditingRecipient(null);
    setRecipientForm({
      programType: activeProgram,
      year: defaultYearForNew,
      name: '',
      category: 'Fakir',
      shareWeight: '1',
      status: 'Terdaftar',
      notes: '',
    });
    setRecipientModalOpen(true);
  };

  const openEditRecipient = (item: ZakatRecipient) => {
    setEditingRecipient(item);
    setRecipientForm({
      programType: normalizeProgram(item.programType),
      year: item.year,
      name: item.name,
      category: item.category,
      shareWeight: String(item.shareWeight || 1),
      status: item.status,
      notes: item.notes ?? '',
    });
    setRecipientModalOpen(true);
  };

  const submitRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientForm.name.trim()) {
      await notifyWarning('Nama Kosong', 'Masukkan nama warga penerima zakat.');
      return;
    }
    const parsedWeight = Number(recipientForm.shareWeight);
    if (!Number.isFinite(parsedWeight) || parsedWeight < 0.5) {
      await notifyWarning('Bagian Tidak Valid', 'Jumlah bagian minimal 0,5 (contoh: 1).');
      return;
    }
    setSaving(true);
    try {
      const payload: ZakatRecipient = {
        id: editingRecipient ? editingRecipient.id : makeSafeId('mustahik'),
        programType: recipientForm.programType,
        year: (recipientForm.year.trim() || '1448 H').slice(0, 20),
        name: recipientForm.name.trim().slice(0, FIELD_LIMITS.ZAKAT_RECIPIENT_NAME_MAX),
        category: recipientForm.category,
        shareWeight: Math.min(100, Math.round(parsedWeight * 100) / 100),
        status: recipientForm.status,
        notes: recipientForm.notes.trim().slice(0, 300),
        orderIndex: editingRecipient
          ? editingRecipient.orderIndex
          : Math.max(0, ...zakatRecipients.map((r) => r.orderIndex)) + 1,
      };
      await onSaveRecipient(payload, Boolean(editingRecipient));
      setRecipientModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const removeRecipient = async (item: ZakatRecipient) => {
    const ok = await confirmAction({
      title: 'Hapus Penerima?',
      text: `Nama "${item.name}" akan dihapus dari daftar ${PROGRAM_META[normalizeProgram(item.programType)].label} dan persentase pembagian dihitung ulang otomatis.`,
      confirmText: 'Ya, Hapus',
      isDanger: true,
    });
    if (ok) await onDeleteRecipient(item.id);
  };

  // --- Qurban CRUD ---
  const openAddQurban = () => {
    setEditingQurban(null);
    setQurbanForm({
      year: defaultYearForNew,
      animalType: 'Sapi',
      groupLabel: '',
      shohibulNames: '',
      estimatedWeightKg: '0',
      portions: '0',
      status: 'Terdaftar',
      notes: '',
    });
    setQurbanModalOpen(true);
  };

  const openEditQurban = (item: QurbanRecord) => {
    setEditingQurban(item);
    setQurbanForm({
      year: item.year,
      animalType: item.animalType,
      groupLabel: item.groupLabel,
      shohibulNames: item.shohibulNames,
      estimatedWeightKg: String(item.estimatedWeightKg),
      portions: String(item.portions),
      status: item.status,
      notes: item.notes ?? '',
    });
    setQurbanModalOpen(true);
  };

  const submitQurban = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qurbanForm.groupLabel.trim() || !qurbanForm.shohibulNames.trim()) {
      await notifyWarning('Data Belum Lengkap', 'Isi label hewan/kelompok dan nama shohibul qurban.');
      return;
    }
    setSaving(true);
    try {
      const payload: QurbanRecord = {
        id: editingQurban ? editingQurban.id : makeSafeId('qurban'),
        year: (qurbanForm.year.trim() || '1448 H').slice(0, 20),
        animalType: qurbanForm.animalType,
        groupLabel: qurbanForm.groupLabel.trim().slice(0, FIELD_LIMITS.QURBAN_GROUP_MAX),
        shohibulNames: qurbanForm.shohibulNames.trim().slice(0, FIELD_LIMITS.QURBAN_NAMES_MAX),
        estimatedWeightKg: Math.max(0, Number(qurbanForm.estimatedWeightKg) || 0),
        portions: Math.max(0, Number(qurbanForm.portions) || 0),
        status: qurbanForm.status,
        notes: qurbanForm.notes.trim().slice(0, 300),
        orderIndex: editingQurban
          ? editingQurban.orderIndex
          : Math.max(0, ...qurbanRecords.map((r) => r.orderIndex)) + 1,
      };
      await onSaveQurban(payload, Boolean(editingQurban));
      setQurbanModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const removeQurban = async (item: QurbanRecord) => {
    const ok = await confirmAction({
      title: 'Hapus Data Qurban?',
      text: `Data "${item.groupLabel}" (${item.animalType}) akan dihapus.`,
      confirmText: 'Ya, Hapus',
      isDanger: true,
    });
    if (ok) await onDeleteQurban(item.id);
  };

  // --- Print F4 Kop Surat ---
  const handlePrint = () => {
    const todayLabel = formatDateIndo(new Date().toISOString().slice(0, 10));
    const yearLabel = selectedYear === 'ALL' ? 'Semua Tahun' : selectedYear;

    if (subTab === 'qurban') {
      const rowsHtml = filteredQurban
        .map(
          (r, idx) => `
        <tr>
          <td class="center tabular">${idx + 1}</td>
          <td class="center">${escapeHtml(r.year)}</td>
          <td class="center"><strong>${escapeHtml(r.animalType)}</strong></td>
          <td>${escapeHtml(r.groupLabel)}</td>
          <td>${escapeHtml(r.shohibulNames)}</td>
          <td class="center tabular">${r.estimatedWeightKg} kg</td>
          <td class="center tabular">${r.portions} bungkus</td>
          <td class="center">${escapeHtml(r.status)}</td>
        </tr>`,
        )
        .join('');

      void openPrintTab({
        documentTitle: 'Daftar Hewan & Shohibul Qurban',
        subtitle: `Dicetak pada ${todayLabel}`,
        profile,
        landscape: true,
        bodyHtml: `
          <table>
            <thead>
              <tr>
                <th class="center" style="width:38px">No</th>
                <th class="center" style="width:80px">Tahun</th>
                <th class="center" style="width:90px">Hewan</th>
                <th style="width:130px">Kelompok</th>
                <th>Nama Shohibul Qurban</th>
                <th class="center" style="width:85px">Bobot Est.</th>
                <th class="center" style="width:95px">Est. Porsi</th>
                <th class="center" style="width:100px">Status</th>
              </tr>
            </thead>
            <tbody>${rowsHtml || '<tr><td colspan="8" class="center">Belum ada data qurban.</td></tr>'}</tbody>
            <tfoot>
              <tr>
                <td colspan="5" class="right"><strong>TOTAL</strong></td>
                <td class="center tabular"><strong>${filteredQurban.reduce((s, r) => s + r.estimatedWeightKg, 0)} kg</strong></td>
                <td class="center tabular"><strong>${filteredQurban.reduce((s, r) => s + r.portions, 0)} bungkus</strong></td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        `,
      });
      return;
    }

    const hasRice = currentMeta.hasRice;
    const rowsHtml = filteredDistributionRows
      .map(
        ({ recipient, weight, percent, riceShare, amountShare }, idx) => `
      <tr>
        <td class="center tabular">${idx + 1}</td>
        <td><strong>${escapeHtml(recipient.name)}</strong>${recipient.notes ? `<div style="font-size:10px;color:#57534e">${escapeHtml(recipient.notes)}</div>` : ''}</td>
        <td class="center">${escapeHtml(recipient.category)}</td>
        <td class="center tabular">${weight}</td>
        <td class="center tabular"><strong>${formatPercent(percent)}</strong></td>
        ${hasRice ? `<td class="right tabular">${formatKg(riceShare)}</td>` : ''}
        <td class="right tabular"><strong>${formatRupiah(amountShare)}</strong></td>
        <td class="center">${escapeHtml(recipient.status)}</td>
        <td style="width:95px;height:28px;"></td>
      </tr>`,
      )
      .join('');

    const hasRemainder =
      (hasRice && distribution.remainderRice > 0) || distribution.remainderAmount > 0;
    const colSpanTotal = hasRice ? 9 : 8;

    void openPrintTab({
      documentTitle: `Daftar Pembagian ${currentMeta.label}`,
      subtitle: `Periode: ${yearLabel} · Penerima: ${distribution.totalRecipients} orang (${distribution.totalWeight} bagian) · Dicetak pada ${todayLabel}`,
      profile,
      landscape: true,
      bodyHtml: `
        <div class="summary-grid"${hasRice ? '' : ' style="grid-template-columns:repeat(2,1fr);"'}>
          ${
            hasRice
              ? `<div class="summary-box">
                  <div class="summary-label">Total Beras ${escapeHtml(currentMeta.label)}</div>
                  <div class="summary-val">${formatKg(currentPool.riceKg)} (${formatKwintal(currentPool.riceKg)})</div>
                </div>`
              : ''
          }
          <div class="summary-box">
            <div class="summary-label">Total Uang ${escapeHtml(currentMeta.label)}</div>
            <div class="summary-val text-green">${formatRupiah(currentPool.amount)}</div>
          </div>
          <div class="summary-box">
            <div class="summary-label">Perolehan per 1 Bagian (${formatPercent(distribution.perUnitPercent)})</div>
            <div class="summary-val">${hasRice ? `${formatKg(distribution.perUnitRice)} · ` : ''}${formatRupiah(distribution.perUnitAmount)}</div>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th class="center" style="width:34px">No</th>
              <th>Nama Penerima</th>
              <th class="center" style="width:86px">Asnaf</th>
              <th class="center" style="width:56px">Bagian</th>
              <th class="center" style="width:74px">Persentase</th>
              ${hasRice ? '<th class="right" style="width:92px">Beras</th>' : ''}
              <th class="right" style="width:120px">Uang Diterima</th>
              <th class="center" style="width:82px">Status</th>
              <th class="center" style="width:95px">Tanda Tangan</th>
            </tr>
          </thead>
          <tbody>${rowsHtml || `<tr><td colspan="${colSpanTotal}" class="center">Belum ada penerima ${escapeHtml(currentMeta.label)} terdaftar.</td></tr>`}</tbody>
          <tfoot>
            <tr>
              <td colspan="3" class="right"><strong>TOTAL DIBAGIKAN</strong></td>
              <td class="center tabular"><strong>${distribution.totalWeight}</strong></td>
              <td class="center tabular"><strong>${distribution.totalRecipients > 0 ? '100%' : '0%'}</strong></td>
              ${hasRice ? `<td class="right tabular"><strong>${formatKg(distribution.distributedRice)}</strong></td>` : ''}
              <td class="right tabular"><strong>${formatRupiah(distribution.distributedAmount)}</strong></td>
              <td colspan="2"></td>
            </tr>
            ${
              hasRemainder
                ? `<tr>
                    <td colspan="5" class="right"><strong>Sisa Pembulatan</strong></td>
                    ${hasRice ? `<td class="right tabular">${formatKg(distribution.remainderRice)}</td>` : ''}
                    <td class="right tabular">${formatRupiah(distribution.remainderAmount)}</td>
                    <td colspan="2" style="font-size:10px;color:#57534e">Penyesuaian / kas amil</td>
                  </tr>`
                : ''
            }
          </tfoot>
        </table>
      `,
    });
  };

  const isDirty = dirtyMap[activeProgram];
  const isSaved = savedFlags[activeProgram];
  const hasRemainder =
    (currentMeta.hasRice && distribution.remainderRice > 0) || distribution.remainderAmount > 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-stone-900">Zakat &amp; Qurban</h2>
          <p className="text-sm text-stone-600">
            Zakat Fitrah, Zakat Mal, dan Fidyah dipisahkan agar panitia mudah mengisi total, melihat persentase, dan membagi per penerima.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {subTab !== 'qurban' && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label="Filter Tahun Hijriyah"
              className="px-3 py-2 text-sm font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
            >
              <option value="ALL">Semua Tahun</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  Tahun {y}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-stone-800 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak F4</span>
          </button>
          <button
            type="button"
            onClick={() => (subTab === 'qurban' ? openAddQurban() : openAddRecipient())}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {subTab === 'qurban'
                ? 'Tambah Qurban'
                : `Tambah Penerima ${currentMeta.shortLabel}`}
            </span>
          </button>
        </div>
      </div>

      {/* 4 Separated Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 pb-3">
        <button
          type="button"
          onClick={() => {
            setSubTab('Fitrah');
            setRecipientSearch('');
            setDonorSearch('');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
            subTab === 'Fitrah'
              ? 'bg-[#0F5132] text-white'
              : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
          }`}
        >
          <HandHeart className="w-4 h-4" />
          <span>Zakat Fitrah ({recipientsByProgram.Fitrah.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab('Mal');
            setRecipientSearch('');
            setDonorSearch('');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
            subTab === 'Mal'
              ? 'bg-[#0F5132] text-white'
              : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Zakat Mal ({recipientsByProgram.Mal.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab('Fidyah');
            setRecipientSearch('');
            setDonorSearch('');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
            subTab === 'Fidyah'
              ? 'bg-[#0F5132] text-white'
              : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
          }`}
        >
          <HeartHandshake className="w-4 h-4" />
          <span>Fidyah ({recipientsByProgram.Fidyah.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab('qurban');
            setRecipientSearch('');
            setDonorSearch('');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
            subTab === 'qurban'
              ? 'bg-[#0F5132] text-white'
              : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
          }`}
        >
          <span>Hewan &amp; Qurban ({qurbanRecords.length})</span>
        </button>
      </div>

      {/* ===== SEPARATED ZAKAT PROGRAM VIEW (Fitrah / Mal / Fidyah) ===== */}
      {subTab !== 'qurban' ? (
        <div className="space-y-5">
          {/* Manual Total Input Card */}
          <div className="bg-white border-2 border-[#0F5132]/25 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-stone-900">
                    Total {currentMeta.label} yang Akan Dibagikan
                  </h3>
                  <span
                    className={`inline-block px-2.5 py-0.5 text-xs font-bold rounded-md border ${
                      isDirty
                        ? 'bg-amber-50 text-amber-900 border-amber-300'
                        : isSaved
                          ? 'bg-emerald-50 text-[#0F5132] border-emerald-200'
                          : 'bg-stone-100 text-stone-700 border-stone-300'
                    }`}
                  >
                    {isDirty
                      ? 'Perubahan belum disimpan'
                      : isSaved
                        ? 'Tersimpan (Manual)'
                        : 'Nilai Awal dari Catatan'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-stone-600 mt-1">
                  {currentMeta.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handlePullFromRecords}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-stone-100 hover:bg-stone-200 border border-stone-300 rounded-lg cursor-pointer"
                  title={`Isi otomatis dari total catatan muzakki ${currentMeta.label}`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Ambil dari Catatan</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetPoolToZero}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-700 bg-white hover:bg-stone-100 border border-stone-300 rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset 0</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveCurrentPool()}
                  disabled={savingPool}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingPool ? 'Menyimpan...' : 'Simpan Total'}</span>
                </button>
              </div>
            </div>

            <div className={`grid grid-cols-1 ${currentMeta.hasRice ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'} gap-4`}>
              {currentMeta.hasRice && (
                <div>
                  <label
                    htmlFor="pool-rice-input"
                    className="block text-xs font-bold text-stone-700 mb-1"
                  >
                    Total Beras {currentMeta.label} (kg)
                  </label>
                  <input
                    id="pool-rice-input"
                    type="number"
                    min={0}
                    step="0.1"
                    value={activeProgram === 'Fitrah' ? fitrahRiceDraft : fidyahRiceDraft}
                    onChange={(e) => {
                      if (activeProgram === 'Fitrah') setFitrahRiceDraft(e.target.value);
                      else setFidyahRiceDraft(e.target.value);
                      setDirtyMap((m) => ({ ...m, [activeProgram]: true }));
                    }}
                    className="w-full px-3 py-2.5 text-base font-bold text-stone-900 bg-white border border-stone-300 rounded-xl tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                  <div className="text-xs font-semibold text-[#0F5132] mt-1 tabular-nums">
                    {formatKg(currentPool.riceKg)} · {formatKwintal(currentPool.riceKg)}
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="pool-money-input"
                  className="block text-xs font-bold text-stone-700 mb-1"
                >
                  Total Uang {currentMeta.label} (Rp)
                </label>
                <input
                  id="pool-money-input"
                  type="number"
                  min={0}
                  step="1000"
                  value={
                    activeProgram === 'Fitrah'
                      ? fitrahRpDraft
                      : activeProgram === 'Mal'
                        ? malRpDraft
                        : fidyahRpDraft
                  }
                  onChange={(e) => {
                    if (activeProgram === 'Fitrah') setFitrahRpDraft(e.target.value);
                    else if (activeProgram === 'Mal') setMalRpDraft(e.target.value);
                    else setFidyahRpDraft(e.target.value);
                    setDirtyMap((m) => ({ ...m, [activeProgram]: true }));
                  }}
                  className="w-full px-3 py-2.5 text-base font-bold text-stone-900 bg-white border border-stone-300 rounded-xl tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
                <div className="text-xs font-semibold text-[#0F5132] mt-1 tabular-nums">
                  {formatRupiah(currentPool.amount)}
                </div>
              </div>

              <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 flex flex-col justify-center">
                <div className="text-xs font-semibold text-stone-600">
                  Penerima Terdaftar ({currentMeta.shortLabel})
                </div>
                <div className="text-xl font-bold text-stone-900 mt-1 tabular-nums">
                  {distribution.totalRecipients} Orang
                </div>
                <div className="text-xs font-semibold text-stone-600 mt-0.5 tabular-nums">
                  Total pembagi: {distribution.totalWeight} bagian · {distribution.totalRecipients > 0 ? '100%' : '0%'}
                </div>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-col justify-center">
                <div className="text-xs font-bold text-[#0F5132]">
                  Per 1 Bagian ({formatPercent(distribution.perUnitPercent)})
                </div>
                <div className="text-xl font-bold text-[#0F5132] mt-1 tabular-nums">
                  {formatRupiah(distribution.perUnitAmount)}
                </div>
                {currentMeta.hasRice && (
                  <div className="text-xs font-semibold text-emerald-900 mt-0.5 tabular-nums">
                    + Beras: {formatKg(distribution.perUnitRice)}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recipients & Live Distribution Table */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0F5132]" />
                <h3 className="text-base font-bold text-stone-900">
                  Daftar Penerima &amp; Pembagian {currentMeta.label}
                </h3>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recipientSearch}
                  onChange={(e) => setRecipientSearch(e.target.value)}
                  placeholder="Cari nama penerima atau asnaf..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                />
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-xs font-bold text-stone-700">
                      <th className="py-3 px-3 text-center w-12">No</th>
                      <th className="py-3 px-4 text-left">Nama Penerima</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">Asnaf</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">Bagian</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">Persentase (%)</th>
                      {currentMeta.hasRice && (
                        <th className="py-3 px-3 text-right whitespace-nowrap">Beras Diterima</th>
                      )}
                      <th className="py-3 px-3 text-right whitespace-nowrap">Uang Diterima</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">Status</th>
                      <th className="py-3 px-3 text-center w-24">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {filteredDistributionRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={currentMeta.hasRice ? 9 : 8}
                          className="py-10 text-center text-stone-500"
                        >
                          Belum ada penerima terdaftar untuk <strong>{currentMeta.label}</strong>. Klik{' '}
                          <strong>Tambah Penerima {currentMeta.shortLabel}</strong> di kanan atas untuk mulai membagi.
                        </td>
                      </tr>
                    ) : (
                      filteredDistributionRows.map(
                        ({ recipient, weight, percent, riceShare, amountShare }, idx) => (
                          <tr key={recipient.id} className="hover:bg-stone-50/80">
                            <td className="py-3 px-3 text-center text-stone-600 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-stone-900">{recipient.name}</div>
                              <div className="text-xs text-stone-500 mt-0.5">
                                {recipient.year}
                                {recipient.notes ? ` · ${recipient.notes}` : ''}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center font-semibold text-[#0F5132] whitespace-nowrap">
                              {recipient.category}
                            </td>
                            <td className="py-3 px-3 text-center font-semibold tabular-nums">
                              {weight}
                            </td>
                            <td className="py-3 px-3 text-center min-w-[110px]">
                              <div className="font-bold text-[#0F5132] tabular-nums">
                                {formatPercent(percent)}
                              </div>
                              <div className="w-full h-1.5 bg-emerald-100 rounded-full overflow-hidden mt-1">
                                <div
                                  className="h-full bg-[#0F5132] rounded-full"
                                  style={{ width: `${Math.min(100, Math.max(2, percent))}%` }}
                                />
                              </div>
                            </td>
                            {currentMeta.hasRice && (
                              <td className="py-3 px-3 text-right font-semibold text-stone-900 tabular-nums whitespace-nowrap">
                                {formatKg(riceShare)}
                              </td>
                            )}
                            <td className="py-3 px-3 text-right font-bold text-[#0F5132] tabular-nums whitespace-nowrap">
                              {formatRupiah(amountShare)}
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-1 text-xs font-bold rounded-md border ${
                                  recipient.status === 'Diterima'
                                    ? 'bg-emerald-50 text-[#0F5132] border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-300'
                                }`}
                              >
                                {recipient.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-center">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditRecipient(recipient)}
                                  className="p-1.5 text-stone-600 hover:text-[#0F5132] hover:bg-emerald-50 rounded-md cursor-pointer"
                                  title="Edit penerima"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void removeRecipient(recipient)}
                                  className="p-1.5 text-stone-600 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                  title="Hapus penerima"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ),
                      )
                    )}
                  </tbody>
                  {distribution.rows.length > 0 && (
                    <tfoot>
                      <tr className="bg-stone-50 border-t-2 border-stone-200 font-bold text-stone-900">
                        <td colSpan={3} className="py-3 px-4 text-right">
                          TOTAL DIBAGIKAN ({distribution.totalRecipients} orang)
                        </td>
                        <td className="py-3 px-3 text-center tabular-nums">
                          {distribution.totalWeight}
                        </td>
                        <td className="py-3 px-3 text-center text-[#0F5132] tabular-nums">
                          100%
                        </td>
                        {currentMeta.hasRice && (
                          <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                            {formatKg(distribution.distributedRice)}
                          </td>
                        )}
                        <td className="py-3 px-3 text-right text-[#0F5132] tabular-nums whitespace-nowrap">
                          {formatRupiah(distribution.distributedAmount)}
                        </td>
                        <td colSpan={2} />
                      </tr>
                      {hasRemainder && (
                        <tr className="bg-amber-50/70 border-t border-amber-200 text-xs font-semibold text-amber-900">
                          <td colSpan={5} className="py-2.5 px-4 text-right">
                            Sisa Pembulatan (tidak habis terbagi)
                          </td>
                          {currentMeta.hasRice && (
                            <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                              {formatKg(distribution.remainderRice)}
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                            {formatRupiah(distribution.remainderAmount)}
                          </td>
                          <td colSpan={2} className="py-2.5 px-3 text-stone-600">
                            Kas amil / penyesuaian
                          </td>
                        </tr>
                      )}
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>

          {/* Separate Pemasukan (Muzakki) Table for this program */}
          <div className="pt-2 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Tabel Pemasukan {currentMeta.label} — Dari Siapa Saja ({currentRecords.length})
                </h3>
                <p className="text-xs text-stone-600">
                  Total pemasukan tercatat:{' '}
                  {currentMeta.hasRice
                    ? `${formatKg(recordSums[activeProgram].riceKg)} (${formatKwintal(recordSums[activeProgram].riceKg)}) · `
                    : ''}
                  <strong>{formatRupiah(recordSums[activeProgram].amount)}</strong>
                  {currentMeta.hasRice
                    ? ` (${recordSums[activeProgram].souls} ${currentMeta.hasSoulsLabel.toLowerCase()})`
                    : ''}
                  .
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={donorSearch}
                    onChange={(e) => setDonorSearch(e.target.value)}
                    placeholder="Cari nama pemberi / uraian..."
                    className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
                  />
                </div>
                <button
                  type="button"
                  onClick={openAddZakat}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Pemasukan {currentMeta.shortLabel}</span>
                </button>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                {activeProgram === 'Mal' ? (
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-200 text-xs font-bold text-stone-700">
                        <th className="py-3 px-3 text-center w-12">No</th>
                        <th className="py-3 px-4 text-left">Dari Siapa</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Jumlah Zakat Mal (Rp)</th>
                        <th className="py-3 px-4 text-center whitespace-nowrap">Tanggal</th>
                        <th className="py-3 px-3 text-center whitespace-nowrap">Status</th>
                        <th className="py-3 px-3 text-center w-24">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {filteredDonorRecords.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-stone-500 text-xs">
                            Belum ada pemasukan Zakat Mal tercatat. Klik <strong>Tambah Pemasukan Mal</strong> untuk mencatat dari siapa saja.
                          </td>
                        </tr>
                      ) : (
                        filteredDonorRecords.map((z, idx) => (
                          <tr key={z.id} className="hover:bg-stone-50/80">
                            <td className="py-2.5 px-3 text-center text-stone-600 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="font-bold text-stone-900">{z.donorName}</div>
                              <div className="text-xs text-stone-500">
                                {z.year}
                                {z.recordType === 'Infaq Zakat' ? ' · Infaq Zakat' : ''}
                                {z.notes ? ` · ${z.notes}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 text-right font-bold text-[#0F5132] tabular-nums whitespace-nowrap">
                              {formatRupiah(z.amount)}
                            </td>
                            <td className="py-2.5 px-4 text-center text-stone-700 whitespace-nowrap tabular-nums">
                              {formatDateIndo(z.date)}
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 text-xs font-bold rounded-md border ${
                                  z.status === 'Tersalurkan'
                                    ? 'bg-emerald-50 text-[#0F5132] border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-300'
                                }`}
                              >
                                {z.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditZakat(z)}
                                  className="p-1.5 text-stone-600 hover:text-[#0F5132] hover:bg-emerald-50 rounded-md cursor-pointer"
                                  title="Edit pemasukan"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void removeZakat(z)}
                                  className="p-1.5 text-stone-600 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                  title="Hapus pemasukan"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {filteredDonorRecords.length > 0 && (
                      <tfoot>
                        <tr className="bg-stone-50 border-t-2 border-stone-200 font-bold text-stone-900">
                          <td colSpan={2} className="py-3 px-4 text-right">
                            TOTAL PEMASUKAN ZAKAT MAL
                          </td>
                          <td className="py-3 px-4 text-right text-[#0F5132] tabular-nums whitespace-nowrap">
                            {formatRupiah(filteredDonorRecords.reduce((s, z) => s + (Number(z.amount) || 0), 0))}
                          </td>
                          <td colSpan={3} />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                ) : (
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-200 text-xs font-bold text-stone-700">
                        <th className="py-3 px-3 text-center w-12">No</th>
                        <th className="py-3 px-4 text-left whitespace-nowrap">Tanggal</th>
                        <th className="py-3 px-4 text-left">Dari Siapa / Uraian</th>
                        <th className="py-3 px-3 text-center whitespace-nowrap">{currentMeta.hasSoulsLabel}</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Jumlah Beras (kg / kwintal)</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Uang (Rp)</th>
                        <th className="py-3 px-3 text-center whitespace-nowrap">Status</th>
                        <th className="py-3 px-3 text-center w-24">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {filteredDonorRecords.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-stone-500 text-xs">
                            Belum ada pemasukan {currentMeta.label} tercatat. Klik <strong>Tambah Pemasukan {currentMeta.shortLabel}</strong> untuk mencatat dari siapa saja dan jumlah beras (kg/kwintal).
                          </td>
                        </tr>
                      ) : (
                        filteredDonorRecords.map((z, idx) => (
                          <tr key={z.id} className="hover:bg-stone-50/80">
                            <td className="py-2.5 px-3 text-center text-stone-600 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-4 text-stone-700 whitespace-nowrap tabular-nums">
                              {formatDateIndo(z.date)}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="font-bold text-stone-900">{z.donorName}</div>
                              <div className="text-xs text-stone-500">
                                {z.notes ? z.notes : `Pemasukan ${currentMeta.label}`} · {z.year}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center tabular-nums">{z.soulCount}</td>
                            <td className="py-2.5 px-4 text-right tabular-nums whitespace-nowrap">
                              {z.riceKg > 0 ? (
                                <div>
                                  <div className="font-bold text-stone-900">{formatKg(z.riceKg)}</div>
                                  <div className="text-[11px] font-medium text-stone-500">
                                    {formatKwintal(z.riceKg)}
                                  </div>
                                </div>
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-[#0F5132] tabular-nums whitespace-nowrap">
                              {z.amount > 0 ? formatRupiah(z.amount) : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 text-xs font-bold rounded-md border ${
                                  z.status === 'Tersalurkan'
                                    ? 'bg-emerald-50 text-[#0F5132] border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-300'
                                }`}
                              >
                                {z.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditZakat(z)}
                                  className="p-1.5 text-stone-600 hover:text-[#0F5132] hover:bg-emerald-50 rounded-md cursor-pointer"
                                  title="Edit pemasukan"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void removeZakat(z)}
                                  className="p-1.5 text-stone-600 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                  title="Hapus pemasukan"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {filteredDonorRecords.length > 0 && (() => {
                      const totalSoulsRow = filteredDonorRecords.reduce((s, z) => s + (Number(z.soulCount) || 0), 0);
                      const totalRiceRow = Math.round(filteredDonorRecords.reduce((s, z) => s + (Number(z.riceKg) || 0), 0) * 100) / 100;
                      const totalRpRow = filteredDonorRecords.reduce((s, z) => s + (Number(z.amount) || 0), 0);
                      return (
                        <tfoot>
                          <tr className="bg-stone-50 border-t-2 border-stone-200 font-bold text-stone-900">
                            <td colSpan={3} className="py-3 px-4 text-right">
                              TOTAL PEMASUKAN {currentMeta.label.toUpperCase()}
                            </td>
                            <td className="py-3 px-3 text-center tabular-nums">{totalSoulsRow}</td>
                            <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                              <div>{formatKg(totalRiceRow)}</div>
                              <div className="text-[11px] font-semibold text-stone-600">
                                {formatKwintal(totalRiceRow)}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right text-[#0F5132] tabular-nums whitespace-nowrap">
                              {formatRupiah(totalRpRow)}
                            </td>
                            <td colSpan={2} />
                          </tr>
                        </tfoot>
                      );
                    })()}
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ===== QURBAN TAB ===== */
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-600">Sapi / Kerbau</div>
              <div className="text-2xl font-bold text-[#0F5132] mt-1 tabular-nums">{qurbanTotals.sapi} Ekor</div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-600">Kambing / Domba</div>
              <div className="text-2xl font-bold text-[#0F5132] mt-1 tabular-nums">{qurbanTotals.kambing} Ekor</div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-600">Estimasi Bobot Total</div>
              <div className="text-2xl font-bold text-stone-900 mt-1 tabular-nums">{qurbanTotals.weightKg} kg</div>
            </div>
            <div className="bg-white border border-stone-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-600">Estimasi Bungkus Daging</div>
              <div className="text-2xl font-bold text-stone-900 mt-1 tabular-nums">{qurbanTotals.portions} Bungkus</div>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={recipientSearch}
              onChange={(e) => setRecipientSearch(e.target.value)}
              placeholder="Cari kelompok hewan atau nama shohibul qurban..."
              className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F5132]"
            />
          </div>

          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-stone-50 border-b border-stone-200 text-xs font-bold text-stone-700">
                    <th className="py-3 px-4 text-center w-12">No</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Tahun</th>
                    <th className="py-3 px-4 text-center">Hewan</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Kelompok</th>
                    <th className="py-3 px-4 text-left">Shohibul Qurban</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Bobot Est.</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Est. Porsi</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-center w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {filteredQurban.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-stone-500">
                        Belum ada data hewan qurban.
                      </td>
                    </tr>
                  ) : (
                    filteredQurban.map((r, idx) => (
                      <tr key={r.id} className="hover:bg-stone-50/80">
                        <td className="py-3 px-4 text-center text-stone-600 tabular-nums">{idx + 1}</td>
                        <td className="py-3 px-4 text-center text-stone-700 whitespace-nowrap">{r.year}</td>
                        <td className="py-3 px-4 text-center font-bold text-[#0F5132]">{r.animalType}</td>
                        <td className="py-3 px-4 font-semibold text-stone-900 whitespace-nowrap">{r.groupLabel}</td>
                        <td className="py-3 px-4">
                          <div className="text-stone-900">{r.shohibulNames}</div>
                          {r.notes && <div className="text-xs text-stone-500 mt-0.5">{r.notes}</div>}
                        </td>
                        <td className="py-3 px-4 text-center tabular-nums whitespace-nowrap">{r.estimatedWeightKg} kg</td>
                        <td className="py-3 px-4 text-center tabular-nums whitespace-nowrap font-semibold">
                          {r.portions} bungkus
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-1 text-xs font-bold rounded-md border ${
                              r.status === 'Terbagikan'
                                ? 'bg-emerald-50 text-[#0F5132] border-emerald-200'
                                : r.status === 'Disembelih'
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-stone-100 text-stone-700 border-stone-300'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditQurban(r)}
                              className="p-1.5 text-stone-600 hover:text-[#0F5132] hover:bg-emerald-50 rounded-md cursor-pointer"
                              title="Edit qurban"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeQurban(r)}
                              className="p-1.5 text-stone-600 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                              title="Hapus qurban"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Donor / Muzakki Modal */}
      {zakatModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg border border-stone-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#0F5132] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingZakat ? 'Edit Catatan Muzakki' : `Catat Penerimaan ${currentMeta.label}`}
              </h3>
              <button
                type="button"
                onClick={() => setZakatModalOpen(false)}
                className="p-1 hover:bg-white/15 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={(e) => void submitZakat(e)} className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Jenis</label>
                  <select
                    value={zakatForm.recordType}
                    onChange={(e) =>
                      setZakatForm({ ...zakatForm, recordType: e.target.value as ZakatRecord['recordType'] })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="Fitrah">Fitrah</option>
                    <option value="Mal">Mal</option>
                    <option value="Fidyah">Fidyah</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Tahun Hijriyah</label>
                  <input
                    type="text"
                    value={zakatForm.year}
                    onChange={(e) => setZakatForm({ ...zakatForm, year: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block font-semibold text-stone-700 mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={zakatForm.date}
                    onChange={(e) => setZakatForm({ ...zakatForm, date: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  {zakatForm.recordType === 'Mal' ? 'Dari Siapa (Nama Muzakki) *' : 'Dari Siapa / Nama Pemberi *'}
                </label>
                <input
                  type="text"
                  required
                  value={zakatForm.donorName}
                  onChange={(e) => setZakatForm({ ...zakatForm, donorName: e.target.value })}
                  placeholder="Contoh: Keluarga Bpk. Ahmad"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className={`grid ${zakatForm.recordType === 'Mal' ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-3'} gap-3`}>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    {zakatForm.recordType === 'Fidyah' ? 'Jml Hari' : zakatForm.recordType === 'Mal' ? 'Jml Muzakki' : 'Jml Jiwa'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={zakatForm.soulCount}
                    onChange={(e) => setZakatForm({ ...zakatForm, soulCount: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                {zakatForm.recordType !== 'Mal' && (
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Jumlah Beras
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min={0}
                        step={zakatForm.riceUnit === 'kwintal' ? '0.01' : '0.1'}
                        value={zakatForm.riceKg}
                        onChange={(e) => setZakatForm({ ...zakatForm, riceKg: e.target.value })}
                        className="w-full min-w-0 px-2.5 py-2 border border-stone-300 rounded-lg"
                      />
                      <select
                        value={zakatForm.riceUnit}
                        onChange={(e) =>
                          setZakatForm({ ...zakatForm, riceUnit: e.target.value as 'kg' | 'kwintal' })
                        }
                        aria-label="Satuan berat beras"
                        className="px-2 py-2 border border-stone-300 rounded-lg bg-white text-xs font-semibold shrink-0"
                      >
                        <option value="kg">kg</option>
                        <option value="kwintal">kwintal</option>
                      </select>
                    </div>
                  </div>
                )}
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    {zakatForm.recordType === 'Mal' ? 'Jumlah Zakat Mal (Rp)' : 'Uang (Rp)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={zakatForm.amount}
                    onChange={(e) => setZakatForm({ ...zakatForm, amount: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Status</label>
                  <select
                    value={zakatForm.status}
                    onChange={(e) =>
                      setZakatForm({ ...zakatForm, status: e.target.value as ZakatRecord['status'] })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {ZAKAT_STATUS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    {zakatForm.recordType === 'Mal' ? 'Catatan (Opsional)' : 'Uraian / Keterangan'}
                  </label>
                  <input
                    type="text"
                    value={zakatForm.notes}
                    onChange={(e) => setZakatForm({ ...zakatForm, notes: e.target.value })}
                    placeholder={zakatForm.recordType === 'Fitrah' ? 'Contoh: Beras 5 jiwa' : 'Opsional'}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setZakatModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Catatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Recipient (Mustahik) Modal */}
      {recipientModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg border border-stone-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#0F5132] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingRecipient
                  ? `Edit Penerima ${PROGRAM_META[recipientForm.programType].label}`
                  : `Tambah Penerima ${PROGRAM_META[recipientForm.programType].label}`}
              </h3>
              <button
                type="button"
                onClick={() => setRecipientModalOpen(false)}
                className="p-1 hover:bg-white/15 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={(e) => void submitRecipient(e)} className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Program Zakat</label>
                  <select
                    value={recipientForm.programType}
                    onChange={(e) =>
                      setRecipientForm({
                        ...recipientForm,
                        programType: e.target.value as ZakatProgramType,
                      })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="Fitrah">Zakat Fitrah</option>
                    <option value="Mal">Zakat Mal</option>
                    <option value="Fidyah">Fidyah</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Tahun Hijriyah</label>
                  <input
                    type="text"
                    value={recipientForm.year}
                    onChange={(e) => setRecipientForm({ ...recipientForm, year: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Nama Warga Penerima *
                </label>
                <input
                  type="text"
                  required
                  value={recipientForm.name}
                  onChange={(e) => setRecipientForm({ ...recipientForm, name: e.target.value })}
                  placeholder="Contoh: Ibu Siti Aminah (RT 01)"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Golongan Asnaf</label>
                  <select
                    value={recipientForm.category}
                    onChange={(e) =>
                      setRecipientForm({
                        ...recipientForm,
                        category: e.target.value as ZakatRecipient['category'],
                      })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {ASNAF_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Porsi / Bagian (minimal 0,5)
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    max={100}
                    step="0.5"
                    value={recipientForm.shareWeight}
                    onChange={(e) =>
                      setRecipientForm({ ...recipientForm, shareWeight: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Status Penyaluran</label>
                  <select
                    value={recipientForm.status}
                    onChange={(e) =>
                      setRecipientForm({
                        ...recipientForm,
                        status: e.target.value as ZakatRecipient['status'],
                      })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {RECIPIENT_STATUS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Catatan / Alamat RT</label>
                  <input
                    type="text"
                    value={recipientForm.notes}
                    onChange={(e) => setRecipientForm({ ...recipientForm, notes: e.target.value })}
                    placeholder="Opsional"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>

              {recipientForm.programType === activeProgram && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-950">
                  <div className="font-bold">Pratinjau Hasil Pembagian Otomatis:</div>
                  <div className="mt-1 tabular-nums">
                    Persentase: <strong>{formatPercent(recipientModalPreview.pct)}</strong>
                    {currentMeta.hasRice && (
                      <>
                        {' '}
                        · Beras: <strong>{formatKg(recipientModalPreview.rice)}</strong>
                      </>
                    )}{' '}
                    · Uang: <strong>{formatRupiah(recipientModalPreview.rp)}</strong>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setRecipientModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Penerima'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Qurban Modal */}
      {qurbanModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg border border-stone-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#0F5132] text-white flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingQurban ? 'Edit Data Qurban' : 'Tambah Data Qurban'}
              </h3>
              <button
                type="button"
                onClick={() => setQurbanModalOpen(false)}
                className="p-1 hover:bg-white/15 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={(e) => void submitQurban(e)} className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Tahun</label>
                  <input
                    type="text"
                    value={qurbanForm.year}
                    onChange={(e) => setQurbanForm({ ...qurbanForm, year: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Jenis Hewan</label>
                  <select
                    value={qurbanForm.animalType}
                    onChange={(e) =>
                      setQurbanForm({ ...qurbanForm, animalType: e.target.value as QurbanRecord['animalType'] })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {ANIMAL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block font-semibold text-stone-700 mb-1">Status</label>
                  <select
                    value={qurbanForm.status}
                    onChange={(e) =>
                      setQurbanForm({ ...qurbanForm, status: e.target.value as QurbanRecord['status'] })
                    }
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {QURBAN_STATUS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Label Kelompok / Hewan *</label>
                <input
                  type="text"
                  required
                  value={qurbanForm.groupLabel}
                  onChange={(e) => setQurbanForm({ ...qurbanForm, groupLabel: e.target.value })}
                  placeholder="Contoh: Kelompok Sapi 1 / Kambing 2"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Nama Shohibul Qurban *</label>
                <textarea
                  rows={2}
                  required
                  value={qurbanForm.shohibulNames}
                  onChange={(e) => setQurbanForm({ ...qurbanForm, shohibulNames: e.target.value })}
                  placeholder="Pisahkan dengan koma jika sapi patungan 7 orang..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Estimasi Bobot (kg)</label>
                  <input
                    type="number"
                    min={0}
                    value={qurbanForm.estimatedWeightKg}
                    onChange={(e) => setQurbanForm({ ...qurbanForm, estimatedWeightKg: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Est. Porsi / Bungkus</label>
                  <input
                    type="number"
                    min={0}
                    value={qurbanForm.portions}
                    onChange={(e) => setQurbanForm({ ...qurbanForm, portions: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">Catatan</label>
                <input
                  type="text"
                  value={qurbanForm.notes}
                  onChange={(e) => setQurbanForm({ ...qurbanForm, notes: e.target.value })}
                  placeholder="Opsional"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setQurbanModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
