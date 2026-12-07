import { useState } from 'react';
import { LogIn, UserPlus, ArrowRight } from 'lucide-react';
import { SaveSystem } from '../../engine/save/SaveSystem';
import { useGameStore } from '../../state/gameStore';

const BACKDROP_IMG = '/src/assets/images/khartoum_nile_backdrop_1796317060033.jpg';
const EMBLEM_IMG = '/src/assets/images/sudan_emblem_insignia_1796317059232.jpg';

export function LoginScreen() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loginSuccess = useGameStore((s) => s.loginSuccess);
  const setScreen = useGameStore((s) => s.setScreen);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const result =
      mode === 'login'
        ? SaveSystem.loginAccount(username, password)
        : SaveSystem.registerAccount(username, password);

    if (!result.ok) {
      setError(result.errorAr);
      return;
    }
    loginSuccess(result.account.username);
  };

  return (
    <div className="relative w-full h-full flex items-center justify-center p-4 bg-[#100d0a] overflow-y-auto custom-scroll">
      <img
        src={BACKDROP_IMG}
        alt="خلفية الخرطوم"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-30"
      />
      <div className="absolute inset-0 bg-[#0e0c0a]/75" />

      <div className="relative z-10 w-full max-w-md rounded-2xl bg-[#181410] border border-[#c88a36]/30 p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <img
              src={EMBLEM_IMG}
              alt="شعار اللعبة"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-lg object-cover border border-[#c88a36]/40"
            />
            <div>
              <h1 className="font-display text-xl font-bold text-[#faf6ee]">Sudan Life RP</h1>
              <p className="text-xs text-[#b8ae9e]">بوابة الحسابات وحفظ التقدم</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setScreen('splash')}
            className="text-xs text-[#b8ae9e] hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع</span>
          </button>
        </div>

        {/* Segmented Mode Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#100d0a] border border-white/10 mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`min-h-[42px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-[#c88a36] text-[#14110e] font-bold'
                : 'text-[#b8ae9e] hover:text-white'
            }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`min-h-[42px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-[#c88a36] text-[#14110e] font-bold'
                : 'text-[#b8ae9e] hover:text-white'
            }`}
          >
            إنشاء حساب جديد
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#d8cbb5] mb-1.5">
              اسم المستخدم (عربي أو إنجليزي مع مسافات)
            </label>
            <input
              type="text"
              dir="auto"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="مثال: أحمد الخرطوم"
              autoComplete="username"
              className="w-full min-h-[46px] rounded-xl bg-[#100d0a] border border-white/15 focus:border-[#c88a36] outline-none px-4 text-sm text-white"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#d8cbb5] mb-1.5">
              كلمة المرور
            </label>
            <input
              type="password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className="w-full min-h-[46px] rounded-xl bg-[#100d0a] border border-white/15 focus:border-[#c88a36] outline-none px-4 text-sm text-white"
              required
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg bg-red-950/70 border border-red-500/40 px-3.5 py-2.5 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            <span>{mode === 'login' ? 'دخول إلى الحساب' : 'تسجيل الحساب والمتابعة'}</span>
          </button>
        </form>

        <p className="mt-5 text-[11px] text-[#9c907e] leading-relaxed text-center">
          يتم حفظ حساباتك وشخصياتك وبيانات اللعب محلياً بأمان في نظام الحفظ (SaveSystem).
        </p>
      </div>
    </div>
  );
}
