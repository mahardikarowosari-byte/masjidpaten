import React, { useEffect, useRef, useState } from 'react';
import { Lock, X } from 'lucide-react';
import {
  clearFailedAttempts,
  fetchPinStatus,
  getLockoutRemainingSec,
  recordFailedAttempt,
  saveNewPin,
  verifyPin,
} from '../utils/pinAuth';

interface PinLoginModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

type SetupStage = 'login' | 'create' | 'confirm';

export const PinLoginModal: React.FC<PinLoginModalProps> = ({ open, onClose, onSuccess }) => {
  const [stage, setStage] = useState<SetupStage>('login');
  const [digits, setDigits] = useState<string[]>(['', '', '', '']);
  const [firstPin, setFirstPin] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [lockSec, setLockSec] = useState<number>(0);
  const [busy, setBusy] = useState<boolean>(false);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    setStage('login');
    void (async () => {
      try {
        const status = await fetchPinStatus();
        setStage(status.configured ? 'login' : 'create');
      } catch {
        setError('Tidak dapat terhubung ke server. Coba lagi.');
      }
    })();
    setDigits(['', '', '', '']);
    setFirstPin('');
    setError('');
    setBusy(false);
    setLockSec(getLockoutRemainingSec());
    const t = window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 60);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open || lockSec <= 0) return;
    const timer = window.setInterval(() => {
      const rem = getLockoutRemainingSec();
      setLockSec(rem);
      if (rem <= 0) setError('');
    }, 500);
    return () => window.clearInterval(timer);
  }, [open, lockSec]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const resetInputs = () => {
    setDigits(['', '', '', '']);
    window.setTimeout(() => inputRefs.current[0]?.focus(), 30);
  };

  const submitPinValue = async (pinValue: string) => {
    if (pinValue.length !== 4 || busy) return;
    if (stage === 'login') {
      const remaining = getLockoutRemainingSec();
      if (remaining > 0) {
        setLockSec(remaining);
        setError(`Terlalu banyak percobaan. Coba lagi dalam ${remaining} detik.`);
        return;
      }

      setBusy(true);
      try {
        const ok = await verifyPin(pinValue);
        if (ok) {
          clearFailedAttempts();
          setError('');
          onSuccess();
        } else {
          const lockedFor = recordFailedAttempt();
          if (lockedFor > 0) {
            setLockSec(lockedFor);
            setError(`PIN salah berulang kali. Tunggu ${lockedFor} detik sebelum mencoba lagi.`);
          } else {
            setError('PIN salah. Silakan coba lagi.');
          }
          resetInputs();
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    if (stage === 'create') {
      setFirstPin(pinValue);
      setStage('confirm');
      setError('');
      resetInputs();
      return;
    }

    if (stage === 'confirm') {
      if (pinValue !== firstPin) {
        setError('Konfirmasi PIN tidak cocok. Ulangi pembuatan PIN.');
        setFirstPin('');
        setStage('create');
        resetInputs();
        return;
      }
      setBusy(true);
      try {
        await saveNewPin(pinValue);
        setError('');
        onSuccess();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal menyimpan PIN.');
        resetInputs();
      } finally {
        setBusy(false);
      }
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    if (busy || lockSec > 0) return;
    const onlyDigit = raw.replace(/\D/g, '');
    if (!onlyDigit) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    // Handle paste of multiple digits
    if (onlyDigit.length > 1) {
      const chars = onlyDigit.slice(0, 4).split('');
      const next = ['', '', '', ''];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setDigits(next);
      setError('');
      const joined = next.join('');
      if (joined.length === 4) {
        void submitPinValue(joined);
      } else {
        inputRefs.current[chars.length]?.focus();
      }
      return;
    }

    const next = [...digits];
    next[index] = onlyDigit;
    setDigits(next);
    setError('');

    if (index < 3) {
      inputRefs.current[index + 1]?.focus();
    } else {
      const joined = next.join('');
      if (joined.length === 4) {
        void submitPinValue(joined);
      }
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === 'Enter') {
      const joined = digits.join('');
      if (joined.length === 4) {
        void submitPinValue(joined);
      }
    }
  };

  const title =
    stage === 'login'
      ? 'Masuk dengan PIN'
      : stage === 'create'
        ? 'Buat PIN 4 Angka'
        : 'Ulangi PIN 4 Angka';

  const subtitle =
    stage === 'login'
      ? 'Masukkan 4 angka PIN untuk membuka halaman pengelola.'
      : stage === 'create'
        ? 'Belum ada PIN pengurus di server. Buat 4 angka PIN baru untuk akses masuk di semua perangkat.'
        : 'Masukkan kembali 4 angka PIN yang baru Anda buat.';

  const submitLabel =
    stage === 'login'
      ? busy
        ? 'Memeriksa...'
        : 'Masuk'
      : stage === 'create'
        ? 'Lanjut'
        : busy
          ? 'Menyimpan...'
          : 'Simpan & Masuk';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pin-dialog-title"
        className="w-full max-w-sm rounded-2xl bg-white border border-stone-200 shadow-2xl p-4 sm:p-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup dialog"
          className="absolute top-4 right-4 w-8 h-8 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#0F5132] mb-4">
            <Lock className="w-5 h-5" />
          </div>
          <h2 id="pin-dialog-title" className="text-xl font-bold text-stone-900">
            {title}
          </h2>
          <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">{subtitle}</p>
        </div>

        <form
          className="mt-6"
          onSubmit={(e) => {
            e.preventDefault();
            void submitPinValue(digits.join(''));
          }}
        >
          <div className="flex items-center justify-center gap-3">
            {digits.map((val, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                value={val}
                disabled={busy || lockSec > 0}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                aria-label={`Digit PIN ke-${idx + 1}`}
                className="w-14 h-14 text-center text-2xl font-bold text-stone-900 bg-stone-50 border-2 border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5132] focus:bg-white transition-colors tabular-nums disabled:opacity-50"
              />
            ))}
          </div>

          {error && (
            <p className="mt-4 text-center text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="mt-6 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 text-sm font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 border border-stone-300 rounded-lg transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy || lockSec > 0 || digits.join('').length !== 4}
              className="flex-1 py-2.5 px-4 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
