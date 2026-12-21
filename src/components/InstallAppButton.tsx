import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone } from 'lucide-react';
import {
  clearDeferredInstallPrompt,
  getDeferredInstallPrompt,
  isStandaloneDisplay,
  subscribeInstallPrompt,
} from '../utils/pwaInstall';
import { notifyInfo } from '../utils/alerts';

interface InstallAppButtonProps {
  variant?: 'nav' | 'card';
}

export const InstallAppButton: React.FC<InstallAppButtonProps> = ({ variant = 'nav' }) => {
  const [, setTick] = useState(0);
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneDisplay());

  useEffect(() => {
    const unsubscribe = subscribeInstallPrompt(() => {
      setInstalled(isStandaloneDisplay());
      setTick((t) => t + 1);
    });
    const media = window.matchMedia('(display-mode: standalone)');
    const onChange = () => setInstalled(isStandaloneDisplay());
    media.addEventListener?.('change', onChange);
    return () => {
      unsubscribe();
      media.removeEventListener?.('change', onChange);
    };
  }, []);

  if (installed) return null;

  const handleInstall = async () => {
    const promptEvent = getDeferredInstallPrompt();
    if (promptEvent) {
      await promptEvent.prompt();
      await promptEvent.userChoice.catch(() => undefined);
      clearDeferredInstallPrompt();
      return;
    }
    const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    await notifyInfo(
      'Instal Aplikasi Masjid Baitul Mahmud',
      isIos
        ? 'Ketuk tombol Bagikan (Share) di Safari, lalu pilih "Tambahkan ke Layar Utama". Aplikasi akan muncul seperti aplikasi biasa di HP Anda.'
        : 'Buka menu browser (titik tiga di kanan atas), lalu pilih "Instal aplikasi" atau "Tambahkan ke layar utama". Aplikasi akan muncul seperti aplikasi biasa di perangkat Anda.',
    );
  };

  if (variant === 'card') {
    return (
      <div className="bg-white border border-stone-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <Smartphone className="w-6 h-6 text-[#0F5132] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-lg font-semibold text-stone-900">
                Instal Aplikasi di Perangkat
              </h3>
              <p className="text-sm text-stone-600 mt-0.5">
                Pasang Masjid Baitul Mahmud sebagai aplikasi mandiri di HP, tablet, atau komputer
                agar bisa dibuka dari layar utama tanpa membuka browser. Data tetap tersimpan di
                server dan sinkron di semua perangkat.
              </p>
              <p className="text-xs text-stone-500 mt-2 inline-flex items-center gap-1.5">
                <Share className="w-3.5 h-3.5" />
                Di iPhone/iPad: Bagikan &gt; Tambahkan ke Layar Utama.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleInstall}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Instal Aplikasi</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleInstall}
      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0F5132] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      title="Instal aplikasi Masjid Baitul Mahmud di perangkat ini"
    >
      <Download className="w-4 h-4 shrink-0" />
      <span className="hidden min-[420px]:inline">Instal Aplikasi</span>
    </button>
  );
};
