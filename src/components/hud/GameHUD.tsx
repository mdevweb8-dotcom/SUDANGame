import { useEffect, useState } from 'react';
import {
  Backpack,
  Camera,
  Car,
  MessageSquare,
  Pause,
  Smartphone,
  UserPlus,
  X,
} from 'lucide-react';
import { SHOP_TASK_LABELS_AR, useGameStore } from '../../state/gameStore';
import { GameEngine } from '../../engine/core/GameEngine';
import { getVehicleSpec } from '../../data/vehicleCatalog';
import { formatGameClockAr } from '../../engine/world/NpcAiSystem';
import { FullscreenMapModal, MiniMapHUD } from './MiniMapHUD';
import { useViewportLayout } from './useViewportLayout';

interface GameHUDProps {
  engine: GameEngine | null;
}

export function GameHUD({ engine }: GameHUDProps) {
  const activePlayer = useGameStore((s) => s.activePlayer);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const nearbyPrompt = useGameStore((s) => s.nearbyPrompt);
  const dialogueToast = useGameStore((s) => s.dialogueToast);
  const performance = useGameStore((s) => s.performance);
  const showFps = useGameStore((s) => s.globalSettings.showFps);
  const alwaysShowTouchControls = useGameStore((s) => s.globalSettings.alwaysShowTouchControls);
  const vehicleTelemetry = useGameStore((s) => s.vehicleTelemetry);
  const activeModal = useGameStore((s) => s.activeModal);
  const stamina = useGameStore((s) => s.stamina);
  const hunger = useGameStore((s) => s.hunger);
  const thirst = useGameStore((s) => s.thirst);
  const dayNumber = useGameStore((s) => s.dayNumber);
  const gameTimeMinutes = useGameStore((s) => s.gameTimeMinutes);
  const heldKitchenItem = useGameStore((s) => s.heldKitchenItem);
  const shopWork = useGameStore((s) => s.shopWork);
  const unreadPhoneCount = useGameStore((s) => s.unreadPhoneCount);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const clearDialogueToast = useGameStore((s) => s.clearDialogueToast);

  const layout = useViewportLayout();
  const hasTouchControls = layout.isTouchDevice || alwaysShowTouchControls;
  const isShopWorker =
    activePlayer?.phoneData?.activeJobApp?.status === 'accepted' ||
    activePlayer?.jobTitle === 'عامل دكان';
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [vehicleMenuId, setVehicleMenuId] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal !== 'none' && fullMapOpen) {
      setFullMapOpen(false);
    }
  }, [activeModal, fullMapOpen]);

  useEffect(() => {
    if (
      vehicleTelemetry !== null ||
      activeModal !== 'none' ||
      !nearbyPrompt ||
      nearbyPrompt.type !== 'vehicle' ||
      nearbyPrompt.vehicleId !== vehicleMenuId
    ) {
      if (vehicleMenuId !== null) {
        setVehicleMenuId(null);
      }
    }
  }, [nearbyPrompt, vehicleMenuId, vehicleTelemetry, activeModal]);

  if (!activePlayer) return null;

  const releaseFocus = (btn?: HTMLElement | null) => {
    btn?.blur();
    engine?.input.focusCanvas();
  };

  const isVehiclePrompt = nearbyPrompt?.type === 'vehicle' && Boolean(nearbyPrompt.vehicleId);
  const nearbyVehicleId = isVehiclePrompt ? nearbyPrompt!.vehicleId! : null;
  const isVehicleMenuOpen = Boolean(nearbyVehicleId && vehicleMenuId === nearbyVehicleId);

  const resolvedVehicleCapabilities = (() => {
    if (!isVehiclePrompt || !nearbyVehicleId) {
      return {
        hasPassengerSeat: false,
      };
    }
    if (nearbyPrompt?.vehicleCapabilities) {
      return nearbyPrompt.vehicleCapabilities;
    }
    const entity = engine?.world.vehicles.controller.getVehicle(nearbyVehicleId);
    if (!entity) {
      return {
        hasPassengerSeat: false,
      };
    }
    const spec = getVehicleSpec(entity.spec.modelId);
    const hasPassengerSeat = spec.seats.some((s) => s.role === 'passenger');
    return { hasPassengerSeat };
  })();

  return (
    <>
      <div
        className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between"
        style={{
          paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
          paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
          paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
          paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        }}
      >
        {/* Minimal Top Row + Non-Overlapping Dialogue Toast */}
        <div className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            {/* Top-Start Cluster */}
            <div className="pointer-events-auto flex flex-col items-start gap-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={(e) => {
                  setActiveModal('pause');
                  releaseFocus(e.currentTarget);
                }}
                title="القائمة والإيقاف المؤقت (Esc)"
                className="min-h-[44px] px-3 sm:px-3.5 rounded-xl bg-[#c88a36] hover:bg-[#b57929] text-[#14110e] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer shadow-lg"
              >
                <Pause className="w-4 h-4 shrink-0" />
                <span>القائمة</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  setActiveModal('whatsapp');
                  releaseFocus(e.currentTarget);
                }}
                title="الهاتف وفرص العمل"
                aria-label="الهاتف"
                className="relative min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-[#142019] hover:bg-[#1c2e24] border border-emerald-500/45 text-[#e6f6ec] text-xs font-bold flex items-center gap-1.5 shadow-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="hidden sm:inline">الهاتف</span>
                {unreadPhoneCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-md bg-emerald-500 text-[#0c140f] text-[10px] font-mono-num font-bold flex items-center justify-center">
                    {unreadPhoneCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={(e) => {
                  setActiveModal('inventory');
                  releaseFocus(e.currentTarget);
                }}
                title="الحقيبة"
                aria-label="الحقيبة"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#14110e]/90 hover:bg-[#221c16] border border-[#c88a36]/40 text-[#f4efe6] flex items-center justify-center shadow-lg transition-colors cursor-pointer"
              >
                <Backpack className="w-4 h-4 text-[#d69f4c]" />
              </button>

              {!vehicleTelemetry && (
                <button
                  type="button"
                  onClick={(e) => {
                    engine?.toggleCamera();
                    releaseFocus(e.currentTarget);
                  }}
                  title="تبديل منظور الكاميرا (V)"
                  className="min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-[#14110e]/90 hover:bg-[#221c16] border border-white/15 text-xs font-bold text-[#f4efe6] flex items-center gap-1.5 shadow-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-[#d69f4c] shrink-0" />
                  <span>{cameraMode === 'first_person' ? '1P' : '3P'}</span>
                </button>
              )}
            </div>

              {/* Compact Status Strip: Clock, Money, Debt, Job, Energy/Hunger/Thirst */}
              <div className="pointer-events-none flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-[#14110e]/90 border border-[#c88a36]/30 px-2.5 py-1.5 text-[11px] text-[#f4efe6] shadow-lg w-full max-w-xl">
                <span className="font-mono-num font-bold text-[#e8c474]">
                  اليوم {dayNumber} · {formatGameClockAr(gameTimeMinutes)}
                </span>
                <span className="text-white/20">|</span>
                <span className="font-mono-num font-bold text-emerald-300">
                  {activePlayer.money.toLocaleString()} ج
                </span>
                <span className="hidden sm:inline font-mono-num text-red-300/90">
                  دين: {(activePlayer.debt ?? 18000).toLocaleString()} ج
                </span>
                <span className="hidden md:inline text-[#cbbda4]">
                  · {activePlayer.jobTitle || 'عاطل'}
                </span>
                <span className="text-white/20">|</span>
                <span className="font-mono-num text-sky-300">طاقة {stamina}%</span>
                <span className="font-mono-num text-amber-300">شبع {hunger}%</span>
                <span className="font-mono-num text-cyan-300">ارتواء {thirst}%</span>
                {heldKitchenItem !== 'none' && (
                  <span className="px-1.5 py-0.5 rounded bg-[#c88a36]/25 border border-[#c88a36]/45 text-[#f7dca5] font-bold">
                    بيدك:{' '}
                    {heldKitchenItem === 'milk'
                      ? 'لبن'
                      : heldKitchenItem === 'bread'
                      ? 'فطور'
                      : heldKitchenItem === 'tea_cup'
                      ? 'شاي باللبن'
                      : heldKitchenItem === 'broom'
                      ? 'مقشاشة'
                      : heldKitchenItem === 'shop_item'
                      ? 'صندوق بضائع'
                      : heldKitchenItem === 'shop_crate'
                      ? 'كرتونة تموين'
                      : 'كيس قمامة'}
                  </span>
                )}
              </div>

              {isShopWorker && !shopWork.dailySalaryClaimed && (
                <div className="pointer-events-none rounded-xl bg-emerald-950/90 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 shadow-md w-full max-w-xl leading-snug">
                  {SHOP_TASK_LABELS_AR[shopWork.activeTask]}
                </div>
              )}
            </div>

            {/* Top-End Cluster: Interactive MiniMap + Optional FPS */}
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <div className="pointer-events-auto">
                <MiniMapHUD engine={engine} onOpenFullMap={() => setFullMapOpen(true)} />
              </div>

              {showFps && (
                <div className="pointer-events-none rounded-lg bg-[#14110e]/88 border border-white/10 px-2.5 py-1 text-[10px] text-[#c9bfa8] font-mono-num">
                  {performance.fps} FPS
                </div>
              )}
            </div>
          </div>

          {/* Upper-Center Toast: flows directly underneath top HUD bar with zero overlap */}
          {!vehicleTelemetry && dialogueToast && (
            <div className="pointer-events-none self-center max-w-md w-[92vw] sm:w-full px-1">
              <div className="pointer-events-auto rounded-xl bg-[#16120f]/95 border border-[#c88a36]/55 px-3.5 py-2.5 shadow-2xl">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-bold text-[#e6b360] flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    {dialogueToast.speakerAr}
                  </span>
                  <button
                    type="button"
                    onClick={clearDialogueToast}
                    className="text-[11px] text-[#a59b8c] hover:text-white cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-[#f4efe6] leading-relaxed">
                  {dialogueToast.messageAr}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Contextual Interaction Prompt (On-foot, raised safely above touch controls on mobile) */}
        {!vehicleTelemetry && (
          <div
            className={`flex flex-col items-center gap-2 ${
              hasTouchControls
                ? layout.isCompactHeight
                  ? 'pb-[134px]'
                  : 'pb-[160px]'
                : layout.isCompactHeight
                ? 'pb-2'
                : 'pb-3 sm:pb-5'
            }`}
          >
            {/* Single Contextual Prompt Trigger OR Compact Vehicle Menu */}
            {nearbyPrompt && (
              <div className="pointer-events-auto flex flex-col items-center">
                {isVehiclePrompt && isVehicleMenuOpen && nearbyVehicleId ? (
                  <div
                    role="dialog"
                    aria-label={nearbyPrompt.labelAr}
                    className="w-[248px] max-w-[88vw] rounded-2xl bg-[#15110d]/96 border border-[#c88a36]/55 p-2.5 shadow-2xl space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 px-1.5 pb-1 border-b border-white/10">
                      <span className="text-xs font-bold text-[#f7dca5] truncate">
                        {nearbyPrompt.labelAr}
                      </span>
                      <button
                        type="button"
                        aria-label="إغلاق القائمة"
                        onClick={(e) => {
                          setVehicleMenuId(null);
                          releaseFocus(e.currentTarget);
                        }}
                        className="p-1 rounded-md text-[#b8ae9e] hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        engine?.enterVehicleById(nearbyVehicleId, 'driver');
                        setVehicleMenuId(null);
                        releaseFocus(e.currentTarget);
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#c88a36] hover:bg-[#b57a29] text-[#14110e] text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Car className="w-4 h-4 shrink-0" />
                      <span>قيادة المركبة</span>
                    </button>

                    {resolvedVehicleCapabilities.hasPassengerSeat && (
                      <button
                        type="button"
                        onClick={(e) => {
                          engine?.enterVehicleById(nearbyVehicleId, 'passenger');
                          setVehicleMenuId(null);
                          releaseFocus(e.currentTarget);
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#221c16] hover:bg-[#2e261e] border border-white/15 text-[#faf6ee] text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <UserPlus className="w-4 h-4 text-[#d69f4c] shrink-0" />
                        <span>ركوب كراكب</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        setVehicleMenuId(null);
                        releaseFocus(e.currentTarget);
                      }}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-[#cbbda4] text-xs font-medium cursor-pointer transition-colors"
                    >
                      إلغاء
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      if (isVehiclePrompt && nearbyVehicleId) {
                        setVehicleMenuId(nearbyVehicleId);
                      } else {
                        engine?.input.triggerInteract();
                      }
                      releaseFocus(e.currentTarget);
                    }}
                    className="min-h-[48px] flex items-center gap-2.5 rounded-xl bg-[#14110e]/95 hover:bg-[#211b15] border border-[#c88a36]/65 px-3.5 py-2 shadow-xl transition-transform active:scale-95 cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-md bg-[#c88a36] text-[#14110e] font-mono-num text-xs font-bold flex items-center justify-center shrink-0">
                      E
                    </span>
                    <div className="text-right">
                      <div className="text-xs font-bold text-[#f7f2ea] whitespace-nowrap">
                        {nearbyPrompt.actionLabelAr}
                      </div>
                      <div className="text-[11px] text-[#b8ae9e] whitespace-nowrap">
                        {nearbyPrompt.labelAr}
                      </div>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Dialogue toast while riding/driving */}
        {vehicleTelemetry && dialogueToast && (
          <div className="pointer-events-auto self-center max-w-md w-[90vw] sm:w-full rounded-xl bg-[#16120f]/95 border border-[#c88a36]/45 px-4 py-2.5 shadow-2xl mb-16">
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <span className="text-xs font-bold text-[#e6b360]">{dialogueToast.speakerAr}</span>
              <button
                type="button"
                onClick={clearDialogueToast}
                className="text-[11px] text-[#a59b8c] hover:text-white cursor-pointer"
              >
                إغلاق
              </button>
            </div>
            <p className="text-xs text-[#f4efe6] leading-relaxed">{dialogueToast.messageAr}</p>
          </div>
        )}
      </div>

      {fullMapOpen && activeModal === 'none' && (
        <FullscreenMapModal engine={engine} onClose={() => setFullMapOpen(false)} />
      )}
    </>
  );
}
