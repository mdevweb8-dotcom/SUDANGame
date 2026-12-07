import { useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Fuel,
  Gauge,
  Lightbulb,
  LogOut,
  Volume2,
  Wrench,
} from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useGameStore } from '../../state/gameStore';
import { useViewportLayout } from './useViewportLayout';

interface DrivingHUDProps {
  engine: GameEngine | null;
}

/**
 * DrivingHUD:
 * Slim top-center floating telemetry bar + corner steering/pedals on touch devices,
 * guaranteeing zero overlap between instruments and driving pedals in portrait or landscape.
 */
export function DrivingHUD({ engine }: DrivingHUDProps) {
  const telemetry = useGameStore((s) => s.vehicleTelemetry);
  const nearbyPrompt = useGameStore((s) => s.nearbyPrompt);
  const dashboardVisible = useGameStore((s) => s.dashboardVisible);
  const toggleDashboardVisible = useGameStore((s) => s.toggleDashboardVisible);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const settings = useGameStore((s) => s.globalSettings);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const layout = useViewportLayout();
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  if (!telemetry) return null;

  const showTouchPedals = layout.isTouchDevice || settings.alwaysShowTouchControls;
  const scale = settings.touchControlsScale;

  const openNearbyService = () => {
    if (!nearbyPrompt) return;
    if (nearbyPrompt.type === 'fuel_pump') setActiveModal('fuelStation');
    else if (nearbyPrompt.type === 'repair_bay') setActiveModal('repairShop');
    else if (nearbyPrompt.type === 'garage_terminal') setActiveModal('garage');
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

  const steerSize = layout.isCompactHeight ? 'w-[50px] h-[50px]' : 'w-14 h-14';
  const pedalHeight = layout.isCompactHeight ? 'h-16' : 'h-20';
  const secPedalHeight = layout.isCompactHeight ? 'h-12' : 'h-16';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between select-none"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
        paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
      }}
    >
      {/* Touch camera orbit layer in center screen when touch pedals active */}
      {showTouchPedals && (
        <div
          className="pointer-events-auto fixed top-20 inset-x-0 bottom-28 z-0 touch-none"
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookEnd}
          onPointerCancel={handleLookEnd}
        />
      )}

      {/* Slim Top-Center Vehicle Telemetry Strip */}
      {dashboardVisible && (
        <div
          className={`relative z-10 flex flex-col items-center gap-1.5 ${
            !layout.isLandscape && layout.isSmallScreen ? 'mt-14' : ''
          }`}
        >
          <div className="pointer-events-auto max-w-[92vw] sm:max-w-[calc(100vw-16rem)] rounded-2xl bg-[#14110e]/92 border border-[#c88a36]/40 px-3 py-1.5 shadow-xl flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            {/* Speed + Gear */}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#c88a36]/20 border border-[#c88a36]/50 flex items-center justify-center font-mono-num text-xs font-bold text-[#e8c474]">
                {telemetry.gear}
              </div>
              <div>
                <div className="flex items-baseline gap-1 font-mono-num">
                  <span className="text-base sm:text-lg font-bold text-[#faf6ee] leading-none">
                    {telemetry.speedKmh}
                  </span>
                  <span className="text-[9px] text-[#9c907e]">KM/H</span>
                </div>
                <div className="text-[10px] text-[#cbbda4] truncate max-w-[110px]">
                  {telemetry.nameAr}
                  {telemetry.seatRole === 'passenger' ? ' (راكب)' : ''}
                </div>
              </div>
            </div>

            <div className="h-6 w-px bg-white/10 hidden sm:block" />

            {/* Compact Fuel & Condition Bars */}
            <div className="flex items-center gap-2.5 text-[10px]">
              {!telemetry.isBicycle && (
                <div className="w-16">
                  <div className="flex items-center justify-between text-[#b8ae9e] mb-0.5">
                    <Fuel className="w-2.5 h-2.5 text-[#d69f4c]" />
                    <span className="font-mono-num">{telemetry.fuelPercent}%</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        telemetry.fuelPercent < 20 ? 'bg-red-500' : 'bg-[#d69f4c]'
                      }`}
                      style={{ width: `${telemetry.fuelPercent}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="w-16">
                <div className="flex items-center justify-between text-[#b8ae9e] mb-0.5">
                  <Gauge className="w-2.5 h-2.5 text-emerald-400" />
                  <span className="font-mono-num">{telemetry.conditionPercent}%</span>
                </div>
                <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      telemetry.conditionPercent < 35 ? 'bg-red-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${telemetry.conditionPercent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Quick Vehicle Actions */}
            <div className="flex items-center gap-1">
              {telemetry.seatRole === 'passenger' && (
                <button
                  type="button"
                  onClick={() => engine?.switchToDriverSeat()}
                  className="min-h-[38px] px-2.5 rounded-lg bg-[#c88a36] hover:bg-[#b57928] text-[11px] font-bold text-[#14110e] cursor-pointer whitespace-nowrap"
                >
                  انتقل للقيادة
                </button>
              )}
              <button
                type="button"
                onClick={() => engine?.toggleVehicleHeadlights()}
                title="المصابيح الأمامية (H)"
                aria-label="المصابيح الأمامية"
                className={`min-h-[38px] min-w-[38px] rounded-lg border flex items-center justify-center cursor-pointer ${
                  telemetry.headlightsOn
                    ? 'bg-[#c88a36] text-[#14110e] border-[#ffe2ad]'
                    : 'bg-[#211b15] text-[#f4efe6] border-white/15'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => engine?.honkHorn()}
                title="البوري (G)"
                aria-label="البوري"
                className="min-h-[38px] min-w-[38px] rounded-lg bg-[#211b15] hover:bg-[#2c241b] border border-white/15 text-[#f4efe6] flex items-center justify-center cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => engine?.toggleCamera()}
                title="تبديل الكاميرا (V)"
                className="min-h-[38px] px-2 rounded-lg bg-[#211b15] hover:bg-[#2c241b] border border-white/15 text-[11px] font-bold text-[#f4efe6] flex items-center gap-1 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#d69f4c]" />
                <span>{cameraMode === 'first_person' ? '1P' : '3P'}</span>
              </button>
              <button
                type="button"
                onClick={() => engine?.exitCurrentVehicle()}
                title="نزول من المركبة (E)"
                className="min-h-[38px] px-2.5 rounded-lg bg-red-950/85 hover:bg-red-900 border border-red-500/40 text-[11px] font-bold text-red-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>نزول</span>
              </button>
              <button
                type="button"
                onClick={() => toggleDashboardVisible()}
                title="إخفاء / إظهار لوحة القيادة"
                className="min-h-[38px] px-2.5 rounded-lg bg-[#211b15] hover:bg-[#2c241b] border border-white/15 text-[11px] font-bold text-[#f4efe6] cursor-pointer whitespace-nowrap"
              >
                {dashboardVisible ? 'إخفاء العدادات' : 'إظهار العدادات'}
              </button>
            </div>
          </div>

          {/* Nearby Service Bay Trigger (Fuel / Repair / Garage) */}
          {nearbyPrompt && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                openNearbyService();
              }}
              className="pointer-events-auto flex items-center gap-2 rounded-xl bg-[#14110e]/95 hover:bg-[#231c15] border border-[#c88a36] px-3.5 py-2 text-xs font-bold text-[#faf6ee] shadow-xl cursor-pointer"
            >
              {nearbyPrompt.type === 'fuel_pump' ? (
                <Fuel className="w-4 h-4 text-[#e8c474]" />
              ) : (
                <Wrench className="w-4 h-4 text-[#e8c474]" />
              )}
              <span>
                {nearbyPrompt.actionLabelAr} — {nearbyPrompt.labelAr}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Bottom Corner Touch Controls (Zero overlap with top telemetry strip) */}
      <div className="relative z-10 flex items-end justify-between gap-3">
        {showTouchPedals ? (
          <div
            dir="ltr"
            className="pointer-events-auto flex items-center gap-2"
            style={{
              opacity: settings.touchControlsOpacity,
              transform: `scale(${scale})`,
              transformOrigin: 'bottom left',
            }}
          >
            <button
              type="button"
              aria-label="انعطاف يسار"
              onPointerDown={(e) => {
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                engine?.input.setTouchDrivingInput({ steerLeft: true });
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                engine?.input.setTouchDrivingInput({ steerLeft: false });
              }}
              onPointerCancel={() => engine?.input.setTouchDrivingInput({ steerLeft: false })}
              className={`${steerSize} rounded-2xl bg-[#14110e]/85 active:bg-[#c88a36] active:text-[#14110e] border border-white/25 text-[#f4efe6] flex items-center justify-center shadow-lg touch-none select-none cursor-pointer`}
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              aria-label="انعطاف يمين"
              onPointerDown={(e) => {
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                engine?.input.setTouchDrivingInput({ steerRight: true });
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                engine?.input.setTouchDrivingInput({ steerRight: false });
              }}
              onPointerCancel={() => engine?.input.setTouchDrivingInput({ steerRight: false })}
              className={`${steerSize} rounded-2xl bg-[#14110e]/85 active:bg-[#c88a36] active:text-[#14110e] border border-white/25 text-[#f4efe6] flex items-center justify-center shadow-lg touch-none select-none cursor-pointer`}
            >
              <ArrowRight className="w-6 h-6" />
            </button>
          </div>
        ) : (
          <div />
        )}

        {showTouchPedals ? (
          <div
            dir="ltr"
            className="pointer-events-auto flex items-end gap-2"
            style={{
              opacity: settings.touchControlsOpacity,
              transform: `scale(${scale})`,
              transformOrigin: 'bottom right',
            }}
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                engine?.input.setTouchDrivingInput({ reverse: true });
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                engine?.input.setTouchDrivingInput({ reverse: false });
              }}
              onPointerCancel={() => engine?.input.setTouchDrivingInput({ reverse: false })}
              className={`w-11 ${secPedalHeight} rounded-xl bg-[#14110e]/85 active:bg-red-700 border border-white/25 text-xs font-bold text-[#f4efe6] flex items-center justify-center touch-none select-none cursor-pointer`}
            >
              R
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                engine?.input.setTouchDrivingInput({ brake: 1 });
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                engine?.input.setTouchDrivingInput({ brake: 0 });
              }}
              onPointerCancel={() => engine?.input.setTouchDrivingInput({ brake: 0 })}
              className={`w-12 ${secPedalHeight} rounded-xl bg-red-950/85 active:bg-red-600 border border-red-400/40 text-[11px] font-bold text-red-100 flex items-center justify-center touch-none select-none cursor-pointer`}
            >
              فرملة
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                engine?.input.setTouchDrivingInput({ throttle: 1 });
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                engine?.input.setTouchDrivingInput({ throttle: 0 });
              }}
              onPointerCancel={() => engine?.input.setTouchDrivingInput({ throttle: 0 })}
              className={`w-14 ${pedalHeight} rounded-2xl bg-[#c88a36]/90 active:bg-[#e2a44c] border-2 border-[#ffe2ad] text-xs font-bold text-[#14110e] flex items-center justify-center shadow-xl touch-none select-none cursor-pointer`}
            >
              دوسة
            </button>
          </div>
        ) : (
          <div />
        )}
      </div>
    </div>
  );
}
