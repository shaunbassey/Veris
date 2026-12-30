import React from 'react';

export const VERIS_LOGO_SRC = '/assets/aistudio/Gemini_Generated_Image_c4770de05770b0cb_5c5a296c.jpeg';

interface VerisLogoProps {
  /**
   * "lockup" renders the full V-mark + VERIS + tagline artwork cleanly framed.
   * "mark" renders only the folded V-checkmark mark without the embedded wordmark.
   * "horizontal" renders the cropped V-mark beside crisp display typography.
   */
  variant?: 'lockup' | 'mark' | 'horizontal';
  className?: string;
}

export const VerisLogo: React.FC<VerisLogoProps> = ({ variant = 'horizontal', className = '' }) => {
  if (variant === 'lockup') {
    return (
      <div
        className={`relative overflow-hidden select-none bg-white ${className || 'h-36 w-48'}`}
        aria-label="Veris — The Truth in Every Transaction"
      >
        <img
          src={VERIS_LOGO_SRC}
          alt="Veris — The Truth in Every Transaction"
          className="pointer-events-none absolute left-1/2 top-1/2 max-w-none mix-blend-multiply"
          style={{
            width: '185%',
            height: 'auto',
            transform: 'translate(-50%, -50%)',
            filter: 'brightness(1.04) contrast(1.08)',
          }}
        />
      </div>
    );
  }

  const markBox = (sizeClass: string) => (
    <div className={`relative shrink-0 overflow-hidden select-none bg-white ${sizeClass}`}>
      <img
        src={VERIS_LOGO_SRC}
        alt="Veris logo"
        className="pointer-events-none absolute left-1/2 top-1/2 max-w-none mix-blend-multiply"
        style={{
          width: '360%',
          height: 'auto',
          transform: 'translate(-51.5%, -38.5%)',
          filter: 'brightness(1.04) contrast(1.08)',
        }}
      />
    </div>
  );

  if (variant === 'mark') {
    return markBox(className || 'h-9 w-11');
  }

  return (
    <div className={`inline-flex items-center gap-1.5 select-none ${className}`}>
      {markBox('h-8 w-10')}
      <span className="font-display text-lg font-bold tracking-[0.06em] text-[#0B1F3A] whitespace-nowrap">
        VERIS
      </span>
    </div>
  );
};
