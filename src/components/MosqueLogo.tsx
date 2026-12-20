import React from 'react';

interface MosqueLogoProps {
  logoDataUrl?: string;
  alt?: string;
  className?: string;
}

export const MosqueLogo: React.FC<MosqueLogoProps> = ({
  logoDataUrl,
  alt = 'Logo Masjid Baitul Mahmud',
  className = 'w-12 h-12',
}) => {
  if (logoDataUrl) {
    return (
      <img
        src={logoDataUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        className={`${className} object-contain rounded-lg bg-white`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={alt}
      className={className}
    >
      {/* Octagonal Rub el Hizb inspired geometric frame */}
      <rect
        x="11"
        y="11"
        width="42"
        height="42"
        rx="4"
        fill="#0F5132"
        stroke="#D4AF37"
        strokeWidth="1.75"
      />
      <rect
        x="11"
        y="11"
        width="42"
        height="42"
        rx="4"
        transform="rotate(45 32 32)"
        fill="#0F5132"
        stroke="#D4AF37"
        strokeWidth="1.75"
      />
      {/* Inner circle */}
      <circle cx="32" cy="32" r="18" fill="#0B3D25" stroke="#EAB308" strokeWidth="1" />
      {/* Crescent above dome */}
      <path
        d="M32 15.5C30.4 16.5 30.2 18.7 31.6 19.7C30.3 19.5 29.5 18.3 29.8 17C30.1 15.8 31 15.3 32 15.5Z"
        fill="#FACC15"
      />
      {/* Mosque Dome */}
      <path
        d="M21 34C21 26.8 26 22 32 20.5C38 22 43 26.8 43 34H21Z"
        fill="#FAF9F5"
      />
      {/* Mosque Base & Mihrab Arch */}
      <rect x="19" y="34" width="26" height="10" rx="1" fill="#F5F5F4" />
      <path
        d="M28.5 44V38C28.5 36.1 30.1 34.5 32 34.5C33.9 34.5 35.5 36.1 35.5 38V44H28.5Z"
        fill="#0F5132"
      />
      {/* Side Minarets */}
      <rect x="17.5" y="29" width="2.5" height="15" fill="#E7E5E4" />
      <path d="M18.75 26L20.5 29H17L18.75 26Z" fill="#FACC15" />
      <rect x="44" y="29" width="2.5" height="15" fill="#E7E5E4" />
      <path d="M45.25 26L47 29H43.5L45.25 26Z" fill="#FACC15" />
    </svg>
  );
};
