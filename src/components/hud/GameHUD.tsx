import { memo, useCallback, useEffect, useMemo, useState } from 'react';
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

const FpsBadge = memo(function FpsBadge() {
  const showFps = useGameStore((s) => s.globalSettings.showFps);
  const fps = useGameStore((s) => (s.globalSettings.showFps ? s.performance.fps : 0));
  if (!showFps) return null;
  return (
    <div className="pointer-events-none rounded-lg bg-[#14110e]/88 border border-white/10 px-2.5 py-1 text-[10px] text-[#c9bfa8] font-mono-num">
      {fps} FPS
    </div>
  );
});

const PhoneButton = memo(function PhoneButton({
  onOpenPhone,
}: {
  onOpenPhone: (btn: HTMLElement | null) => void;
}) {
  const unreadPhoneCount = useGameStore((s) => s.unreadPhoneCount);
  return (
    <button
      type="button"
      onClick={(e) => onOpenPhone(e.currentTarget)}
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
  );
});

const CameraButton = memo(function CameraButton({
  onToggleCamera,
}: {
  onToggleCamera: (btn: HTMLElement | null) => void;
}) {
  const isInVehicle = useGameStore((s) => s.vehicleTelemetry !== null);
  const cameraMode = useGameStore((s) => s.cameraMode);
  if (isInVehicle) return null;
  return (
    <button
      type="button"
      onClick={(e) => onToggleCamera(e.currentTarget)}
      title="تبديل منظور الكاميرا (V)"
      className="min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-[#14110e]/90 hover:bg-[#221c16] border border-white/15 text-xs font-bold text-[#f4efe6] flex items-center gap-1.5 shadow-lg transition-colors whitespace-nowrap cursor-pointer"
    >
      <Camera className="w-4 h-4 text-[#d69f4c] shrink-0" />
      <span>{cameraMode === 'first_person' ? '1P' : '3P'}</span>
    </button>
  );
});

const StatusStrip = memo(function StatusStrip() {
  const money = useGameStore((s) => s.activePlayer?.money ?? 0);
  const debt = useGameStore((s) => s.activePlayer?.debt ?? 18000);
  const jobTitle = useGameStore((s) => s.activePlayer?.jobTitle || 'عاطل');
  const dayNumber = useGameStore((s) => s.dayNumber);
  const gameTimeMinutes = useGameStore((s) => s.gameTimeMinutes);
  const stamina = useGameStore((s) => s.stamina);
  const hunger = useGameStore((s) => s.hunger);
  const thirst = useGameStore((s) => s.thirst);
  const heldKitchenItem = useGameStore((s) => s.heldKitchenItem);

  return (
    <div className="pointer-events-none flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-[#14110e]/90 border border-[#c88a36]/30 px-2.5 py-1.5 text-[11px] text-[#f4efe6] shadow-lg w-full max-w-xl">
      <span className="font-mono-num font-bold text-[#e8c474]">
        اليوم {dayNumber} · {formatGameClockAr(gameTimeMinutes)}
      </span>
      <span className="text-white/20">|</span>
      <span className="font-mono-num font-bold text-emerald-300">
        {money.toLocaleString()} ج
      </span>
      <span className="hidden sm:inline font-mono-num text-red-300/90">
        دين: {debt.toLocaleString()} ج
      </span>
      <span className="hidden md:inline text-[#cbbda4]">
        · {jobTitle}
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
  );
});

const ShopTaskBanner = memo(function ShopTaskBanner() {
  const appStatus = useGameStore((s) => s.activePlayer?.phoneData?.activeJobApp?.status);
  const jobTitle = useGameStore((s) => s.activePlayer?.jobTitle);
  const dailySalaryClaimed = useGameStore((s) => s.shopWork.dailySalaryClaimed);
  const activeTask = useGameStore((s) => s.shopWork.activeTask);

  const isShopWorker = appStatus === 'accepted' || jobTitle === 'عامل دكان';
  if (!isShopWorker || dailySalaryClaimed) return null;

  return (
    <div className="pointer-events-none rounded-xl bg-emerald-950/90 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 shadow-md w-full max-w-xl leading-snug">
      {SHOP_TASK_LABELS_AR[activeTask]}
    </div>
  );
});

const DialogueToastBanner = memo(function DialogueToastBanner() {
  const isInVehicle = useGameStore((s) => s.vehicleTelemetry !== null);
  const dialogueToast = useGameStore((s) => s.dialogueToast);
  const clearDialogueToast = useGameStore((s) => s.clearDialogueToast);

  if (!dialogueToast) return null;

  if (isInVehicle) {
    return (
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
    );
  }

  return (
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
  );
});

