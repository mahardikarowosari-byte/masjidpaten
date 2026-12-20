import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { ArrowUp, BellRing, PauseCircle, Volume2, VolumeX } from 'lucide-react';
import Swal from 'sweetalert2';
import { auth, googleProvider } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { PinLoginModal } from './components/PinLoginModal';
import { DasborView } from './components/DasborView';
import { ProfilMasjidView, type ProfilSubTab } from './components/ProfilMasjidView';
import { KeuanganView } from './components/KeuanganView';
import { JadwalSholatView } from './components/JadwalSholatView';
import { JadwalMasjidView } from './components/JadwalMasjidView';
import { ZakatQurbanView } from './components/ZakatQurbanView';
import { AgendaView } from './components/AgendaView';
import { DisplayTvView } from './components/DisplayTvView';
import { PengaturanView } from './components/PengaturanView';
import { formatShortCountdown, usePrayerReminder } from './hooks/usePrayerReminder';
import type {
  AgendaEvent,
  BoardMember,
  EidSchedule,
  FinanceLedger,
  FinanceTransaction,
  FridaySchedule,
  InventoryItem,
  MenuTab,
  MosqueProfile,
  PrayerConfig,
  QurbanRecord,
  RamadhanNgaji,
  RamadhanTakjil,
  ZakatRecipient,
  ZakatRecord,
} from './types/mosque';
import { FIELD_LIMITS } from './types/mosque';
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
} from './utils/defaultData';
import {
  batchDeleteTransactionsCloud,
  batchImportTransactionsCloud,
  checkAdminDocument,
  compressImageToDataUrl,
  createFinanceLedgerCloud,
  deleteAgendaEventCloud,
  deleteBoardMemberCloud,
  deleteEidScheduleCloud,
  deleteFinanceLedgerCloud,
  deleteFridayScheduleCloud,
  deleteInventoryItemCloud,
  deleteQurbanRecordCloud,
  deleteRamadhanNgajiCloud,
  deleteRamadhanTakjilCloud,
  deleteTransactionCloud,
  deleteZakatRecipientCloud,
  deleteZakatRecordCloud,
  isUserAdmin,
  loadAllMosqueData,
  restoreBackupToCloud,
  saveAgendaEventCloud,
  saveBoardMemberCloud,
  saveEidScheduleCloud,
  saveFridayScheduleCloud,
  saveInventoryItemCloud,
  saveMosqueProfileCloud,
  savePrayerConfigCloud,
  saveQurbanRecordCloud,
  saveRamadhanNgajiCloud,
  saveRamadhanTakjilCloud,
  saveTransactionCloud,
  saveZakatRecipientCloud,
  saveZakatRecordCloud,
  seedInitialCloudData,
  updateFinanceLedgerCloud,
  type MosqueBackupData,
} from './services/mosqueDataService';
import { confirmAction, notifyError, notifyInfo, notifySuccess } from './utils/alerts';

