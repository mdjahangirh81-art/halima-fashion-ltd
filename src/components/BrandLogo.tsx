import { useState } from 'react';
import { COMPANY_INFO } from '../types/factory';

export const COMPANY_LOGO_SRC =
  '/assets/aistudio/2b5fe610-ec2b-11f1-90c9-1fe494f1edd6_9deb94f5.png';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  framed?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
};

export function BrandLogo({
  size = 'md',
  framed = true,
  className = '',
}: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`${SIZE_CLASSES[size]} shrink-0 overflow-hidden flex items-center justify-center ${
        framed
          ? 'bg-[#FAF8F4] rounded-lg p-0.5 border border-[#C9A45C]/40'
          : 'rounded-lg'
      } ${className}`}
    >
      {!imgError ? (
        <img
          src={COMPANY_LOGO_SRC}
          alt={`${COMPANY_INFO.name} Official Logo`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain"
        />
      ) : (
        <span className="font-display font-bold text-[#0B162C] text-lg leading-none">
          H
        </span>
      )}
    </div>
  );
}