const NearbyInteractPrompt = memo(function NearbyInteractPrompt({
  engine,
  releaseFocus,
}: {
  engine: GameEngine | null;
  releaseFocus: (btn?: HTMLElement | null) => void;
}) {
  const isInVehicle = useGameStore((s) => s.vehicleTelemetry !== null);
  const activeModal = useGameStore((s) => s.activeModal);
  const nearbyPrompt = useGameStore((s) => s.nearbyPrompt);
  const alwaysShowTouchControls = useGameStore((s) => s.globalSettings.alwaysShowTouchControls);
  const layout = useViewportLayout();
  const [vehicleMenuId, setVehicleMenuId] = useState<string | null>(null);

  useEffect(() => {
    if (
      isInVehicle ||
      activeModal !== 'none' ||
      !nearbyPrompt ||
      nearbyPrompt.type !== 'vehicle' ||
      nearbyPrompt.vehicleId !== vehicleMenuId
    ) {
      if (vehicleMenuId !== null) {
        setVehicleMenuId(null);
      }
    }
  }, [nearbyPrompt, vehicleMenuId, isInVehicle, activeModal]);

  const isVehiclePrompt = nearbyPrompt?.type === 'vehicle' && Boolean(nearbyPrompt.vehicleId);
  const nearbyVehicleId = isVehiclePrompt ? nearbyPrompt!.vehicleId! : null;
  const isVehicleMenuOpen = Boolean(nearbyVehicleId && vehicleMenuId === nearbyVehicleId);

  const resolvedVehicleCapabilities = useMemo(() => {
    if (!isVehiclePrompt || !nearbyVehicleId) {
      return { hasPassengerSeat: false };
    }
    if (nearbyPrompt?.vehicleCapabilities) {
      return nearbyPrompt.vehicleCapabilities;
    }
    const entity = engine?.world.vehicles.controller.getVehicle(nearbyVehicleId);
    if (!entity) {
      return { hasPassengerSeat: false };
    }
    const spec = getVehicleSpec(entity.spec.modelId);
    return { hasPassengerSeat: spec.seats.some((s) => s.role === 'passenger') };
  }, [engine, isVehiclePrompt, nearbyVehicleId, nearbyPrompt]);

  if (isInVehicle) return null;
  const hasTouchControls = layout.isTouchDevice || alwaysShowTouchControls;

  return (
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
  );
});

export function GameHUD({ engine }: GameHUDProps) {
  const hasActivePlayer = useGameStore((s) => s.activePlayer !== null);
  const isInVehicle = useGameStore((s) => s.vehicleTelemetry !== null);
  const activeModal = useGameStore((s) => s.activeModal);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const [fullMapOpen, setFullMapOpen] = useState(false);

  useEffect(() => {
    if (activeModal !== 'none' && fullMapOpen) {
      setFullMapOpen(false);
    }
  }, [activeModal, fullMapOpen]);

  const releaseFocus = useCallback(
    (btn?: HTMLElement | null) => {
      btn?.blur();
      engine?.input.focusCanvas();
    },
    [engine]
  );

  const handleOpenPause = useCallback(
    (btn: HTMLElement | null) => {
      setActiveModal('pause');
      releaseFocus(btn);
    },
    [setActiveModal, releaseFocus]
  );

  const handleOpenPhone = useCallback(
    (btn: HTMLElement | null) => {
      setActiveModal('whatsapp');
      releaseFocus(btn);
    },
    [setActiveModal, releaseFocus]
  );

  const handleOpenInventory = useCallback(
    (btn: HTMLElement | null) => {
      setActiveModal('inventory');
      releaseFocus(btn);
    },
    [setActiveModal, releaseFocus]
  );

  const handleToggleCamera = useCallback(
    (btn: HTMLElement | null) => {
      engine?.toggleCamera();
      releaseFocus(btn);
    },
    [engine, releaseFocus]
  );

  const handleOpenFullMap = useCallback(() => setFullMapOpen(true), []);
  const handleCloseFullMap = useCallback(() => setFullMapOpen(false), []);

  if (!hasActivePlayer) return null;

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
                  onClick={(e) => handleOpenPause(e.currentTarget)}
                  title="القائمة والإيقاف المؤقت (Esc)"
                  className="min-h-[44px] px-3 sm:px-3.5 rounded-xl bg-[#c88a36] hover:bg-[#b57929] text-[#14110e] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer shadow-lg"
                >
                  <Pause className="w-4 h-4 shrink-0" />
                  <span>القائمة</span>
                </button>

                <PhoneButton onOpenPhone={handleOpenPhone} />

                <button
                  type="button"
                  onClick={(e) => handleOpenInventory(e.currentTarget)}
                  title="الحقيبة"
                  aria-label="الحقيبة"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[#14110e]/90 hover:bg-[#221c16] border border-[#c88a36]/40 text-[#f4efe6] flex items-center justify-center shadow-lg transition-colors cursor-pointer"
                >
                  <Backpack className="w-4 h-4 text-[#d69f4c]" />
                </button>

                <CameraButton onToggleCamera={handleToggleCamera} />
              </div>

              <StatusStrip />
              <ShopTaskBanner />
            </div>

            {/* Top-End Cluster: Interactive MiniMap + Optional FPS */}
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <div className="pointer-events-auto">
                <MiniMapHUD engine={engine} onOpenFullMap={handleOpenFullMap} />
              </div>
              <FpsBadge />
            </div>
          </div>

          {!isInVehicle && <DialogueToastBanner />}
        </div>

        <NearbyInteractPrompt engine={engine} releaseFocus={releaseFocus} />

        {isInVehicle && <DialogueToastBanner />}
      </div>

      {fullMapOpen && activeModal === 'none' && (
        <FullscreenMapModal engine={engine} onClose={handleCloseFullMap} />
      )}
    </>
  );
}
