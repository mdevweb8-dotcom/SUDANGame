import { X, User, Award, Package, Car } from 'lucide-react';
import { useGameStore } from '../../state/gameStore';

export function ProfileScreen() {
  const activePlayer = useGameStore((s) => s.activePlayer);
  const screen = useGameStore((s) => s.screen);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  if (!activePlayer) return null;

  const handleClose = () => {
    setActiveModal(screen === 'playing' ? 'pause' : 'none');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#181410] border border-[#c88a36]/35 shadow-2xl overflow-hidden">
        <header className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h2 className="font-display text-lg font-bold text-[#faf6ee]">الملف الشخصي وبيانات اللاعب</h2>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[38px] min-w-[38px] rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#cbbda4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto custom-scroll p-6 space-y-6">
          {/* Identity Banner */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 pb-5 border-b border-white/10">
            <div className="w-20 h-20 rounded-xl overflow-hidden border border-[#c88a36]/50 bg-[#231d17] shrink-0 flex items-center justify-center">
              {activePlayer.character.portraitDataUrl ? (
                <img
                  src={activePlayer.character.portraitDataUrl}
                  alt={activePlayer.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-9 h-9 text-[#d69f4c]" />
              )}
            </div>
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-xl font-bold text-[#faf6ee]">
                  {activePlayer.displayName}
                </h3>
                <span className="text-xs font-mono-num text-[#d69f4c]">Lv.{activePlayer.level}</span>
              </div>
              <div className="text-xs text-[#b8ae9e] font-mono-num" dir="ltr">
                @{activePlayer.username} · ID: {activePlayer.playerId}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1.5 text-xs">
                <span className="rounded-md border border-emerald-500/40 bg-emerald-950/40 px-2 py-0.5 font-mono text-emerald-300">
                  الرقم الوطني: {activePlayer.nationalId || 'SDN-000000000'}
                </span>
                <span className="rounded-md border border-amber-500/40 bg-amber-950/40 px-2 py-0.5 font-mono text-amber-200">
                  بنك حسابي: {activePlayer.bankAccount ? `${activePlayer.bankAccount.accountNumber} (${activePlayer.bankAccount.balanceSdg.toLocaleString()} SDG)` : 'غير مفعل'}
                </span>
              </div>
              <div className="text-xs text-[#cbbda4] pt-1">
                تاريخ الإنشاء: {new Date(activePlayer.character.createdAt).toLocaleDateString('ar-EG')} ·
                عالم الخرطوم المفتوح
              </div>
            </div>
          </div>

          {/* Core Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-[#201a14] border border-white/10 p-3.5">
              <span className="text-[#9c907e] block mb-1">المال المتاح</span>
              <span className="font-mono-num text-base font-bold text-[#e8c474]">
                {activePlayer.money.toLocaleString()} جنيه
              </span>
            </div>
            <div className="rounded-xl bg-[#201a14] border border-white/10 p-3.5">
              <span className="text-[#9c907e] block mb-1">الدين</span>
              <span className="font-mono-num text-base font-bold text-red-300">
                {(activePlayer.debt ?? 18000).toLocaleString()} جنيه
              </span>
            </div>
            <div className="rounded-xl bg-[#201a14] border border-white/10 p-3.5">
              <span className="text-[#9c907e] block mb-1">الوظيفة</span>
              <span className="text-base font-bold text-[#f4efe6]">
                {activePlayer.jobTitle || 'عاطل'}
              </span>
            </div>
            <div className="rounded-xl bg-[#201a14] border border-white/10 p-3.5">
              <span className="text-[#9c907e] block mb-1">السكن</span>
              <span className="text-base font-bold text-[#f4efe6]">
                {activePlayer.housingTitle || 'منزل قديم'}
              </span>
            </div>
            <div className="rounded-xl bg-[#201a14] border border-white/10 p-3.5">
              <span className="text-[#9c907e] block mb-1">الخبرة (XP)</span>
              <span className="font-mono-num text-base font-bold text-[#f4efe6]">
                {activePlayer.xp} XP
              </span>
            </div>
            <div className="rounded-xl bg-[#201a14] border border-white/10 p-3.5">
              <span className="text-[#9c907e] block mb-1">الإنجازات واليوم</span>
              <span className="font-mono-num text-base font-bold text-[#f4efe6]">
                اليوم {activePlayer.dayNumber ?? 1} · {activePlayer.achievements.length}
              </span>
            </div>
          </div>

          {/* Inventory */}
          <div>
            <h4 className="text-xs font-bold text-[#e8c474] flex items-center gap-2 mb-2.5">
              <Package className="w-4 h-4" />
              <span>الحقيبة والمقتنيات ({activePlayer.inventory.length})</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activePlayer.inventory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#201a14] border border-white/10 px-3.5 py-2.5 flex items-center justify-between text-xs"
                >
                  <span className="text-[#f4efe6] font-medium">{item.nameAr}</span>
                  <span className="font-mono-num text-[#cbbda4]">x{item.quantity}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Owned Vehicles */}
          <div className="rounded-xl bg-[#201a14] border border-white/10 p-4">
            <h4 className="text-xs font-bold text-[#e8c474] flex items-center gap-2 mb-2">
              <Car className="w-4 h-4" />
              <span>المركبات المملوكة ({activePlayer.ownedVehicles.length})</span>
            </h4>
            {activePlayer.ownedVehicles.length === 0 ? (
              <p className="text-xs text-[#9c907e]">لا تملك مركبة بعد — يمكنك الشراء من معرض وكراج الخرطوم.</p>
            ) : (
              <div className="space-y-2">
                {activePlayer.ownedVehicles.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-lg bg-[#16120e] border border-white/10 px-3 py-2 text-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-[#f4efe6]">{v.modelNameAr}</div>
                      <div className="text-[11px] text-[#9c907e] font-mono-num">
                        {v.plateNumber} · وقود {Math.round(v.fuel)}% · حالة {Math.round(v.condition)}%
                      </div>
                    </div>
                    <span className="text-[11px] text-[#d69f4c]">
                      {v.storedInGarage ? 'في الكراج' : 'بالمدينة'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Achievements */}
          <div>
            <h4 className="text-xs font-bold text-[#e8c474] flex items-center gap-2 mb-2.5">
              <Award className="w-4 h-4" />
              <span>الإنجازات المفتوحة</span>
            </h4>
            <div className="space-y-2">
              {activePlayer.achievements.map((ach) => (
                <div
                  key={ach.id}
                  className="rounded-xl bg-[#201a14] border border-white/10 px-4 py-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#faf6ee]">{ach.titleAr}</div>
                    <div className="text-[#9c907e]">{ach.descriptionAr}</div>
                  </div>
                  <span className="font-mono-num text-[11px] text-[#cbbda4]">
                    {new Date(ach.unlockedAt).toLocaleDateString('ar-EG')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