function MainApp() {
  const [activeTab, setActiveTab] = useState<MenuTab>('dasbor');
  const [profilSubTab, setProfilSubTab] = useState<ProfilSubTab>('umum');
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [hasCloudData, setHasCloudData] = useState(false);

  const [profile, setProfile] = useState<MosqueProfile>(DEFAULT_MOSQUE_PROFILE);
  const [boardMembers, setBoardMembers] = useState<BoardMember[]>(DEFAULT_BOARD_MEMBERS);
  const [ledgers, setLedgers] = useState<FinanceLedger[]>(DEFAULT_FINANCE_LEDGERS);
  const [transactionsByLedger, setTransactionsByLedger] = useState<
    Record<string, FinanceTransaction[]>
  >(DEFAULT_FINANCE_TRANSACTIONS);
  const [fridaySchedules, setFridaySchedules] = useState<FridaySchedule[]>(
    DEFAULT_FRIDAY_SCHEDULES,
  );
  const [eidSchedules, setEidSchedules] = useState<EidSchedule[]>(DEFAULT_EID_SCHEDULES);
  const [ramadhanTakjil, setRamadhanTakjil] = useState<RamadhanTakjil[]>(DEFAULT_RAMADHAN_TAKJIL);
  const [ramadhanNgaji, setRamadhanNgaji] = useState<RamadhanNgaji[]>(DEFAULT_RAMADHAN_NGAJI);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>(DEFAULT_INVENTORY_ITEMS);
  const [zakatRecords, setZakatRecords] = useState<ZakatRecord[]>(DEFAULT_ZAKAT_RECORDS);
  const [zakatRecipients, setZakatRecipients] = useState<ZakatRecipient[]>(
    DEFAULT_ZAKAT_RECIPIENTS,
  );
  const [qurbanRecords, setQurbanRecords] = useState<QurbanRecord[]>(DEFAULT_QURBAN_RECORDS);
  const [agendaEvents, setAgendaEvents] = useState<AgendaEvent[]>(DEFAULT_AGENDA_EVENTS);
  const [prayerConfig, setPrayerConfig] = useState<PrayerConfig>(() => {
    try {
      const raw = localStorage.getItem('mbm_prayer_config_local_v1');
      if (raw) {
        return { ...DEFAULT_PRAYER_CONFIG, ...(JSON.parse(raw) as Partial<PrayerConfig>) };
      }
    } catch {
      // ignore invalid cache
    }
    return DEFAULT_PRAYER_CONFIG;
  });

  const reminderState = usePrayerReminder(prayerConfig);

  // Show scroll-to-top arrow button after scrolling down
  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 180);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const hasAdminDoc = await checkAdminDocument(u.uid);
        setIsAdmin(isUserAdmin(u.email, hasAdminDoc));
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load Firestore data once auth readiness resolves
  const refreshData = useCallback(async (adminFlag: boolean) => {
    setLoadingData(true);
    try {
      const bundle = await loadAllMosqueData(adminFlag);
      setProfile(bundle.profile);
      setBoardMembers(bundle.boardMembers);
      setLedgers(bundle.ledgers);
      setTransactionsByLedger(bundle.transactionsByLedger);
      setFridaySchedules(bundle.fridaySchedules);
      setEidSchedules(bundle.eidSchedules);
      setRamadhanTakjil(bundle.ramadhanTakjil);
      setRamadhanNgaji(bundle.ramadhanNgaji);
      setInventoryItems(bundle.inventoryItems);
      setZakatRecords(bundle.zakatRecords);
      setZakatRecipients(bundle.zakatRecipients);
      setQurbanRecords(bundle.qurbanRecords);
      setAgendaEvents(bundle.agendaEvents);
      if (bundle.hasCloudData) {
        setPrayerConfig(bundle.prayerConfig);
      } else {
        try {
          const raw = localStorage.getItem('mbm_prayer_config_local_v1');
          if (raw) {
            setPrayerConfig({
              ...bundle.prayerConfig,
              ...(JSON.parse(raw) as Partial<PrayerConfig>),
            });
          } else {
            setPrayerConfig(bundle.prayerConfig);
          }
        } catch {
          setPrayerConfig(bundle.prayerConfig);
        }
      }
      setHasCloudData(bundle.hasCloudData);
    } catch (err) {
      console.error('Gagal memuat data Firestore:', err);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    void refreshData(isAdmin);
  }, [authReady, isAdmin, refreshData]);

  /**
   * Ensures cloud seed exists when an admin writes for the first time,
   * or prompts guest users to sign in with Google or continue in temporary local session.
   */
  const ensureWriteContext = async (): Promise<'cloud' | 'local' | 'cancel'> => {
    if (isAdmin && auth.currentUser) {
      if (!hasCloudData) {
        await seedInitialCloudData({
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
        });
        setHasCloudData(true);
      }
      return 'cloud';
    }

    const result = await Swal.fire({
      icon: 'info',
      title: 'Akses Penyimpanan Pengurus',
      text: 'Masuk dengan akun Google Pengurus untuk menyimpan perubahan secara permanen ke database Cloud, atau simpan sementara di sesi peramban ini.',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Masuk Pengurus (Google)',
      denyButtonText: 'Simpan Sementara (Lokal)',
      cancelButtonText: 'Batal',
      buttonsStyling: false,
      customClass: {
        popup: 'masjid-swal-popup',
        title: 'masjid-swal-title',
        confirmButton: 'masjid-swal-confirm',
        denyButton: 'masjid-swal-deny',
        cancelButton: 'masjid-swal-cancel',
      },
    });

    if (result.isConfirmed) {
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        const hasAdminDoc = await checkAdminDocument(cred.user.uid);
        const adminStatus = isUserAdmin(cred.user.email, hasAdminDoc);
        setIsAdmin(adminStatus);
        if (!adminStatus) {
          await notifyInfo(
            'Akses Terbatas',
            'Akun ini belum terdaftar sebagai admin pengurus. Perubahan disimpan secara lokal terlebih dahulu.',
          );
          return 'local';
        }
        if (!hasCloudData) {
          await seedInitialCloudData({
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
          });
          setHasCloudData(true);
        }
        return 'cloud';
      } catch {
        return 'cancel';
      }
    }

    if (result.isDenied) {
      return 'local';
    }

    return 'cancel';
  };

  // --- Logo Upload & Reset ---
  const handleUploadLogo = async (file: File) => {
    try {
      const dataUrl = await compressImageToDataUrl(file, 256, FIELD_LIMITS.LOGO_DATA_URL_MAX);
      const mode = await ensureWriteContext();
      if (mode === 'cancel') return;

      const updated: MosqueProfile = { ...profile, logoDataUrl: dataUrl };
      if (mode === 'cloud') {
        await saveMosqueProfileCloud(updated);
      }
      setProfile(updated);
      await notifySuccess(
        'Logo Masjid Diperbarui',
        mode === 'cloud'
          ? 'Logo baru telah disimpan ke database Masjid Baitul Mahmud.'
          : 'Logo baru diterapkan pada tampilan sementara.',
      );
    } catch (err) {
      await notifyError(
        'Gagal Mengunggah Logo',
        err instanceof Error ? err.message : 'Pastikan file berupa gambar PNG/JPG/WEBP.',
      );
    }
  };

  const handleResetLogo = async () => {
    const ok = await confirmAction({
      title: 'Kembalikan Logo Bawaan?',
      text: 'Logo unggahan akan diganti kembali ke lambang bawaan Masjid Baitul Mahmud.',
      confirmText: 'Ya, Kembalikan',
    });
    if (!ok) return;

    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;

    const updated: MosqueProfile = { ...profile };
    delete updated.logoDataUrl;
    if (mode === 'cloud') {
      await saveMosqueProfileCloud(updated);
    }
    setProfile(updated);
    await notifySuccess('Logo Dikembalikan', 'Logo bawaan Masjid Baitul Mahmud kini aktif.');
  };

  // --- Hero Photo Upload & Reset (Profil Masjid) ---
  const handleUploadHeroPhoto = async (file: File) => {
    try {
      const dataUrl = await compressImageToDataUrl(
        file,
        800,
        FIELD_LIMITS.HERO_PHOTO_DATA_URL_MAX,
      );
      const mode = await ensureWriteContext();
      if (mode === 'cancel') return;

      const updated: MosqueProfile = { ...profile, heroPhotoDataUrl: dataUrl };
      if (mode === 'cloud') {
        await saveMosqueProfileCloud(updated);
      }
      setProfile(updated);
      await notifySuccess(
        'Foto Profil Masjid Diperbarui',
        mode === 'cloud'
          ? 'Foto bangunan Masjid Baitul Mahmud berhasil disimpan ke database.'
          : 'Foto bangunan masjid diterapkan pada tampilan sementara.',
      );
    } catch (err) {
      await notifyError(
        'Gagal Mengunggah Foto Masjid',
        err instanceof Error ? err.message : 'Pastikan file berupa gambar PNG/JPG/WEBP.',
      );
    }
  };

  const handleResetHeroPhoto = async () => {
    const ok = await confirmAction({
      title: 'Kembalikan Foto Bawaan?',
      text: 'Foto unggahan pada halaman Profil Masjid akan diganti kembali ke gambar ilustrasi bawaan.',
      confirmText: 'Ya, Kembalikan',
    });
    if (!ok) return;

    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;

    const updated: MosqueProfile = { ...profile };
    delete updated.heroPhotoDataUrl;
    if (mode === 'cloud') {
      await saveMosqueProfileCloud(updated);
    }
    setProfile(updated);
    await notifySuccess('Foto Dikembalikan', 'Foto ilustrasi bawaan Profil Masjid kini aktif.');
  };

  // --- TV Display Background Photo Upload & Reset ---
  const handleUploadTvBgPhoto = async (file: File) => {
    try {
      const dataUrl = await compressImageToDataUrl(
        file,
        1600,
        FIELD_LIMITS.TV_BG_PHOTO_DATA_URL_MAX,
      );
      const mode = await ensureWriteContext();
      if (mode === 'cancel') return;

      const updated: MosqueProfile = { ...profile, tvBgPhotoDataUrl: dataUrl };
      if (mode === 'cloud') {
        await saveMosqueProfileCloud(updated);
      }
      setProfile(updated);
      await notifySuccess(
        'Background Layar TV Diperbarui',
        mode === 'cloud'
          ? 'Gambar background Layar TV berhasil disimpan ke database.'
          : 'Gambar background Layar TV diterapkan pada sesi sementara.',
      );
    } catch (err) {
      await notifyError(
        'Gagal Mengunggah Background TV',
        err instanceof Error ? err.message : 'Pastikan file berupa gambar PNG/JPG/WEBP.',
      );
    }
  };

  const handleResetTvBgPhoto = async () => {
    const ok = await confirmAction({
      title: 'Kembalikan Background Bawaan?',
      text: 'Gambar background Layar TV akan dikembalikan ke tema cerah hijau mint bawaan.',
      confirmText: 'Ya, Kembalikan',
    });
    if (!ok) return;

    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;

    const updated: MosqueProfile = { ...profile };
    delete updated.tvBgPhotoDataUrl;
    if (mode === 'cloud') {
      await saveMosqueProfileCloud(updated);
    }
    setProfile(updated);
    await notifySuccess('Background Dikembalikan', 'Layar TV kini menggunakan tema cerah bawaan.');
  };

  // --- Profile Handler ---
  const handleSaveProfile = async (updated: MosqueProfile) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveMosqueProfileCloud(updated);
    }
    setProfile(updated);
    await notifySuccess('Profil Masjid Disimpan', 'Data profil Masjid Baitul Mahmud telah diperbarui.');
  };

  // --- Board Member Handlers ---
  const handleSaveBoardMember = async (member: BoardMember, isEdit: boolean) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveBoardMemberCloud(member, isEdit);
    }
    setBoardMembers((prev) =>
      isEdit ? prev.map((m) => (m.id === member.id ? member : m)) : [...prev, member],
    );
    await notifySuccess(
      isEdit ? 'Pengurus Diperbarui' : 'Pengurus Ditambahkan',
      `${member.name} (${member.roleTitle}) telah disimpan dan bagan struktur diperbarui.`,
    );
  };

  const handleDeleteBoardMember = async (memberId: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteBoardMemberCloud(memberId);
    }
    setBoardMembers((prev) => prev.filter((m) => m.id !== memberId));
    await notifySuccess('Pengurus Dihapus', 'Data pengurus telah dihapus dari daftar dan bagan.');
  };

  // --- Finance Handlers ---
  const handleCreateLedger = async (ledger: FinanceLedger) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await createFinanceLedgerCloud(ledger);
    }
    setLedgers((prev) => [...prev, ledger]);
    setTransactionsByLedger((prev) => ({ ...prev, [ledger.id]: [] }));
    await notifySuccess(
      'Tab Laporan Dibuat',
      `Tab "${ledger.title}" berhasil dibuat terpisah dari Kas Masjid.`,
    );
  };

  const handleUpdateLedger = async (ledger: FinanceLedger) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await updateFinanceLedgerCloud(ledger);
    }
    setLedgers((prev) => prev.map((l) => (l.id === ledger.id ? ledger : l)));
    await notifySuccess('Tab Laporan Diperbarui', `Tab "${ledger.title}" berhasil diperbarui.`);
  };

  const handleDeleteLedger = async (ledgerId: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteFinanceLedgerCloud(ledgerId);
    }
    setLedgers((prev) => prev.filter((l) => l.id !== ledgerId));
    setTransactionsByLedger((prev) => {
      const copy = { ...prev };
      delete copy[ledgerId];
      return copy;
    });
    await notifySuccess('Tab Laporan Dihapus', 'Tab laporan keuangan telah dihapus.');
  };

  const handleSaveTransaction = async (tx: FinanceTransaction, isEdit: boolean) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveTransactionCloud(tx, isEdit);
    }
    setTransactionsByLedger((prev) => {
      const current = prev[tx.ledgerId] ?? [];
      const next = isEdit
        ? current.map((item) => (item.id === tx.id ? tx : item))
        : [...current, tx];
      return { ...prev, [tx.ledgerId]: next };
    });
    await notifySuccess(
      isEdit ? 'Transaksi Diperbarui' : 'Transaksi Ditambahkan',
      `Catatan "${tx.description}" telah disimpan.`,
    );
  };

  const handleBatchImportTransactions = async (ledgerId: string, txs: FinanceTransaction[]) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await batchImportTransactionsCloud(ledgerId, txs);
    }
    setTransactionsByLedger((prev) => ({
      ...prev,
      [ledgerId]: [...(prev[ledgerId] ?? []), ...txs],
    }));
    await notifySuccess(
      'Import Excel Berhasil',
      `${txs.length} transaksi baru berhasil ditambahkan ke laporan keuangan.`,
    );
  };

  const handleDeleteTransaction = async (ledgerId: string, txId: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteTransactionCloud(ledgerId, txId);
    }
    setTransactionsByLedger((prev) => ({
      ...prev,
      [ledgerId]: (prev[ledgerId] ?? []).filter((t) => t.id !== txId),
    }));
    await notifySuccess('Transaksi Dihapus', 'Data transaksi telah dihapus dan saldo dihitung ulang.');
  };

  const handleBatchDeleteTransactions = async (ledgerId: string, txIds: string[]) => {
    if (txIds.length === 0) return;
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await batchDeleteTransactionsCloud(ledgerId, txIds);
    }
    const idSet = new Set(txIds);
    setTransactionsByLedger((prev) => ({
      ...prev,
      [ledgerId]: (prev[ledgerId] ?? []).filter((t) => !idSet.has(t.id)),
    }));
    await notifySuccess(
      'Transaksi Terpilih Dihapus',
      `${txIds.length} data transaksi berhasil dihapus dan saldo dihitung ulang.`,
    );
  };

  // --- Schedules Handlers ---
  const handleSaveFridaySchedule = async (item: FridaySchedule, isEdit: boolean) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveFridayScheduleCloud(item, isEdit);
    }
    setFridaySchedules((prev) =>
      isEdit ? prev.map((s) => (s.id === item.id ? item : s)) : [...prev, item],
    );
    await notifySuccess(
      isEdit ? "Jadwal Jum'at Diperbarui" : "Jadwal Jum'at Ditambahkan",
      `Petugas Sholat Jum'at untuk tanggal ${item.date} telah disimpan.`,
    );
  };

  const handleDeleteFridaySchedule = async (id: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteFridayScheduleCloud(id);
    }
    setFridaySchedules((prev) => prev.filter((s) => s.id !== id));
    await notifySuccess("Jadwal Jum'at Dihapus", 'Jadwal petugas telah dihapus.');
  };

  const handleSaveEidSchedule = async (item: EidSchedule, isEdit: boolean) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveEidScheduleCloud(item, isEdit);
    }
    setEidSchedules((prev) =>
      isEdit ? prev.map((s) => (s.id === item.id ? item : s)) : [...prev, item],
    );
    await notifySuccess(
      isEdit ? 'Jadwal Hari Raya Diperbarui' : 'Jadwal Hari Raya Ditambahkan',
      `Jadwal Sholat ${item.holidayType} ${item.hijriYear} telah disimpan.`,
    );
  };

  const handleDeleteEidSchedule = async (id: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteEidScheduleCloud(id);
    }
    setEidSchedules((prev) => prev.filter((s) => s.id !== id));
    await notifySuccess('Jadwal Hari Raya Dihapus', 'Jadwal telah dihapus.');
  };

  // --- Ramadhan Handlers ---
  const handleSaveTakjil = async (item: RamadhanTakjil, isEdit: boolean) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveRamadhanTakjilCloud(item, isEdit);
    }
    setRamadhanTakjil((prev) =>
      isEdit ? prev.map((t) => (t.id === item.id ? item : t)) : [...prev, item],
    );
    await notifySuccess(
      isEdit ? 'Jadwal Takjil Diperbarui' : 'Jadwal Takjil Ditambahkan',
      `Takjil Ramadhan Hari ke-${item.ramadhanDay} (${item.donorName}) telah disimpan.`,
    );
  };

  const handleDeleteTakjil = async (id: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteRamadhanTakjilCloud(id);
    }
    setRamadhanTakjil((prev) => prev.filter((t) => t.id !== id));
    await notifySuccess('Jadwal Takjil Dihapus', 'Data jadwal takjil Ramadhan telah dihapus.');
  };

  const handleSaveNgaji = async (item: RamadhanNgaji, isEdit: boolean) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveRamadhanNgajiCloud(item, isEdit);
    }
    setRamadhanNgaji((prev) =>
      isEdit ? prev.map((n) => (n.id === item.id ? item : n)) : [...prev, item],
    );
    await notifySuccess(
      isEdit ? 'Jadwal Ngaji Diperbarui' : 'Jadwal Ngaji Ditambahkan',
      `${item.activityType} Ramadhan Hari ke-${item.ramadhanDay} telah disimpan.`,
    );
  };

  const handleDeleteNgaji = async (id: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteRamadhanNgajiCloud(id);
    }
    setRamadhanNgaji((prev) => prev.filter((n) => n.id !== id));
    await notifySuccess('Jadwal Ngaji Dihapus', 'Data jadwal ngaji Ramadhan telah dihapus.');
  };

  const handleSavePrayerConfig = async (config: PrayerConfig) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await savePrayerConfigCloud(config);
    }
    try {
      localStorage.setItem('mbm_prayer_config_local_v1', JSON.stringify(config));
    } catch {
      // ignore quota/private storage errors
    }
    setPrayerConfig(config);
    await notifySuccess(
      'Pengaturan Sholat Disimpan',
      `Konfigurasi jadwal dan pengingat sholat untuk ${config.locationName} telah diperbarui.`,
    );
  };

  // --- Inventory Handlers ---
  const handleSaveInventoryItem = async (item: InventoryItem, isEdit: boolean) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveInventoryItemCloud(item, isEdit);
    }
    setInventoryItems((prev) =>
      isEdit ? prev.map((i) => (i.id === item.id ? item : i)) : [...prev, item],
    );
    await notifySuccess(
      isEdit ? 'Inventaris Diperbarui' : 'Inventaris Ditambahkan',
      `Data "${item.name}" berhasil disimpan.`,
    );
  };

  const handleDeleteInventoryItem = async (id: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteInventoryItemCloud(id);
    }
    setInventoryItems((prev) => prev.filter((i) => i.id !== id));
    await notifySuccess('Inventaris Dihapus', 'Barang inventaris telah dihapus dari daftar.');
  };

  // --- Zakat & Qurban Handlers ---
  const handleSaveZakat = async (item: ZakatRecord, isEdit: boolean) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveZakatRecordCloud(item, isEdit);
    }
    setZakatRecords((prev) =>
      isEdit ? prev.map((z) => (z.id === item.id ? item : z)) : [...prev, item],
    );
    await notifySuccess(
      isEdit ? 'Catatan Zakat Diperbarui' : 'Catatan Zakat Ditambahkan',
      `Zakat atas nama "${item.donorName}" telah disimpan.`,
    );
  };

  const handleDeleteZakat = async (id: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteZakatRecordCloud(id);
    }
    setZakatRecords((prev) => prev.filter((z) => z.id !== id));
    await notifySuccess('Catatan Zakat Dihapus', 'Data zakat telah dihapus.');
  };

  const handleSaveZakatRecipient = async (item: ZakatRecipient, isEdit: boolean) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveZakatRecipientCloud(item, isEdit);
    }
    setZakatRecipients((prev) =>
      isEdit ? prev.map((r) => (r.id === item.id ? item : r)) : [...prev, item],
    );
    await notifySuccess(
      isEdit ? 'Penerima Zakat Diperbarui' : 'Penerima Zakat Ditambahkan',
      `Penerima "${item.name}" telah disimpan dan pembagian dihitung ulang otomatis.`,
    );
  };

  const handleDeleteZakatRecipient = async (id: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteZakatRecipientCloud(id);
    }
    setZakatRecipients((prev) => prev.filter((r) => r.id !== id));
    await notifySuccess(
      'Penerima Zakat Dihapus',
      'Data penerima telah dihapus dan pembagian dihitung ulang otomatis.',
    );
  };

  const handleSaveZakatPool = async (pool: {
    programLabel: string;
    fitrahRiceKg?: number;
    fitrahAmount?: number;
    malAmount?: number;
    fidyahRiceKg?: number;
    fidyahAmount?: number;
  }) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    const updated: MosqueProfile = {
      ...profile,
      ...(typeof pool.fitrahRiceKg === 'number'
        ? { zakatFitrahRiceManual: Math.max(0, pool.fitrahRiceKg) }
        : {}),
      ...(typeof pool.fitrahAmount === 'number'
        ? { zakatFitrahAmountManual: Math.max(0, pool.fitrahAmount) }
        : {}),
      ...(typeof pool.malAmount === 'number'
        ? { zakatMalAmountManual: Math.max(0, pool.malAmount) }
        : {}),
      ...(typeof pool.fidyahRiceKg === 'number'
        ? { fidyahRiceManual: Math.max(0, pool.fidyahRiceKg) }
        : {}),
      ...(typeof pool.fidyahAmount === 'number'
        ? { fidyahAmountManual: Math.max(0, pool.fidyahAmount) }
        : {}),
    };
    if (mode === 'cloud') {
      await saveMosqueProfileCloud(updated);
    }
    setProfile(updated);
    await notifySuccess(
      `Total ${pool.programLabel} Disimpan`,
      mode === 'cloud'
        ? `Jumlah manual ${pool.programLabel} telah disimpan ke database Cloud.`
        : `Jumlah manual ${pool.programLabel} disimpan pada sesi sementara.`,
    );
  };

  const handleSaveQurban = async (item: QurbanRecord, isEdit: boolean) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveQurbanRecordCloud(item, isEdit);
    }
    setQurbanRecords((prev) =>
      isEdit ? prev.map((r) => (r.id === item.id ? item : r)) : [...prev, item],
    );
    await notifySuccess(
      isEdit ? 'Data Qurban Diperbarui' : 'Data Qurban Ditambahkan',
      `Data "${item.groupLabel}" (${item.animalType}) telah disimpan.`,
    );
  };

  const handleDeleteQurban = async (id: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteQurbanRecordCloud(id);
    }
    setQurbanRecords((prev) => prev.filter((r) => r.id !== id));
    await notifySuccess('Data Qurban Dihapus', 'Data hewan qurban telah dihapus.');
  };

  // --- Agenda Handlers ---
  const handleSaveAgendaEvent = async (item: AgendaEvent, isEdit: boolean) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await saveAgendaEventCloud(item, isEdit);
    }
    setAgendaEvents((prev) =>
      isEdit ? prev.map((ev) => (ev.id === item.id ? item : ev)) : [...prev, item],
    );
    await notifySuccess(
      isEdit ? 'Agenda Diperbarui' : 'Agenda Ditambahkan',
      `Kegiatan "${item.title}" telah disimpan.`,
    );
  };

  const handleDeleteAgendaEvent = async (id: string) => {
    const mode = await ensureWriteContext();
    if (mode === 'cancel') return;
    if (mode === 'cloud') {
      await deleteAgendaEventCloud(id);
    }
    setAgendaEvents((prev) => prev.filter((ev) => ev.id !== id));
    await notifySuccess('Agenda Dihapus', 'Agenda kegiatan telah dihapus.');
  };

  const kasSaldo = useMemo(() => {
    const kasTxs = transactionsByLedger['kas-masjid'] ?? [];
    return kasTxs.reduce((acc, t) => acc + (Number(t.income) || 0) - (Number(t.expense) || 0), 0);
  }, [transactionsByLedger]);

  const handleBackupJson = async () => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const backupPayload = {
      app: 'Masjid Baitul Mahmud',
      exportedAt: new Date().toISOString(),
      data: {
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
      },
    };
    const jsonString = JSON.stringify(backupPayload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Backup_Masjid_Baitul_Mahmud_${todayStr}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    await notifySuccess(
      'Backup JSON Berhasil',
      `Seluruh data masjid telah diunduh ke Backup_Masjid_Baitul_Mahmud_${todayStr}.json.`,
    );
  };

  const handleRestoreJson = async (file: File) => {
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as { data?: Partial<MosqueBackupData> } & Partial<MosqueBackupData>;
      const src = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

      if (!src.profile || !Array.isArray(src.ledgers)) {
        await notifyError(
          'Format File Tidak Valid',
          'Pastikan file yang dipilih adalah hasil Backup JSON dari aplikasi Masjid Baitul Mahmud.',
        );
        return;
      }

      const txCount = Object.values(src.transactionsByLedger ?? {}).reduce(
        (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
        0,
      );

      const confirmed = await confirmAction({
        title: 'Pulihkan Data dari Backup JSON?',
        text: `File berisi ${(src.boardMembers ?? []).length} pengurus, ${(src.ledgers ?? []).length} buku keuangan (${txCount} transaksi), ${(src.inventoryItems ?? []).length} inventaris, ${(src.zakatRecords ?? []).length} zakat, ${(src.zakatRecipients ?? []).length} penerima zakat, ${(src.qurbanRecords ?? []).length} qurban, dan ${(src.agendaEvents ?? []).length} agenda. Data saat ini dengan ID sama akan diperbarui.`,
        confirmText: 'Ya, Pulihkan Data',
      });
      if (!confirmed) return;

      const mode = await ensureWriteContext();
      if (mode === 'cancel') return;

      const normalized: MosqueBackupData = {
        profile: src.profile ?? profile,
        boardMembers: Array.isArray(src.boardMembers) ? src.boardMembers : boardMembers,
        ledgers: Array.isArray(src.ledgers) ? src.ledgers : ledgers,
        transactionsByLedger: src.transactionsByLedger ?? transactionsByLedger,
        fridaySchedules: Array.isArray(src.fridaySchedules) ? src.fridaySchedules : fridaySchedules,
        eidSchedules: Array.isArray(src.eidSchedules) ? src.eidSchedules : eidSchedules,
        ramadhanTakjil: Array.isArray(src.ramadhanTakjil) ? src.ramadhanTakjil : ramadhanTakjil,
        ramadhanNgaji: Array.isArray(src.ramadhanNgaji) ? src.ramadhanNgaji : ramadhanNgaji,
        inventoryItems: Array.isArray(src.inventoryItems) ? src.inventoryItems : inventoryItems,
        zakatRecords: Array.isArray(src.zakatRecords) ? src.zakatRecords : zakatRecords,
        zakatRecipients: Array.isArray(src.zakatRecipients) ? src.zakatRecipients : zakatRecipients,
        qurbanRecords: Array.isArray(src.qurbanRecords) ? src.qurbanRecords : qurbanRecords,
        agendaEvents: Array.isArray(src.agendaEvents) ? src.agendaEvents : agendaEvents,
        prayerConfig: src.prayerConfig ?? prayerConfig,
      };

      if (mode === 'cloud') {
        await restoreBackupToCloud(normalized);
        setHasCloudData(true);
      }

      setProfile(normalized.profile);
      setBoardMembers(normalized.boardMembers);
      setLedgers(normalized.ledgers);
      setTransactionsByLedger(normalized.transactionsByLedger);
      setFridaySchedules(normalized.fridaySchedules);
      setEidSchedules(normalized.eidSchedules);
      setRamadhanTakjil(normalized.ramadhanTakjil);
      setRamadhanNgaji(normalized.ramadhanNgaji);
      setInventoryItems(normalized.inventoryItems ?? []);
      setZakatRecords(normalized.zakatRecords ?? []);
      setZakatRecipients(normalized.zakatRecipients ?? []);
      setQurbanRecords(normalized.qurbanRecords ?? []);
      setAgendaEvents(normalized.agendaEvents ?? []);
      setPrayerConfig(normalized.prayerConfig);

      await notifySuccess(
        'Restore Data Berhasil',
        mode === 'cloud'
          ? 'Seluruh data backup telah dipulihkan dan disimpan permanen ke database Cloud.'
          : 'Data backup telah dipulihkan pada sesi sementara peramban ini.',
      );
    } catch (err) {
      await notifyError(
        'Gagal Membaca File Backup',
        err instanceof Error ? err.message : 'Pastikan file berformat .json yang valid.',
      );
    }
  };

  const handleNavigate = useCallback((tab: MenuTab) => {
    if (tab === 'pengurus') {
      setActiveTab('profil');
      setProfilSubTab('pengurus');
      return;
    }
    if (tab === 'struktur') {
      setActiveTab('profil');
      setProfilSubTab('struktur');
      return;
    }
    if (tab === 'inventaris') {
      setActiveTab('profil');
      setProfilSubTab('inventaris');
      return;
    }
    setActiveTab(tab);
  }, []);

  const handleLogout = useCallback(async () => {
    const confirmed = await confirmAction({
      title: 'Keluar dari Akun?',
      text: 'Anda akan keluar dari halaman pengelola dan kembali ke tampilan Jam TV.',
      confirmText: 'Ya, Keluar',
      cancelText: 'Batal',
      isDanger: true,
    });
    if (!confirmed) return;
    try {
      setPinUnlocked(false);
      setPinModalOpen(false);
      if (auth.currentUser) {
        await signOut(auth);
      }
      setActiveTab('dasbor');
      setProfilSubTab('umum');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      await notifyError('Gagal Keluar', 'Tidak dapat keluar dari sesi saat ini.');
    }
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] flex items-center justify-center p-6">
        <div className="text-sm font-medium text-stone-600">Memuat halaman...</div>
      </div>
    );
  }

  if (!pinUnlocked) {
    return (
      <>
        <DisplayTvView
          profile={profile}
          ledgers={ledgers}
          transactionsByLedger={transactionsByLedger}
          fridaySchedules={fridaySchedules}
          eidSchedules={eidSchedules}
          ramadhanTakjil={ramadhanTakjil}
          ramadhanNgaji={ramadhanNgaji}
          agendaEvents={agendaEvents}
          prayerConfig={prayerConfig}
          reminderState={reminderState}
          onUploadTvBg={handleUploadTvBgPhoto}
          onResetTvBg={handleResetTvBgPhoto}
          onExit={() => {}}
          landingMode
          onOpenLogin={() => setPinModalOpen(true)}
        />
        <PinLoginModal
          open={pinModalOpen}
          onClose={() => setPinModalOpen(false)}
          onSuccess={() => {
            setPinModalOpen(false);
            setPinUnlocked(true);
            setActiveTab('dasbor');
          }}
        />
      </>
    );
  }

  if (activeTab === 'layar-tv') {
    return (
      <DisplayTvView
        profile={profile}
        ledgers={ledgers}
        transactionsByLedger={transactionsByLedger}
        fridaySchedules={fridaySchedules}
        eidSchedules={eidSchedules}
        ramadhanTakjil={ramadhanTakjil}
        ramadhanNgaji={ramadhanNgaji}
        agendaEvents={agendaEvents}
        prayerConfig={prayerConfig}
        reminderState={reminderState}
        onUploadTvBg={handleUploadTvBgPhoto}
        onResetTvBg={handleResetTvBgPhoto}
        onExit={() => setActiveTab('dasbor')}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F5]">
      <Header
        profile={profile}
        activeTab={activeTab}
        onSelectTab={handleNavigate}
        onLogout={() => {
          void handleLogout();
        }}
      />

      <main className="flex-1 w-full px-3 sm:px-5 lg:px-6 py-5 sm:py-6">
        {loadingData ? (
          <div className="bg-white border border-stone-200 rounded-xl p-10 space-y-4">
            <div className="h-6 w-64 bg-stone-200 rounded animate-pulse" />
            <div className="h-4 w-96 bg-stone-100 rounded animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
              <div className="h-28 bg-stone-100 rounded-xl animate-pulse" />
              <div className="h-28 bg-stone-100 rounded-xl animate-pulse" />
              <div className="h-28 bg-stone-100 rounded-xl animate-pulse" />
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'dasbor' && (
              <DasborView
                profile={profile}
                boardMembers={boardMembers}
                ledgers={ledgers}
                transactionsByLedger={transactionsByLedger}
                fridaySchedules={fridaySchedules}
                eidSchedules={eidSchedules}
                ramadhanTakjil={ramadhanTakjil}
                ramadhanNgaji={ramadhanNgaji}
                inventoryItems={inventoryItems}
                zakatRecords={zakatRecords}
                qurbanRecords={qurbanRecords}
                agendaEvents={agendaEvents}
                prayerConfig={prayerConfig}
                onNavigate={handleNavigate}
              />
            )}
            {activeTab === 'profil' && (
              <ProfilMasjidView
                profile={profile}
                onSaveProfile={handleSaveProfile}
                boardMembers={boardMembers}
                boardCount={boardMembers.length}
                kasSaldo={kasSaldo}
                isAdmin={isAdmin}
                onSaveMember={handleSaveBoardMember}
                onDeleteMember={handleDeleteBoardMember}
                inventoryItems={inventoryItems}
                onSaveInventoryItem={handleSaveInventoryItem}
                onDeleteInventoryItem={handleDeleteInventoryItem}
                activeSubTab={profilSubTab}
                onChangeSubTab={setProfilSubTab}
              />
            )}
            {activeTab === 'keuangan' && (
              <KeuanganView
                profile={profile}
                boardMembers={boardMembers}
                ledgers={ledgers}
                transactionsByLedger={transactionsByLedger}
                onCreateLedger={handleCreateLedger}
                onUpdateLedger={handleUpdateLedger}
                onDeleteLedger={handleDeleteLedger}
                onSaveTransaction={handleSaveTransaction}
                onBatchImportTransactions={handleBatchImportTransactions}
                onDeleteTransaction={handleDeleteTransaction}
                onBatchDeleteTransactions={handleBatchDeleteTransactions}
                showScrollTop={showScrollTop}
              />
            )}
            {activeTab === 'jadwal-sholat' && (
              <JadwalSholatView
                profile={profile}
                prayerConfig={prayerConfig}
                onSavePrayerConfig={handleSavePrayerConfig}
              />
            )}
            {activeTab === 'jadwal-masjid' && (
              <JadwalMasjidView
                profile={profile}
                fridaySchedules={fridaySchedules}
                eidSchedules={eidSchedules}
                takjilList={ramadhanTakjil}
                ngajiList={ramadhanNgaji}
                onSaveFridaySchedule={handleSaveFridaySchedule}
                onDeleteFridaySchedule={handleDeleteFridaySchedule}
                onSaveEidSchedule={handleSaveEidSchedule}
                onDeleteEidSchedule={handleDeleteEidSchedule}
                onSaveTakjil={handleSaveTakjil}
                onDeleteTakjil={handleDeleteTakjil}
                onSaveNgaji={handleSaveNgaji}
                onDeleteNgaji={handleDeleteNgaji}
              />
            )}
            {activeTab === 'zakat-qurban' && (
              <ZakatQurbanView
                profile={profile}
                zakatRecords={zakatRecords}
                zakatRecipients={zakatRecipients}
                qurbanRecords={qurbanRecords}
                onSaveZakat={handleSaveZakat}
                onDeleteZakat={handleDeleteZakat}
                onSaveRecipient={handleSaveZakatRecipient}
                onDeleteRecipient={handleDeleteZakatRecipient}
                onSaveZakatPool={handleSaveZakatPool}
                onSaveQurban={handleSaveQurban}
                onDeleteQurban={handleDeleteQurban}
              />
            )}
            {activeTab === 'agenda' && (
              <AgendaView
                profile={profile}
                events={agendaEvents}
                onSaveEvent={handleSaveAgendaEvent}
                onDeleteEvent={handleDeleteAgendaEvent}
              />
            )}
            {activeTab === 'pengaturan' && (
              <PengaturanView
                profile={profile}
                prayerConfig={prayerConfig}
                reminderState={reminderState}
                onUploadLogo={handleUploadLogo}
                onResetLogo={handleResetLogo}
                onUploadHeroPhoto={handleUploadHeroPhoto}
                onResetHeroPhoto={handleResetHeroPhoto}
                onUploadTvBg={handleUploadTvBgPhoto}
                onResetTvBg={handleResetTvBgPhoto}
                onSavePrayerConfig={handleSavePrayerConfig}
                onSaveProfile={handleSaveProfile}
                onBackupJson={handleBackupJson}
                onRestoreJson={handleRestoreJson}
              />
            )}
          </>
        )}
      </main>

      {(reminderState.phase === 'playing' || reminderState.phase === 'paused') && (
        <div className="no-print fixed bottom-5 left-5 z-40 max-w-sm rounded-xl shadow-xl border px-4 py-3 flex items-center gap-3 bg-white border-emerald-300">
          {reminderState.phase === 'playing' ? (
            <>
              <BellRing className="w-5 h-5 text-[#0F5132] shrink-0 animate-pulse" />
              <div className="min-w-0 flex-1 text-xs">
                <div className="font-bold text-stone-900 truncate">
                  {reminderState.dismissed
                    ? `Pengingat ${reminderState.prayerLabel} Dijeda`
                    : `Menjelang Sholat ${reminderState.prayerLabel} (${reminderState.prayerTime})`}
                </div>
                <div className="text-stone-600 truncate">
                  {reminderState.pauseMinutesBefore > 0
                    ? `Jeda dalam ${formatShortCountdown(reminderState.secondsUntilPause)} · ${reminderState.audioSourceLabel}`
                    : reminderState.audioSourceLabel}
                </div>
              </div>
              {reminderState.autoplayBlocked || reminderState.dismissed ? (
                <button
                  type="button"
                  onClick={() => void reminderState.retryPlayCurrentWindow()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Putar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => reminderState.dismissCurrentWindow()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg shrink-0 cursor-pointer"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Hentikan</span>
                </button>
              )}
            </>
          ) : (
            <>
              <PauseCircle className="w-5 h-5 text-amber-600 shrink-0" />
              <div className="text-xs">
                <div className="font-bold text-stone-900">
                  Waktu Jeda Menuju Adzan {reminderState.prayerLabel}
                </div>
                <div className="text-stone-600 tabular-nums">
                  Tersisa {formatShortCountdown(reminderState.secondsUntilAdzan)} menuju adzan
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <footer className="no-print bg-white border-t border-stone-200 mt-8">
        <div className="w-full px-3 sm:px-5 lg:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-500">
          <div>
            <span className="font-semibold text-stone-800">{profile.name}</span> · {profile.address}
          </div>
          <div>Takmir &amp; Administrasi Masjid Baitul Mahmud</div>
        </div>
      </footer>

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Kembali ke atas"
          title="Kembali ke atas"
          className="no-print fixed bottom-5 right-5 z-40 w-11 h-11 rounded-full bg-[#0F5132] hover:bg-[#0B3D25] text-white shadow-lg border border-white/80 flex items-center justify-center transition-all cursor-pointer"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
