import { ArrowLeft } from 'lucide-react';
import { useGameStore } from '../../state/gameStore';

const BACKDROP_IMG = '/src/assets/images/khartoum_nile_backdrop_1796317060033.jpg';
const EMBLEM_IMG = '/src/assets/images/sudan_emblem_insignia_1796317059232.jpg';

export function SplashScreen() {
  const activePlayer = useGameStore((s) => s.activePlayer);
  const mySudanCharacter = useGameStore((s) => s.mySudanCharacter);
  const setScreen = useGameStore((s) => s.setScreen);

  const handleEnter = () => {
    setScreen(mySudanCharacter && activePlayer ? 'loading' : 'charSelect');
  };

  return (
    <div className="relative w-full h-full flex flex-col justify-between overflow-hidden bg-[#120f0c]">
      {/* Khartoum Nile Sunset Backdrop */}
      <img
        src={BACKDROP_IMG}
        alt="أفق الخرطوم وضفاف النيل عند الغروب"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0e0c0a] via-[#0e0c0a]/65 to-[#0e0c0a]/45" />

      {/* Top Minimal Header */}
      <header className="relative z-10 flex items-center justify-between px-6 sm:px-10 py-6">
        <span className="font-display text-lg font-bold tracking-wide text-[#f7f2ea] whitespace-nowrap">
          SUDAN LIFE RP
        </span>
        <span className="text-xs text-[#cbbda4] whitespace-nowrap">
          محاكاة حياة العالم المفتوح · الخرطوم
        </span>
      </header>

      {/* Center Hero Focus */}
      <main className="relative z-10 flex flex-col items-center text-center px-6 max-w-2xl mx-auto">
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-[#c88a36]/50 shadow-2xl mb-6 bg-[#1b1612]">
          <img
            src={EMBLEM_IMG}
            alt="شعار Sudan Life RP"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <h1 className="font-display text-4xl sm:text-6xl font-bold text-[#faf6ee] tracking-tight mb-4">
          Sudan Life RP
        </h1>

        <p className="text-base sm:text-lg text-[#d8cbb5] leading-relaxed max-w-xl mb-8">
          عِش تجربة العالم المفتوح في بيئة سودانية واقعية على ضفاف النيل — صمّم شخصيتك،
          استكشف المدينة، وتفاعل بحرية مع عالم متكامل.
        </p>

        <button
          type="button"
          onClick={handleEnter}
          className="min-h-[52px] px-8 py-3.5 rounded-xl bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] font-bold text-base flex items-center gap-3 shadow-xl transition-transform active:scale-[0.98] cursor-pointer"
        >
          <span>{mySudanCharacter && activePlayer ? 'دخول إلى الخرطوم' : 'ابدأ الآن'}</span>
          <ArrowLeft className="w-5 h-5" />
        </button>
      </main>

      {/* Clean Footer */}
      <footer className="relative z-10 px-6 sm:px-10 py-5 flex items-center justify-between text-xs text-[#9c907e]">
        <span>المرحلة الأولى: التأسيس ونظام الشخصيات والمحرك</span>
        <span className="font-mono-num">WebGL 3D · Rapier Physics</span>
      </footer>
    </div>
  );
}
