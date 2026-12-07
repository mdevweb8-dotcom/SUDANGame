import {
  Play,
  Settings,
  User,
  Save,
  Home,
  Camera,
  Car,
  Edit3,
  Users,
  UserPlus,
  Backpack,
  Wifi,
  Smartphone,
} from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import { GameEngine } from '../../engine/core/GameEngine';

interface PauseMenuModalProps {
  engine: GameEngine | null;
}

export function PauseMenuModal({ engine }: PauseMenuModalProps) {
  const activePlayer = useGameStore((s) => s.activePlayer);
  const currentZoneAr = useGameStore((s) => s.currentZoneAr);
  const health = useGameStore((s) => s.health);
  const stamina = useGameStore((s) => s.stamina);
  const hunger = useGameStore((s) => s.hunger);
  const thirst = useGameStore((s) => s.thirst);
  const unreadPhoneCount = useGameStore((s) => s.unreadPhoneCount);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const saveCurrentProgress = useGameStore((s) => s.saveCurrentProgress);
  const openMyCharacterEditor = useGameStore((s) => s.openMyCharacterEditor);
  const openNewCharacterCreator = useGameStore((s) => s.openNewCharacterCreator);
  const openCharacterSwitchScreen = useGameStore((s) => s.openCharacterSwitchScreen);
  const cameraMode = useGameStore((s) => s.cameraMode);

  const handleSaveNow = () => {
    saveCurrentProgress(engine?.getPlayerTransform());
    useGameStore
      .getState()
      .showDialogueToast('نظام الحفظ', 'تم حفظ موقعك وبيانات شخصيتك بنجاح.');
    window.setTimeout(() => useGameStore.getState().clearDialogueToast(), 2500);
    setActiveModal('none');
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-sm rounded-2xl bg-[#181410] border border-[#c88a36]/35 p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto custom-scroll">
        <div className="text-center border-b border-white/10 pb-4">
          <h2 className="font-display text-xl font-bold text-[#faf6ee]">إيقاف مؤقت</h2>
          <p className="text-xs text-[#b8ae9e] mt-1">
            {activePlayer
              ? `${activePlayer.displayName} · ${currentZoneAr} · ${activePlayer.money.toLocaleString()} ج`
              : 'Sudan Life RP · الخرطوم'}
          </p>
          {activePlayer && (
            <>
              <div className="mt-1.5 flex items-center justify-center gap-2 text-[11px] text-[#cbbda4]">
                <span>الوظيفة: {activePlayer.jobTitle || 'عاطل'}</span>
                <span>·</span>
                <span>الدين: {(activePlayer.debt ?? 18000).toLocaleString()} ج</span>
              </div>
              <div className="mt-1.5 flex items-center justify-center gap-2.5 text-[11px] font-mono-num text-[#d7cbb7]">
                <span>الصحة {health}%</span>
                <span>·</span>
                <span>الطاقة {stamina}%</span>
                <span>·</span>
                <span>الشبع {hunger}%</span>
                <span>·</span>
                <span>الارتواء {thirst}%</span>
              </div>
            </>
          )}
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>متابعة اللعب</span>
          </button>

          <button
            type="button"
            onClick={() => {
              engine?.toggleCamera();
            }}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#221c16] hover:bg-[#2c241d] border border-white/10 text-sm text-[#f4efe6] flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Camera className="w-4 h-4 text-[#d69f4c]" />
              <span>تبديل الكاميرا</span>
            </span>
            <span className="text-xs text-[#cbbda4]">
              {cameraMode === 'third_person' ? 'منظور ثالث' : 'منظور أول'}
            </span>
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => openMyCharacterEditor(engine?.getPlayerTransform())}
              className="min-h-[44px] px-2 rounded-xl bg-[#221c16] hover:bg-[#2c241d] border border-[#c88a36]/40 text-[11px] font-bold text-[#f4d18c] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#d69f4c] shrink-0" />
              <span>تعديل</span>
            </button>

            <button
              type="button"
              onClick={() => openNewCharacterCreator(undefined, engine?.getPlayerTransform())}
              className="min-h-[44px] px-2 rounded-xl bg-[#221c16] hover:bg-[#2c241d] border border-[#c88a36]/40 text-[11px] font-bold text-[#f4d18c] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#d69f4c] shrink-0" />
              <span>جديدة</span>
            </button>

            <button
              type="button"
              onClick={() => openCharacterSwitchScreen(engine?.getPlayerTransform())}
              className="min-h-[44px] px-2 rounded-xl bg-[#221c16] hover:bg-[#2c241d] border border-white/15 text-[11px] font-bold text-[#f4efe6] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 text-[#d69f4c] shrink-0" />
              <span>تبديل</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveModal('whatsapp')}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#1d2b22] hover:bg-[#24362a] border border-emerald-500/35 text-sm text-emerald-100 flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Smartphone className="w-4 h-4 text-emerald-400" />
              <span>الهاتف (الفرص والرسائل)</span>
            </span>
            {unreadPhoneCount > 0 && (
              <span className="px-2 py-0.5 rounded bg-emerald-500 text-black text-[11px] font-bold font-mono-num">
                {unreadPhoneCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('inventory')}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#221c16] hover:bg-[#2c241d] border border-white/10 text-sm text-[#f4efe6] flex items-center gap-2.5 cursor-pointer"
          >
            <Backpack className="w-4 h-4 text-[#d69f4c]" />
            <span>الحقيبة والمقتنيات</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('multiplayer')}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#1f261e] hover:bg-[#273026] border border-emerald-500/35 text-sm text-emerald-200 flex items-center gap-2.5 cursor-pointer"
          >
            <Wifi className="w-4 h-4 text-emerald-400" />
            <span>اللعب الجماعي LAN والدردشة</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('garage')}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#221c16] hover:bg-[#2c241d] border border-white/10 text-sm text-[#f4efe6] flex items-center gap-2.5 cursor-pointer"
          >
            <Car className="w-4 h-4 text-[#d69f4c]" />
            <span>معرض وكراج المركبات</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('profile')}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#221c16] hover:bg-[#2c241d] border border-white/10 text-sm text-[#f4efe6] flex items-center gap-2.5 cursor-pointer"
          >
            <User className="w-4 h-4 text-[#d69f4c]" />
            <span>الملف الشخصي والبيانات</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('settings')}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#221c16] hover:bg-[#2c241d] border border-white/10 text-sm text-[#f4efe6] flex items-center gap-2.5 cursor-pointer"
          >
            <Settings className="w-4 h-4 text-[#d69f4c]" />
            <span>الإعدادات والأداء</span>
          </button>

          <button
            type="button"
            onClick={handleSaveNow}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#221c16] hover:bg-[#2c241d] border border-white/10 text-sm text-[#f4efe6] flex items-center gap-2.5 cursor-pointer"
          >
            <Save className="w-4 h-4 text-[#d69f4c]" />
            <span>حفظ التقدم الآن</span>
          </button>

          <div className="pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => setActiveModal('exitConfirm')}
              className="w-full min-h-[44px] px-4 rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-500/35 text-sm font-medium text-red-200 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>العودة للقائمة الرئيسية</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
