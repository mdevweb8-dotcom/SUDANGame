import React, { useState } from 'react';
import { useGameStore } from '../../state/gameStore';
import { SHOP_WORK_CONFIG } from '../../data/economyCatalog';

export const ShopSalaryModal: React.FC = () => {
  const {
    shopWork,
    activePlayer,
    claimDailySalary,
    payDebtInstallment,
    setActiveModal,
  } = useGameStore();

  const [claimError, setClaimError] = useState<string | null>(null);
  const [debtPaySuccessMsg, setDebtPaySuccessMsg] = useState<string | null>(null);

  const basePay = SHOP_WORK_CONFIG.baseDailySalarySdg;
  const trustBonus = shopWork.bossTrustScore >= 85 ? 250 : 0;
  const bonusTotal = shopWork.totalBonusSdg + trustBonus;
  const penaltyTotal = shopWork.totalPenaltySdg;
  const totalCalculated = Math.max(
    SHOP_WORK_CONFIG.minDailySalarySdg,
    basePay + bonusTotal - penaltyTotal
  );
  const currentDebt = activePlayer?.debt ?? 18000;
  const canClaimNow =
    shopWork.auditedRegister && !shopWork.shopLightsOn && !shopWork.shopDoorOpen;

  const handleClaim = () => {
    if (shopWork.dailySalaryClaimed) {
      setActiveModal('none');
      return;
    }
    const res = claimDailySalary();
    if (!res.ok) {
      setClaimError(res.errorAr ?? 'تعذر صرف اليومية الآن.');
    } else {
      setClaimError(null);
    }
  };

  const handlePayDebtInstantly = (amount: number) => {
    const res = payDebtInstallment(amount);
    if (res.ok) {
      setDebtPaySuccessMsg(
        `تم سداد ${amount.toLocaleString()} SDG بنجاح! المتبقي من الدين: ${res.remainingDebt.toLocaleString()} SDG.`
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 font-sans select-none pointer-events-auto">
      <div className="w-full max-w-lg bg-zinc-950 border border-amber-600/50 rounded-2xl shadow-2xl p-5 text-zinc-100 flex flex-col gap-4 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-sm font-bold text-amber-300">
              يومية
            </div>
            <div>
              <h2 className="text-lg font-bold text-amber-300">كشف يومية العمل والراتب</h2>
              <p className="text-xs text-zinc-400">بقالة وبرادات الحاج بابكر · السوق الشعبي</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Boss Statement */}
        <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-600/30 text-xs leading-relaxed text-emerald-200">
          <span className="font-bold text-emerald-300">الحاج بابكر: </span>
          {shopWork.bossTrustScore >= 85
            ? '«ما شاء الله عليك يا ابني، أمانتك وسرعتك ممتازة اليوم وتستاهل الزيادة والتقدير.»'
            : shopWork.bossTrustScore >= 70
            ? '«يعطيك العافية، التزمت بالمهام والدوام وبانتظار أداء أفضل غداً.»'
            : '«في ملاحظات وخصم على شغلك اليوم، بكرة ركز أكتر في الفواتير والحسابات.»'}
        </div>

        {/* Breakdown Items */}
        <div className="space-y-2 text-xs">
          <div className="flex justify-between items-center py-1.5 px-3 rounded-lg bg-zinc-900/80 border border-zinc-800/80">
            <span className="text-zinc-300">الأجر الأساسي لليومية</span>
            <span className="font-bold text-emerald-400">+{basePay.toLocaleString()} SDG</span>
          </div>

          {shopWork.evaluationLog.map((entry) => (
            <div
              key={entry.id}
              className={`flex justify-between items-center py-1.5 px-3 rounded-lg border ${
                entry.amountSdg >= 0
                  ? 'bg-zinc-900/80 border-zinc-800/80'
                  : 'bg-red-950/35 border-red-800/40'
              }`}
            >
              <span className="text-zinc-200">{entry.labelAr}</span>
              <span
                className={`font-bold font-mono-num ${
                  entry.amountSdg >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {entry.amountSdg >= 0 ? '+' : ''}
                {entry.amountSdg.toLocaleString()} SDG
              </span>
            </div>
          ))}

          {trustBonus > 0 && (
            <div className="flex justify-between items-center py-1.5 px-3 rounded-lg bg-amber-950/40 border border-amber-600/40 text-amber-200">
              <span>مكافأة ثقة الحاج بابكر العالية ({shopWork.bossTrustScore}%)</span>
              <span className="font-bold text-amber-300">+{trustBonus} SDG</span>
            </div>
          )}
        </div>

        {/* Total Earned Highlight */}
        <div className="p-3.5 rounded-xl bg-zinc-900 border border-emerald-500/40 flex justify-between items-center">
          <div>
            <div className="text-xs text-zinc-400">صافي اليومية المستحقة</div>
            <div className="text-xl font-black text-emerald-400 font-mono-num">
              {totalCalculated.toLocaleString()} SDG
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-zinc-400">درجة ثقة الحاج بابكر</div>
            <div className="text-sm font-bold text-amber-300 font-mono-num">
              {shopWork.bossTrustScore} / 100
            </div>
          </div>
        </div>

        {!canClaimNow && !shopWork.dailySalaryClaimed && (
          <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-600/40 text-xs text-amber-200">
            لصرف اليومية: تأكد أولاً من إتمام جرد الصندوق وإطفاء مفتاح الإنارة وإغلاق باب الدكان.
          </div>
        )}

        {claimError && (
          <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-600/45 text-xs text-red-200">
            {claimError}
          </div>
        )}

        {activePlayer?.bankAccount ? (
          <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-600/40 text-xs text-emerald-200 flex items-center justify-between">
            <span>سيتم إيداع الراتب تلقائياً في حسابك ببنك حسابي:</span>
            <span className="font-mono font-bold text-amber-300">{activePlayer.bankAccount.accountNumber}</span>
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-600/40 text-xs text-amber-200">
            ملاحظة: ليس لديك حساب في بنك حسابي؛ سيتم تسليم الراتب نقداً بيديك. يمكنك فتح حساب في فرع البنك.
          </div>
        )}

        {/* Debt Reminder & Quick Installment */}
        {currentDebt > 0 && (
          <div className="p-3 rounded-xl bg-red-950/30 border border-red-700/40 space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-red-300 font-semibold">الدين المستحق لعصام:</span>
              <span className="text-red-400 font-bold">{currentDebt.toLocaleString()} SDG</span>
            </div>
            {debtPaySuccessMsg && (
              <div className="text-[11px] text-emerald-300 font-medium">{debtPaySuccessMsg}</div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handlePayDebtInstantly(1000)}
                disabled={(activePlayer?.money ?? 0) < 1000}
                className="flex-1 py-1.5 text-xs font-bold rounded-lg bg-red-900/60 hover:bg-red-800 border border-red-700/50 text-white disabled:opacity-40 cursor-pointer"
              >
                سداد 1,000 SDG
              </button>
              <button
                type="button"
                onClick={() => handlePayDebtInstantly(2000)}
                disabled={(activePlayer?.money ?? 0) < 2000}
                className="flex-1 py-1.5 text-xs font-bold rounded-lg bg-red-900/60 hover:bg-red-800 border border-red-700/50 text-white disabled:opacity-40 cursor-pointer"
              >
                سداد 2,000 SDG
              </button>
            </div>
          </div>
        )}

        {/* Claim Buttons */}
        <div className="flex gap-2.5 pt-1">
          {!shopWork.dailySalaryClaimed ? (
            <button
              type="button"
              onClick={handleClaim}
              disabled={!canClaimNow}
              className="flex-1 py-2.5 text-sm font-bold rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white shadow-lg active:scale-95 transition-transform cursor-pointer"
            >
              استلام الراتب ({totalCalculated.toLocaleString()} SDG)
            </button>
          ) : (
            <div className="flex-1 py-2.5 text-sm font-bold rounded-xl bg-zinc-800 text-zinc-400 text-center border border-zinc-700">
              تم استلام راتب اليوم بالفعل
            </div>
          )}
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="px-4 py-2.5 text-sm font-semibold rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
