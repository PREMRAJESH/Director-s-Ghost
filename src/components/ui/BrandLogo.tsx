import React from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * Geometric Director's Ghost emblem:
 * Precision cinema viewfinder brackets enclosing an angled clapper chevron
 * and amber aperture eye (reads cleanly from 16px favicon to hero scale).
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ size = 24, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    {/* Dark precision tile */}
    <rect width="36" height="36" rx="7" fill="#101014" />
    <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="6.25" stroke="#2D2D36" strokeWidth="1.25" />

    {/* Four viewfinder corner brackets */}
    <path
      d="M7.5 13V9.5C7.5 8.67 8.17 8 9 8H12.5"
      stroke="#F5F5F7"
      strokeOpacity="0.9"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <path
      d="M23.5 8H27C27.83 8 28.5 8.67 28.5 9.5V13"
      stroke="#F5F5F7"
      strokeOpacity="0.9"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <path
      d="M7.5 23V26.5C7.5 27.33 8.17 28 9 28H12.5"
      stroke="#F5F5F7"
      strokeOpacity="0.45"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <path
      d="M23.5 28H27C27.83 28 28.5 27.33 28.5 26.5V23"
      stroke="#F5F5F7"
      strokeOpacity="0.45"
      strokeWidth="1.7"
      strokeLinecap="round"
    />

    {/* Angled cinema clapper stripe across the top */}
    <path
      d="M10.5 14.2L25.5 11.4V14.7L10.5 17.5V14.2Z"
      fill="#E8A33D"
    />
    <path d="M13.5 13.65L16 13.18L14.3 16.78L11.8 17.25L13.5 13.65Z" fill="#101014" />
    <path d="M19.3 12.56L21.8 12.09L20.1 15.69L17.6 16.16L19.3 12.56Z" fill="#101014" />

    {/* Stylized ghost-aperture slate silhouette */}
    <path
      d="M11.5 19.2H24.5V23.8C24.5 24.9 23.6 25.8 22.5 25.8H13.5C12.4 25.8 11.5 24.9 11.5 23.8V19.2Z"
      fill="#F5F5F7"
      fillOpacity="0.95"
    />
    {/* Central amber lens pupil */}
    <circle cx="18" cy="22.5" r="2.1" fill="#101014" />
    <circle cx="18" cy="22.5" r="0.95" fill="#E8A33D" />
  </svg>
);

interface BrandLogoProps {
  markSize?: number;
  className?: string;
  wordmarkClassName?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  markSize = 26,
  className = '',
  wordmarkClassName = 'text-[15px] font-semibold tracking-[-0.02em] text-[#f5f5f7]',
}) => (
  <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
    <BrandMark size={markSize} className="shrink-0" />
    <span className={wordmarkClassName}>Director&apos;s Ghost</span>
  </span>
);
