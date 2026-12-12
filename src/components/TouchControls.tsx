import React, { useRef, useState } from 'react';
import { Bomb, ChevronUp, Crosshair, PackageOpen, RefreshCw } from 'lucide-react';

export interface TouchInputCallbacks {
  onMoveStick: (moveX: number, thrust: boolean) => void;
  onAimStick: (angle: number | null, firing: boolean) => void;
  onGrenade: () => void;
  onSwap: () => void;
}

interface TouchControlsProps extends TouchInputCallbacks {
  grenades: number;
  canPickUp: boolean;
  hasSecondary: boolean;
}

const THRUST_THRESHOLD = -0.32;
const FIRE_DEADZONE = 0.34;

export const TouchControls: React.FC<TouchControlsProps> = ({
  onMoveStick,
  onAimStick,
  onGrenade,
  onSwap,
  grenades,
  canPickUp,
  hasSecondary,
}) => {
  const leftPointerId = useRef<number | null>(null);
  const rightPointerId = useRef<number | null>(null);
  const leftBaseRef = useRef<HTMLDivElement | null>(null);
  const rightBaseRef = useRef<HTMLDivElement | null>(null);

  const [leftKnob, setLeftKnob] = useState({ x: 0, y: 0, active: false, thrust: false });
  const [rightKnob, setRightKnob] = useState({ x: 0, y: 0, active: false, firing: false });

  const updateLeft = (clientX: number, clientY: number) => {
    const el = leftBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const radius = Math.max(34, rect.width * 0.4);
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, radius);
    const ang = Math.atan2(dy, dx);
    const kx = dist > 0.01 ? Math.cos(ang) * clamped : 0;
    const ky = dist > 0.01 ? Math.sin(ang) * clamped : 0;
    const nx = kx / radius;
    const ny = ky / radius;
    const moveX = Math.abs(nx) < 0.14 ? 0 : nx;
    const thrust = ny < THRUST_THRESHOLD;
    setLeftKnob({ x: kx, y: ky, active: true, thrust });
    onMoveStick(moveX, thrust);
  };

  const resetLeft = () => {
    leftPointerId.current = null;
    setLeftKnob({ x: 0, y: 0, active: false, thrust: false });
    onMoveStick(0, false);
  };

  const updateRight = (clientX: number, clientY: number) => {
    const el = rightBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const radius = Math.max(34, rect.width * 0.4);
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, radius);
    const ang = Math.atan2(dy, dx);
    const kx = dist > 0.01 ? Math.cos(ang) * clamped : 0;
    const ky = dist > 0.01 ? Math.sin(ang) * clamped : 0;
    const mag = clamped / radius;
    const firing = mag >= FIRE_DEADZONE;
    setRightKnob({ x: kx, y: ky, active: true, firing });
    onAimStick(mag >= 0.12 ? ang : null, firing);
  };

  const resetRight = () => {
    rightPointerId.current = null;
    setRightKnob({ x: 0, y: 0, active: false, firing: false });
    onAimStick(null, false);
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none touch-none safe-area-hud">
      {/* Left Movement & Thruster Stick */}
      <div className="absolute bottom-3 left-3 sm:bottom-5 sm:left-5 pointer-events-auto">
        <div
          ref={leftBaseRef}
          onPointerDown={(e) => {
            if (leftPointerId.current !== null) return;
            e.preventDefault();
            e.stopPropagation();
            leftPointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateLeft(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.pointerId !== leftPointerId.current) return;
            e.preventDefault();
            e.stopPropagation();
            updateLeft(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (e.pointerId !== leftPointerId.current) return;
            e.stopPropagation();
            resetLeft();
          }}
          onPointerCancel={(e) => {
            if (e.pointerId !== leftPointerId.current) return;
            resetLeft();
          }}
          aria-label="Move and jetpack thumbstick"
          className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border flex items-center justify-center transition-colors backdrop-blur-[2px] ${
            leftKnob.thrust
              ? 'bg-amber-600/18 border-amber-400/75 shadow-[0_0_16px_rgba(217,119,6,0.24)]'
              : 'bg-[#0d1117]/40 border-cyan-400/30'
          }`}
        >
          <div className="absolute inset-2 rounded-full border border-dashed border-slate-400/20 pointer-events-none" />
          <ChevronUp
            className={`absolute top-1 w-3.5 h-3.5 transition-colors ${
              leftKnob.thrust ? 'text-amber-400' : 'text-cyan-400/45'
            }`}
          />
          <span className="absolute bottom-1 text-[8px] sm:text-[9px] font-mono-num uppercase tracking-wider text-slate-400/75">
            THRUST
          </span>
          <div
            style={{ transform: `translate3d(${leftKnob.x}px, ${leftKnob.y}px, 0)` }}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border transition-colors ${
              leftKnob.thrust
                ? 'bg-amber-500/75 border-amber-200'
                : leftKnob.active
                ? 'bg-cyan-500/40 border-cyan-300'
                : 'bg-[#161b22]/65 border-slate-400/45'
            }`}
          />
        </div>
      </div>

      {/* Right Edge Tactical Action Buttons (Grenade & Swap / Pick Up) */}
      <div className="absolute right-4 bottom-[132px] sm:right-5 sm:bottom-[142px] flex flex-col gap-2 [@media(max-height:500px)]:right-[114px] [@media(max-height:500px)]:bottom-3 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:gap-1.5 pointer-events-auto">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onSwap();
          }}
          aria-label={canPickUp ? 'Pick up weapon' : 'Swap weapon'}
          className={`w-11 h-11 sm:w-12 sm:h-12 chamfer-sm border flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform backdrop-blur-[2px] ${
            canPickUp
              ? 'bg-amber-600/85 border-amber-300 text-[#0d1117]'
              : hasSecondary
              ? 'bg-[#0d1117]/50 border-cyan-400/40 text-cyan-100'
              : 'bg-[#0d1117]/38 border-slate-600/40 text-slate-400'
          }`}
        >
          {canPickUp ? <PackageOpen className="w-3.5 h-3.5" /> : <RefreshCw className="w-3.5 h-3.5" />}
          <span className="text-[8px] font-mono-num font-bold uppercase leading-none whitespace-nowrap">
            {canPickUp ? 'EQUIP' : 'SWAP'}
          </span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onGrenade();
          }}
          disabled={grenades <= 0}
          aria-label={`Throw grenade (${grenades} left)`}
          className="w-11 h-11 sm:w-12 sm:h-12 chamfer-sm border bg-[#0d1117]/50 border-amber-400/45 text-amber-200 disabled:opacity-35 flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform backdrop-blur-[2px]"
        >
          <div className="flex items-center gap-0.5">
            <Bomb className="w-3 h-3 text-amber-400" />
            <span className="font-mono-num text-[10px] font-bold">{grenades}</span>
          </div>
          <span className="text-[8px] font-mono-num font-bold uppercase leading-none whitespace-nowrap">
            FRAG
          </span>
        </button>
      </div>

      {/* Right Aim-and-Auto-Fire Stick */}
      <div className="absolute bottom-3 right-3 sm:bottom-5 sm:right-5 pointer-events-auto">
        <div
          ref={rightBaseRef}
          onPointerDown={(e) => {
            if (rightPointerId.current !== null) return;
            e.preventDefault();
            e.stopPropagation();
            rightPointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateRight(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.pointerId !== rightPointerId.current) return;
            e.preventDefault();
            e.stopPropagation();
            updateRight(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (e.pointerId !== rightPointerId.current) return;
            e.stopPropagation();
            resetRight();
          }}
          onPointerCancel={(e) => {
            if (e.pointerId !== rightPointerId.current) return;
            resetRight();
          }}
          aria-label="Aim and fire thumbstick"
          className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border flex items-center justify-center transition-colors backdrop-blur-[2px] ${
            rightKnob.firing
              ? 'bg-[#c53030]/22 border-[#ef4444]/75 shadow-[0_0_16px_rgba(197,48,48,0.25)]'
              : 'bg-[#0d1117]/40 border-cyan-400/30'
          }`}
        >
          <div className="absolute inset-2 rounded-full border border-dashed border-slate-400/20 pointer-events-none" />
          <span className="absolute bottom-1 text-[8px] sm:text-[9px] font-mono-num uppercase tracking-wider text-slate-400/75">
            {rightKnob.firing ? 'FIRING' : 'OPTICS'}
          </span>
          <div
            style={{ transform: `translate3d(${rightKnob.x}px, ${rightKnob.y}px, 0)` }}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-colors ${
              rightKnob.firing
                ? 'bg-[#c53030]/80 border-red-200 text-white'
                : rightKnob.active
                ? 'bg-cyan-500/40 border-cyan-300 text-white'
                : 'bg-[#161b22]/65 border-slate-400/45 text-cyan-300/70'
            }`}
          >
            <Crosshair className="w-4 h-4" />
          </div>
        </div>
      </div>
    </div>
  );
};
