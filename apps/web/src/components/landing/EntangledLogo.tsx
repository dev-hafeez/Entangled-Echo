import React from 'react';

interface LogoProps {
  className?: string;
  size?: number;
  color?: string;
}

export function EntangledMark({ className = '', size = 28, color = 'currentColor' }: LogoProps) {
  return (
    <svg
      width={size * 2}
      height={size * 2}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Two horizontal parallel bars */}
      <path
        d="M 10 44 Q 50 43 90 44"
        stroke={color}
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d="M 10 58 Q 50 57 90 58"
        stroke={color}
        strokeWidth="6.5"
        strokeLinecap="round"
      />

      {/* Two curved vertical crescents concave toward each other */}
      <path
        d="M 28 14 C 44 32 44 68 28 86"
        stroke={color}
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d="M 72 14 C 56 32 56 68 72 86"
        stroke={color}
        strokeWidth="6.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function EntangledLogo({
  className = '',
  markSize = 24,
  textSize = 'text-xl',
  textColor = 'text-[#20372d]',
  markColor = '#20372d',
}: {
  className?: string;
  markSize?: number;
  textSize?: string;
  textColor?: string;
  markColor?: string;
}) {
  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      <EntangledMark size={markSize} color={markColor} />
    </div>
  );
}
