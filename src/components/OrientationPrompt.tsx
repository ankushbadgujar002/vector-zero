import React, { useEffect, useState } from 'react';
import { RotateCw, Smartphone } from 'lucide-react';

function isTouchCapable(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches
  );
}

function shouldShowPortraitWarning(): boolean {
  if (typeof window === 'undefined') return false;
  const isPortrait = window.innerHeight > window.innerWidth;
  return isPortrait && (isTouchCapable() || window.innerWidth < 768);
}

export const OrientationPrompt: React.FC = () => {
  const [portraitMobile, setPortraitMobile] = useState<boolean>(() => shouldShowPortraitWarning());
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const check = () => {
      const next = shouldShowPortraitWarning();
      setPortraitMobile(next);
      if (!next) {
        setDismissed(false);
      }
    };
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!portraitMobile || dismissed) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#090d13]/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-[#e6edf3]"
      role="dialog"
      aria-modal="true"
      aria-label="Rotate device to landscape"
    >
      <div className="hud-panel max-w-xs w-full p-6 flex flex-col items-center border border-amber-500/45">
        <div className="relative w-16 h-16 flex items-center justify-center mb-4">
          <Smartphone className="w-10 h-10 text-cyan-300 -rotate-90 transition-transform" />
          <RotateCw className="w-6 h-6 text-amber-400 absolute -top-0.5 -right-0.5 animate-spin [animation-duration:6s]" />
        </div>

        <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#f0f6fc]">
          Rotate to Landscape
        </h2>
        <p className="mt-2 text-xs font-sans text-[#9fb1c4] leading-relaxed">
          [VECTOR ZERO] uses dual horizontal thumbsticks and wide-sector visibility. Turn your device sideways for the best combat layout.
        </p>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="hud-button mt-5 h-10 px-4 text-xs text-slate-200 border-slate-500/60"
        >
          Continue Anyway
        </button>
      </div>
    </div>
  );
};
