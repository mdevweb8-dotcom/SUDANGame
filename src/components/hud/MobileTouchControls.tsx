import { useEffect, useRef, useState } from 'react';
import { ArrowUp, PersonStanding, Zap } from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useGameStore } from '../../state/gameStore';
import { useViewportLayout } from './useViewportLayout';

interface MobileTouchControlsProps {
  engine: GameEngine | null;
}

/**
 * MobileTouchControls:
 * Renders ONLY on touch devices (or when explicitly enabled in Settings).
 * Left side: generous floating-origin movement thumbstick with outer-rim auto-sprint.
 * Right side: smooth camera drag area + 3 >=44px action buttons (جري، انحناء، قفز).
 */
export function MobileTouchControls({ engine }: MobileTouchControlsProps) {
  const settings = useGameStore((s) => s.globalSettings);
  const isInVehicle = useGameStore((s) => s.vehicleTelemetry !== null);
  const isModalOpen = useGameStore((s) => s.activeModal !== 'none');
  const layout = useViewportLayout();

  const [sprintActive, setSprintActive] = useState(false);
  const [crouchActive, setCrouchActive] = useState(false);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [dynamicRingOffset, setDynamicRingOffset] = useState({ x: 0, y: 0 });

  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (!engine) return;
    setSprintActive(engine.input.isSprintToggled());
    const unsubSprint = engine.input.onSprintChange((s) => setSprintActive(s));
    const unsubCrouch = engine.input.onCrouchChange((c) => setCrouchActive(c));
    return () => {
      unsubSprint();
      unsubCrouch();
    };
  }, [engine]);

  useEffect(() => {
    if (isInVehicle) {
      setCrouchActive(false);
      setSprintActive(false);
      engine?.input.setSprintToggled(false);
      engine?.input.resetCrouch();
      engine?.input.setVirtualJoystick(0, 0);
      setKnobOffset((prev) => (prev.x === 0 && prev.y === 0 ? prev : { x: 0, y: 0 }));
      setDynamicRingOffset((prev) => (prev.x === 0 && prev.y === 0 ? prev : { x: 0, y: 0 }));
    }
  }, [isInVehicle, engine]);

  useEffect(() => {
    if (isModalOpen) {
      joyPointerId.current = null;
      lookPointerId.current = null;
      setKnobOffset((prev) => (prev.x === 0 && prev.y === 0 ? prev : { x: 0, y: 0 }));
      setDynamicRingOffset((prev) => (prev.x === 0 && prev.y === 0 ? prev : { x: 0, y: 0 }));
      engine?.input.setVirtualJoystick(0, 0);
    }
  }, [isModalOpen, engine]);

  if (isInVehicle || isModalOpen) {
    return null;
  }

  if (!layout.isTouchDevice && !settings.alwaysShowTouchControls) {
    return null;
  }

  const scale = settings.touchControlsScale;
  const opacity = settings.touchControlsOpacity;
  const joyDiameter = (layout.isCompactHeight ? 90 : 106) * scale;
  const knobDiameter = (layout.isCompactHeight ? 38 : 44) * scale;
  const maxRadius = (joyDiameter - knobDiameter) * 0.5 + 10 * scale;
  const zoneSize = joyDiameter + 34;

  const updateJoystickFromPoint = (clientX: number, clientY: number) => {
    const dx = clientX - joyOrigin.current.x;
    const dy = clientY - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnobOffset({ x: kx, y: ky });

    const normX = kx / maxRadius;
    const normY = -ky / maxRadius;
    engine?.input.setVirtualJoystick(normX, normY);
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== null) return;
    joyPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const restX = rect.left + rect.width * 0.5;
    const restY = rect.top + rect.height * 0.5;
    // Allow dynamic origin within 26px of rest center so thumb always lands comfortably
    const rawOffX = Math.max(-26, Math.min(26, e.clientX - restX));
    const rawOffY = Math.max(-26, Math.min(26, e.clientY - restY));
    joyOrigin.current = { x: restX + rawOffX, y: restY + rawOffY };
    setDynamicRingOffset({ x: rawOffX, y: rawOffY });
    setKnobOffset({ x: 0, y: 0 });
    engine?.input.setVirtualJoystick(0, 0);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== e.pointerId) return;
    updateJoystickFromPoint(e.clientX, e.clientY);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setKnobOffset({ x: 0, y: 0 });
    setDynamicRingOffset({ x: 0, y: 0 });
    engine?.input.setVirtualJoystick(0, 0);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    engine?.input.addTouchLookDelta(dx * 1.45, dy * 1.45);
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const actionSize = layout.isCompactHeight ? 'w-11 h-11' : 'w-12 h-12';
  const jumpSize = layout.isCompactHeight ? 'w-[54px] h-[54px]' : 'w-14 h-14';
  const isSprintHighlighted = sprintActive;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none"
      style={{ opacity }}
    >
      {/* Dedicated Right-Half Camera Touch Orbit Zone */}
      <div
        className="pointer-events-auto absolute top-14 right-0 bottom-0 left-[38%] touch-none select-none"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookEnd}
        onPointerCancel={handleLookEnd}
      />

      {/* Bottom-Left: Spacious Floating-Origin Thumbstick Zone */}
      <div
        dir="ltr"
        className="pointer-events-auto absolute flex items-center justify-center touch-none select-none"
        style={{
          left: 'max(0.35rem, env(safe-area-inset-left))',
          bottom: layout.isCompactHeight
            ? 'max(0.35rem, env(safe-area-inset-bottom))'
            : 'max(0.65rem, env(safe-area-inset-bottom))',
          width: `${zoneSize}px`,
          height: `${zoneSize}px`,
        }}
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyEnd}
        onPointerCancel={handleJoyEnd}
      >
        <div
          className={`flex items-center justify-center rounded-full border-2 bg-[#14110e]/55 pointer-events-none transition-colors ${
            sprintActive ? 'border-[#e6b360]' : 'border-[#f4efe6]/28'
          }`}
          style={{
            width: `${joyDiameter}px`,
            height: `${joyDiameter}px`,
            transform: `translate(${dynamicRingOffset.x}px, ${dynamicRingOffset.y}px)`,
          }}
        >
          <div
            className={`rounded-full border-2 shadow-lg pointer-events-none ${
              sprintActive
                ? 'bg-[#e6b360] border-[#fff7e6]'
                : 'bg-[#d69f4c]/92 border-[#fff7e6]/75'
            }`}
            style={{
              width: `${knobDiameter}px`,
              height: `${knobDiameter}px`,
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
          />
        </div>
      </div>

      {/* Bottom-Right: 3 Clean Action Buttons (جري، انحناء، قفز) */}
      <div
        dir="ltr"
        className="pointer-events-auto absolute flex items-end gap-2 touch-none select-none"
        style={{
          right: 'max(0.85rem, env(safe-area-inset-right))',
          bottom: layout.isCompactHeight
            ? 'max(0.7rem, env(safe-area-inset-bottom))'
            : 'max(1.1rem, env(safe-area-inset-bottom))',
          transform: `scale(${scale})`,
          transformOrigin: 'bottom right',
        }}
      >
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            engine?.input.toggleCrouch();
            e.currentTarget.blur();
          }}
          aria-label="انحناء"
          className={`${actionSize} rounded-full border flex flex-col items-center justify-center text-[10px] font-medium touch-none cursor-pointer ${
            crouchActive
              ? 'bg-[#c88a36] text-[#14110e] border-[#ffe2ad]'
              : 'bg-[#14110e]/80 text-[#f4efe6] border-white/25'
          }`}
        >
          <PersonStanding className="w-4 h-4" />
          <span>انحناء</span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            const next = engine ? engine.input.toggleSprint() : !sprintActive;
            setSprintActive(next);
            e.currentTarget.blur();
          }}
          aria-label="جري"
          className={`${actionSize} rounded-full border flex flex-col items-center justify-center text-[10px] font-medium touch-none cursor-pointer ${
            isSprintHighlighted
              ? 'bg-[#c88a36] text-[#14110e] border-[#ffe2ad]'
              : 'bg-[#14110e]/80 text-[#f4efe6] border-white/25'
          }`}
        >
          <Zap className="w-4 h-4" />
          <span>جري</span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            engine?.input.triggerJump();
            e.currentTarget.blur();
          }}
          aria-label="قفز"
          className={`${jumpSize} rounded-full bg-[#1b1713]/88 active:bg-[#c88a36] active:text-[#14110e] border-2 border-[#d69f4c]/75 text-[#f4efe6] flex flex-col items-center justify-center text-[10px] font-bold shadow-lg touch-none cursor-pointer`}
        >
          <ArrowUp className="w-5 h-5" />
          <span>قفز</span>
        </button>
      </div>
    </div>
  );
}
