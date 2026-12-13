'use client';

import React from 'react';

interface ArunLogoProps {
  /** Show the "Arun" text wordmark next to or below the icon */
  showText?: boolean;
  /** Layout orientation for icon + text */
  layout?: 'horizontal' | 'stacked';
  /** Visual size preset */
  size?: 'sm' | 'md' | 'lg';
  /** Optional subtitle under the "Arun" wordmark */
  subtitle?: string;
  /** Use light text for dark backgrounds (e.g. dark sidebar) */
  inverted?: boolean;
  className?: string;
}

const ICON_SIZES: Record<NonNullable<ArunLogoProps['size']>, string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-lg',
  lg: 'h-14 w-14 rounded-2xl',
};

export function ArunLogo({
  showText = true,
  layout = 'horizontal',
  size = 'md',
  inverted = false,
  className = '',
}: ArunLogoProps) {
  if (!showText) {
    const iconSize = ICON_SIZES[size];
    return (
      <span
        className={`inline-flex items-center justify-center overflow-hidden bg-white p-0.5 shadow-xs ${
          inverted ? 'ring-1 ring-white/15' : 'ring-1 ring-slate-200/80'
        } ${iconSize} ${className}`}
      >
        <img
          src="/images/arun-icon.png"
          alt="Arun Enterprises HRMS"
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  if (layout === 'stacked') {
    return (
      <div className={`flex w-full flex-col items-center text-center ${className}`}>
        <div className="w-full overflow-hidden rounded-xl bg-white">
          <img
            src="/images/arun-logo.jpg"
            alt="Arun Enterprises HRMS — Human Resource Management System"
            className="h-auto w-full object-contain"
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex h-full w-full items-center overflow-hidden bg-white ${className}`}
    >
      <img
        src="/images/arun-logo.jpg"
        alt="Arun Enterprises HRMS"
        className="h-full w-full object-cover object-center"
      />
    </div>
  );
}
