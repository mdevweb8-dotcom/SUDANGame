import React, { useState } from 'react';
import { useGameStore } from '../../state/gameStore';

export const DebtPaymentModal: React.FC = () => {
  const {
    activePlayer,
    payDebtInstallment,
    setActiveModal,
  } = useGameStore();

  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentDebt = activePlayer?.debt ?? 18000;
  const currentCash = activePlayer?.money ?? 340;

  const handlePay = (amount: number) => {
    setErrorMsg(null);
    const res = payDebtInstallment(amount);
    if (res.ok) {
      if (res.remainingDebt <= 0) {
        setFeedbackMsg('🎉 ما شاء الله عليك! سدّدت كامل الدين (18,000 SDG) وأصبحت حراً طليقاً بدون أي ديون!');
      } else {
        setFeedbackMsg(`دفعت ${amount.toLocaleString()} SDG كاش لعصام. المتبقي عليك الآن: ${res.remainingDebt.toLocaleString()} SDG.`);
      }
    } else {
      setErrorMsg(res.errorAr || 'تعذر السداد.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 font-sans select-none pointer-events-auto">
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-zinc-950 border border-red-700/50 rounded-2xl shadow-2xl p-5 text-zinc-100 flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-xl">
              ⚖️
            </div>
            <div>
              <h2 className="text-base font-bold text-red-300">عصام (الدائن)</h2>
              <p className="text-xs text-zinc-400">سداد الديون والالتزامات المالية</p>
            </div>
          </div>
          <button
            onClick={() => setActiveModal('none')}
            className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* Issam Dialogue */}
        <div className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 space-y-1.5 leading-relaxed">
          <div className="font-bold text-red-400">عصام:</div>
          <div className="italic text-zinc-200">
            {currentDebt > 0
              ? '"يا زول، القروش البيناتنا مسجلة في الدفتر... كل ما تجيب قسط بتخفف على نفسك وأنا صابر عليك طالما شغال وبتدفع أول بأول."'
              : '"بارك الله فيك يا أصيل، صفحتك بيضاء وما عليك ولا قرش واحد."'}
          </div>
        </div>

        {/* Debt Status Card */}
        <div className="p-3 rounded-xl bg-red-950/30 border border-red-600/30 flex justify-between items-center">
          <div>
            <div className="text-xs text-zinc-400">إجمالي الدين المتبقي</div>
            <div className="text-xl font-black text-red-400">
              {currentDebt.toLocaleString()} SDG
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-zinc-400">النقدية المتوفرة بيدك</div>
            <div className="text-sm font-bold text-emerald-400">
              {currentCash.toLocaleString()} SDG
            </div>
          </div>
        </div>

        {/* Messages */}
        {feedbackMsg && (
          <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-xs text-emerald-200 leading-relaxed">
            {feedbackMsg}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/50 text-xs text-red-200 leading-relaxed">
            {errorMsg}
          </div>
        )}

        {/* Payment Tiers */}
        {currentDebt > 0 ? (
          <div className="space-y-2 pt-1">
            <div className="text-xs font-semibold text-zinc-400">اختر قيمة القسط للسداد الآن:</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => handlePay(500)}
                disabled={currentCash < 500}
                className="py-2 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 disabled:opacity-40"
              >
                500 SDG (قسط خفيف)
              </button>
              <button
                onClick={() => handlePay(1000)}
                disabled={currentCash < 1000}
                className="py-2 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 disabled:opacity-40"
              >
                1,000 SDG (قسط عادي)
              </button>
              <button
                onClick={() => handlePay(3000)}
                disabled={currentCash < 3000}
                className="py-2 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 disabled:opacity-40"
              >
                3,000 SDG (يومية عمل)
              </button>
              <button
                onClick={() => handlePay(currentDebt)}
                disabled={currentCash < currentDebt}
                className="py-2 px-3 rounded-xl bg-emerald-900/50 hover:bg-emerald-800 border border-emerald-600/60 text-xs font-bold text-emerald-200 disabled:opacity-40"
              >
                سداد كامل الدين
              </button>
            </div>
          </div>
        ) : (
          <div className="py-2 text-center text-xs text-emerald-400 font-bold">
            تم سداد كامل الدين بنجاح!
          </div>
        )}

        {/* Footer Close */}
        <button
          onClick={() => setActiveModal('none')}
          className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 font-bold text-xs text-zinc-300 border border-zinc-700"
        >
          إغلاق
        </button>
      </div>
    </div>
  );
};
