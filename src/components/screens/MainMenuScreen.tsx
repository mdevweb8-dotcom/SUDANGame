import {
  Play,
  Users,
  UserPlus,
  Settings,
  User,
  LogOut,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { useGameStore } from '../../state/gameStore';

const BACKDROP_IMG = '/src/assets/images/khartoum_nile_backdrop_1796317060033.jpg';
const EMBLEM_IMG = '/src/assets/images/sudan_emblem_insignia_1796317059232.jpg';

export function MainMenuScreen() {
  const accountUsername = useGameStore((s) => s.accountUsername);
  const characters = useGameStore((s) => s.characters);
  const activePlayer = useGameStore((s) => s.activePlayer);
  const selectCharacterForPlay = useGameStore((s) => s.selectCharacterForPlay);
  const openMyCharacterEditor = useGameStore((s) => s.openMyCharacterEditor);
  const openNewCharacterCreator = useGameStore((s) => s.openNewCharacterCreator);
  const setScreen = useGameStore((s) => s.setScreen);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const logout = useGameStore((s) => s.logout);

  const primaryCharacter = activePlayer ?? characters[0] ?? null;

  const handlePlay = () => {
    if (primaryCharacter) {
      selectCharacterForPlay(primaryCharacter.playerId);
    } else {
      openNewCharacterCreator();
    }
  };

  const handleEditCurrentCharacter = () => {
    if (primaryCharacter) {
      if (!activePlayer) {
        useGameStore.setState({
          activePlayer: primaryCharacter,
          mySudanCharacter:
            primaryCharacter.character.poly ?? useGameStore.getState().mySudanCharacter,
        });
      }
      openMyCharacterEditor();
    } else {
      openNewCharacterCreator();
    }
  };

  return (
    <div className="relative w-full h-full flex flex-col justify-between bg-[#110e0b] overflow-y-auto custom-scroll">
      <img
        src={BACKDROP_IMG}
        alt="كورنيش الخرطوم"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-40"
      />
      <div className="absolute inset-0 bg-gradient-to-l from-[#0e0c0a] via-[#0e0c0a]/85 to-[#0e0c0a]/60" />

      {/* Top Bar Contract: 3 clean zones */}
      <header className="relative z-10 flex items-center justify-between gap-6 px-6 sm:px-10 py-5 border-b border-white/10">
        <span className="font-display text-lg font-bold text-[#faf6ee] whitespace-nowrap">
          Sudan Life RP
        </span>

        <div className="hidden sm:flex items-center gap-3 text-xs text-[#cbbda4]">
          <span>الحساب: @{accountUsername}</span>
          <span aria-hidden="true">·</span>
          <span>الشخصيات المحفوظة: {characters.length}</span>
        </div>

        <button
          type="button"
          onClick={logout}
          className="min-h-[40px] px-3.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#e7dec9] flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 text-[#d69f4c]" />
          <span>تسجيل الخروج</span>
        </button>
      </header>

      {/* Main Content Layout */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-6 sm:px-10 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Right Column: Primary Navigation Actions */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <img
                src={EMBLEM_IMG}
                alt="شعار Sudan Life RP"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-cover border border-[#c88a36]/50"
              />
              <span className="text-xs font-medium text-[#d69f4c] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                الخرطوم · كورنيش النيل وحي السوق
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#faf6ee] mb-2">
              القائمة الرئيسية
            </h1>
            <p className="text-sm text-[#c7baa3] leading-relaxed">
              اختر شخصيتك لدخول العالم المفتوح أو أنشئ شخصية جديدة بمجسم سوداني جاهز.
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handlePlay}
              className="w-full min-h-[56px] px-5 rounded-xl bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] font-bold text-base flex items-center justify-between shadow-xl transition-transform active:scale-[0.99] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Play className="w-5 h-5 fill-current" />
                <span>
                  {primaryCharacter
                    ? `دخول العالم (${primaryCharacter.displayName})`
                    : 'إنشاء أول شخصية والبدء'}
                </span>
              </span>
              <span className="text-xs opacity-80 whitespace-nowrap">ابدأ اللعب</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => openNewCharacterCreator()}
                className="min-h-[48px] px-4 rounded-xl bg-[#1a1511] hover:bg-[#241e18] border border-[#c88a36]/45 text-sm font-medium text-[#f4d18c] flex items-center gap-3 cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4 text-[#d69f4c] shrink-0" />
                <span>إنشاء شخصية جديدة</span>
              </button>

              <button
                type="button"
                onClick={handleEditCurrentCharacter}
                disabled={!primaryCharacter}
                className="min-h-[48px] px-4 rounded-xl bg-[#1a1511] hover:bg-[#241e18] disabled:opacity-45 disabled:cursor-not-allowed border border-white/15 text-sm font-medium text-[#f4efe6] flex items-center gap-3 cursor-pointer whitespace-nowrap"
              >
                <User className="w-4 h-4 text-[#d69f4c] shrink-0" />
                <span>تعديل شخصيتي</span>
              </button>

              <button
                type="button"
                onClick={() => setScreen('charSelect')}
                className="min-h-[48px] px-4 rounded-xl bg-[#1a1511] hover:bg-[#241e18] border border-white/15 text-sm font-medium text-[#f4efe6] flex items-center gap-3 cursor-pointer whitespace-nowrap"
              >
                <Users className="w-4 h-4 text-[#d69f4c] shrink-0" />
                <span>تغيير الشخصية</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (primaryCharacter && !activePlayer) {
                    useGameStore.setState({ activePlayer: primaryCharacter });
                  }
                  setActiveModal('profile');
                }}
                disabled={!primaryCharacter}
                className="min-h-[48px] px-4 rounded-xl bg-[#1a1511] hover:bg-[#241e18] disabled:opacity-45 disabled:cursor-not-allowed border border-white/15 text-sm font-medium text-[#f4efe6] flex items-center gap-3 cursor-pointer"
              >
                <User className="w-4 h-4 text-[#d69f4c]" />
                <span>الملف الشخصي</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('settings')}
                className="min-h-[48px] px-4 rounded-xl bg-[#1a1511] hover:bg-[#241e18] border border-white/15 text-sm font-medium text-[#f4efe6] flex items-center gap-3 cursor-pointer"
              >
                <Settings className="w-4 h-4 text-[#d69f4c]" />
                <span>الإعدادات</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('characterTest')}
                className="sm:col-span-2 min-h-[46px] px-4 rounded-xl bg-[#1a1511] hover:bg-[#241e18] border border-[#c88a36]/35 text-sm font-medium text-[#f4d18c] flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#d69f4c]" />
                <span>وضع فحص جودة الشخصيات ثلاثية الأبعاد</span>
              </button>
            </div>
          </div>
        </div>

        {/* Left Column: Active Character Card Summary */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl bg-[#181410]/95 border border-[#c88a36]/25 p-6 shadow-2xl">
            {primaryCharacter ? (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                <div className="w-24 h-24 rounded-xl overflow-hidden border border-[#c88a36]/40 bg-[#231d17] shrink-0 flex items-center justify-center">
                  {primaryCharacter.character.portraitDataUrl ? (
                    <img
                      src={primaryCharacter.character.portraitDataUrl}
                      alt={primaryCharacter.displayName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-10 h-10 text-[#c88a36]" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-bold text-[#faf6ee] truncate">
                      {primaryCharacter.displayName}
                    </h2>
                    <span className="text-xs font-mono-num text-[#d69f4c]">
                      Lv.{primaryCharacter.level}
                    </span>
                  </div>
                  <div className="text-xs text-[#b8ae9e] font-mono-num" dir="ltr">
                    @{primaryCharacter.username}
                  </div>
                  <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[#9c907e] block">الرصيد</span>
                      <span className="text-[#e8c474] font-bold font-mono-num">
                        {primaryCharacter.money.toLocaleString()} SDG
                      </span>
                    </div>
                    <div>
                      <span className="text-[#9c907e] block">منطقة اللعب</span>
                      <span className="text-[#f4efe6] font-medium">
                        عالم مفتوح — الخرطوم
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-6 space-y-3">
                <UserPlus className="w-10 h-10 text-[#d69f4c] mx-auto" />
                <h2 className="font-display text-lg font-bold text-[#faf6ee]">
                  لا توجد شخصية نشطة بعد
                </h2>
                <p className="text-xs text-[#b8ae9e] max-w-sm mx-auto leading-relaxed">
                  أنشئ شخصيتك الأولى عبر أداة تخصيص الشخصيات لاختيار المظهر والملابس السودانية والانطلاق في الخرطوم.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-10 px-6 sm:px-10 py-4 text-xs text-[#9c907e] flex items-center justify-between border-t border-white/5">
        <span>نظام الحفظ المحلي مفعل · جميع البيانات قابلة للاستكمال</span>
        <span>وضع اللعب: عالم مفتوح فردي (جاهز للمزامنة في الجزء الثاني)</span>
      </footer>
    </div>
  );
}
