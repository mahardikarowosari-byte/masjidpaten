import Swal from 'sweetalert2';

const baseConfig = {
  customClass: {
    popup: 'masjid-swal-popup',
    title: 'masjid-swal-title',
    confirmButton: 'masjid-swal-confirm',
    denyButton: 'masjid-swal-deny',
    cancelButton: 'masjid-swal-cancel',
  },
  buttonsStyling: false,
};

export function notifySuccess(title: string, text?: string) {
  return Swal.fire({
    ...baseConfig,
    icon: 'success',
    title,
    text,
    confirmButtonText: 'Baik',
    timer: 2600,
    timerProgressBar: true,
  });
}

export function notifyError(title: string, text?: string) {
  return Swal.fire({
    ...baseConfig,
    icon: 'error',
    title,
    text,
    confirmButtonText: 'Tutup',
  });
}

export function notifyWarning(title: string, text?: string) {
  return Swal.fire({
    ...baseConfig,
    icon: 'warning',
    title,
    text,
    confirmButtonText: 'Mengerti',
  });
}

export function notifyInfo(title: string, text?: string) {
  return Swal.fire({
    ...baseConfig,
    icon: 'info',
    title,
    text,
    confirmButtonText: 'Baik',
  });
}

export async function confirmAction(options: {
  title: string;
  text: string;
  confirmText?: string;
  cancelText?: string;
  isDanger?: boolean;
}): Promise<boolean> {
  const result = await Swal.fire({
    ...baseConfig,
    icon: options.isDanger ? 'warning' : 'question',
    title: options.title,
    text: options.text,
    showCancelButton: true,
    confirmButtonText: options.confirmText ?? 'Ya, Lanjutkan',
    cancelButtonText: options.cancelText ?? 'Batal',
    reverseButtons: true,
    customClass: {
      ...baseConfig.customClass,
      confirmButton: options.isDanger
        ? 'masjid-swal-confirm-danger'
        : 'masjid-swal-confirm',
    },
  });
  return result.isConfirmed;
}
