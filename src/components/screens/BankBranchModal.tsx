import { useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useGameStore } from '../../state/gameStore';
import { SaveSystem } from '../../engine/save/SaveSystem';
import { formatGameClockAr } from '../../engine/world/NpcAiSystem';
import { BankBranchApplicationForm, KNOWN_BANK_ACCOUNTS } from '../../types/bank';

interface BankBranchModalProps {
  engine?: GameEngine | null;
  mode?: 'branch' | 'atm';
}

export function BankBranchModal({ engine, mode = 'branch' }: BankBranchModalProps) {
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const activePlayer = useGameStore((s) => s.activePlayer);
  const updateActivePlayer = useGameStore((s) => s.updateActivePlayer);
  const dayNumber = useGameStore((s) => s.dayNumber);
  const gameTimeMinutes = useGameStore((s) => s.gameTimeMinutes);

  const bankAccount = activePlayer?.bankAccount ?? null;
  const nationalId = activePlayer?.nationalId || 'SDN-000000000';
  const cashOnHand = activePlayer?.money ?? 0;

  // Tabs for branch: 'services' | 'transfer' | 'statement'
  const [activeTab, setActiveTab] = useState<'services' | 'transfer' | 'statement'>(
    mode === 'atm' ? 'services' : 'services'
  );

  // Application form state
  const [appForm, setAppForm] = useState<BankBranchApplicationForm>({
    fullName: activePlayer?.displayName || 'مواطن سوداني',
    nationalId: nationalId,
    jobTitle: activePlayer?.jobTitle || 'مواطن',
    residence: activePlayer?.housingTitle || 'الخرطوم — السودان',
    initialDepositSdg: 1000,
    agreedToTerms: false,
  });

  // Teller operations state
  const [depositAmount, setDepositAmount] = useState<string>('1000');
  const [withdrawAmount, setWithdrawAmount] = useState<string>('500');

  // Transfer state
  const [transferTarget, setTransferTarget] = useState<string>('HSB-1002003001');
  const [transferAmount, setTransferAmount] = useState<string>('500');
  const [transferNote, setTransferNote] = useState<string>('');

  // Status feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleClose = () => {
    setActiveModal('none');
  };

  const currentClockStr = formatGameClockAr(gameTimeMinutes);

  // Handle Account Opening Form Submission
  const handleOpenAccount = () => {
    if (!activePlayer) return;
    if (!appForm.agreedToTerms) {
      setFeedback({ type: 'error', msg: 'يرجى الموافقة على شروط واتفاقية الحساب المصرفي أولاً.' });
      return;
    }

    const initDep = Math.max(0, parseInt(String(appForm.initialDepositSdg), 10) || 0);
    if (initDep > cashOnHand) {
      setFeedback({
        type: 'error',
        msg: `المبلغ النقدي معك (${cashOnHand.toLocaleString()} SDG) أقل من مبلغ الإيداع الافتتاحي (${initDep.toLocaleString()} SDG).`,
      });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    const res = SaveSystem.openBankAccount(
      activePlayer.playerId,
      {
        ...appForm,
        nationalId: activePlayer.nationalId || nationalId,
        initialDepositSdg: initDep,
      },
      dayNumber,
      Math.floor(gameTimeMinutes)
    );

    setIsSubmitting(false);

    if (res.ok) {
      updateActivePlayer(() => res.updatedPlayer);
      engine?.audio?.playSuccessTone?.();
      setFeedback({
        type: 'success',
        msg: `تم فتح حسابك المصرفي بنجاح برقم [${res.account.accountNumber}]! مرحباً بك في بنك حسابي.`,
      });
    } else {
      engine?.audio?.playErrorTone?.();
      setFeedback({ type: 'error', msg: res.errorAr });
    }
  };

  // Handle Cash Deposit
  const handleDeposit = () => {
    if (!activePlayer || !bankAccount) return;
    const amount = parseInt(depositAmount, 10);
    if (isNaN(amount) || amount <= 0) {
      setFeedback({ type: 'error', msg: 'يرجى إدخال مبلغ صحيح للإيداع.' });
      return;
    }
    if (amount > cashOnHand) {
      setFeedback({ type: 'error', msg: 'المبلغ النقدي معك لا يكفي لهذا الإيداع.' });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    const res = SaveSystem.executeBankDeposit(
      activePlayer.playerId,
      amount,
      dayNumber,
      Math.floor(gameTimeMinutes)
    );

    setIsSubmitting(false);

    if (res.ok) {
      updateActivePlayer(() => res.updatedPlayer);
      engine?.audio?.playSuccessTone?.();
      setFeedback({
        type: 'success',
        msg: `تم إيداع ${amount.toLocaleString()} SDG بنجاح في حسابك. الرصيد الجديد: ${res.account.balanceSdg.toLocaleString()} SDG.`,
      });
    } else {
      engine?.audio?.playErrorTone?.();
      setFeedback({ type: 'error', msg: res.errorAr });
    }
  };

  // Handle Cash Withdrawal
  const handleWithdraw = () => {
    if (!activePlayer || !bankAccount) return;
    const amount = parseInt(withdrawAmount, 10);
    if (isNaN(amount) || amount <= 0) {
      setFeedback({ type: 'error', msg: 'يرجى إدخال مبلغ صحيح للسحب.' });
      return;
    }
    if (amount > bankAccount.balanceSdg) {
      setFeedback({
        type: 'error',
        msg: `رصيد حسابك (${bankAccount.balanceSdg.toLocaleString()} SDG) غير كافٍ. يمنع الرصيد السالب نهائياً.`,
      });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    const res = SaveSystem.executeBankWithdrawal(
      activePlayer.playerId,
      amount,
      dayNumber,
      Math.floor(gameTimeMinutes)
    );

    setIsSubmitting(false);

    if (res.ok) {
      updateActivePlayer(() => res.updatedPlayer);
      engine?.audio?.playSuccessTone?.();
      setFeedback({
        type: 'success',
        msg: `تم سحب ${amount.toLocaleString()} SDG نقداً بنجاح. الرصيد المتبقي: ${res.account.balanceSdg.toLocaleString()} SDG.`,
      });
    } else {
      engine?.audio?.playErrorTone?.();
      setFeedback({ type: 'error', msg: res.errorAr });
    }
  };

  // Handle Bank Transfer
  const handleTransfer = () => {
    if (!activePlayer || !bankAccount) return;
    const amount = parseInt(transferAmount, 10);
    if (isNaN(amount) || amount <= 0) {
      setFeedback({ type: 'error', msg: 'يرجى إدخال مبلغ صحيح للتحويل.' });
      return;
    }
    if (amount > bankAccount.balanceSdg) {
      setFeedback({ type: 'error', msg: 'رصيدك غير كافٍ لإتمام عملية التحويل.' });
      return;
    }
    if (!transferTarget.trim()) {
      setFeedback({ type: 'error', msg: 'يرجى تحديد رقم الحساب المحوّل إليه.' });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    const res = SaveSystem.executeBankTransfer(
      activePlayer.playerId,
      transferTarget.trim(),
      amount,
      dayNumber,
      Math.floor(gameTimeMinutes),
      transferNote.trim() || undefined
    );

    setIsSubmitting(false);

    if (res.ok) {
      updateActivePlayer(() => res.updatedPlayer);
      engine?.audio?.playPhoneNotification?.();
      setFeedback({
        type: 'success',
        msg: `تم تحويل مبلغ ${amount.toLocaleString()} SDG إلى ${res.recipientNameAr} بنجاح!`,
      });
      setTransferNote('');
    } else {
      engine?.audio?.playErrorTone?.();
      setFeedback({ type: 'error', msg: res.errorAr });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm select-none" dir="rtl">
      <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-2 border-emerald-600/60 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Branch Top Banner */}
        <div className="flex items-center justify-between border-b border-emerald-700/50 bg-gradient-to-r from-emerald-950 via-emerald-900 to-slate-900 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/40 bg-emerald-800/80 shadow">
              <Building2 className="h-6 w-6 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold tracking-wide text-amber-200">
                  {mode === 'atm' ? 'صراف آلي — بنك حسابي 24/7' : 'بنك حسابي — فرع الخرطوم'}
                </h2>
                <span className="rounded-full bg-emerald-700/60 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                  فرع رسمي
                </span>
              </div>
              <p className="text-xs text-emerald-300/80">
                {mode === 'atm'
                  ? 'خدمات السحب والإيداع السريع على مدار الساعة'
                  : 'أحمد الصراف — موظف خدمة العملاء والصرافة | الوقت: ' + currentClockStr}
              </p>
            </div>
          </div>

          <button
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            title="إغلاق"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Feedback Alert Bar */}
        {feedback && (
          <div
            className={`flex items-center gap-2 px-5 py-2.5 text-sm font-medium ${
              feedback.type === 'success'
                ? 'bg-emerald-900/80 text-emerald-200 border-b border-emerald-700'
                : 'bg-rose-950/80 text-rose-200 border-b border-rose-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
            )}
            <span className="flex-1">{feedback.msg}</span>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {!bankAccount ? (
            /* ========================================================
               CASE A: PLAYER DOES NOT HAVE A BANK ACCOUNT YET
               OFFICIAL BRANCH APPLICATION WORKFLOW
               ======================================================== */
            <div className="space-y-5">
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="h-6 w-6 shrink-0 text-amber-400 mt-0.5" />
                  <div>
                    <h3 className="font-bold text-amber-200">طلب فتح حساب مصرفي رسمي</h3>
                    <p className="text-xs text-amber-300/80 leading-relaxed mt-1">
                      أهلاً بك يا <strong>{activePlayer?.displayName}</strong> في فرع بنك حسابي.
                      لبدء الاستفادة من الخدمات المصرفية، واستلام الرواتب، وإجراء التحويلات، وتفعيل تطبيق الهاتف،
                      يرجى مراجعة استمارة فتح الحساب أدناه وتأكيد طلبك لدى موظف الفرع.
                    </p>
                  </div>
                </div>
              </div>

              {/* Official Application Form */}
              <div className="space-y-4 rounded-xl border border-slate-700 bg-slate-800/60 p-4">
                <div className="flex items-center justify-between border-b border-slate-700 pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    استمارة فتح حساب جاري رقم [HSB-REQ]
                  </span>
                  <span className="flex items-center gap-1 text-xs text-slate-400">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                    تم التحقق من بطاقة الهوية
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-300">اسم صاحب الحساب بالكامل:</label>
                    <input
                      type="text"
                      disabled
                      value={activePlayer?.displayName || ''}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-slate-200"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-300">الرقم الوطني الافتراضي الفريد:</label>
                    <div className="flex items-center rounded-lg border border-emerald-600/50 bg-slate-900/90 px-3 py-2 text-sm font-mono text-emerald-300">
                      <span>{nationalId}</span>
                      <ShieldCheck className="mr-auto h-4 w-4 text-emerald-400" />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-300">المهنة / الصفة:</label>
                    <input
                      type="text"
                      disabled
                      value={activePlayer?.jobTitle || 'مواطن'}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-slate-300"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-300">محل الإقامة:</label>
                    <input
                      type="text"
                      disabled
                      value={activePlayer?.housingTitle || 'الخرطوم — السودان'}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-slate-300"
                    />
                  </div>
                </div>

                {/* Initial Deposit Option */}
                <div className="border-t border-slate-700/80 pt-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">
                      مبلغ الإيداع الافتتاحي (نقداً):
                    </label>
                    <span className="text-xs text-slate-400">
                      النقد المتوفر معك: <strong className="text-amber-300">{cashOnHand.toLocaleString()} SDG</strong>
                    </span>
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={cashOnHand}
                      value={appForm.initialDepositSdg}
                      onChange={(e) =>
                        setAppForm((prev) => ({
                          ...prev,
                          initialDepositSdg: Math.max(0, parseInt(e.target.value, 10) || 0),
                        }))
                      }
                      className="w-40 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm font-semibold text-amber-300 focus:border-amber-400 focus:outline-none"
                    />
                    <span className="text-xs text-slate-400">جنيه سوداني (SDG)</span>

                    <button
                      type="button"
                      onClick={() => setAppForm((p) => ({ ...p, initialDepositSdg: 0 }))}
                      className="rounded bg-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-600"
                    >
                      بدون إيداع
                    </button>
                    {cashOnHand >= 1000 && (
                      <button
                        type="button"
                        onClick={() => setAppForm((p) => ({ ...p, initialDepositSdg: 1000 }))}
                        className="rounded bg-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-600"
                      >
                        1,000 SDG
                      </button>
                    )}
                  </div>
                </div>

                {/* Terms Agreement Checkbox */}
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-700 bg-slate-900/50 p-3 hover:bg-slate-900/80">
                  <input
                    type="checkbox"
                    checked={appForm.agreedToTerms}
                    onChange={(e) => setAppForm((prev) => ({ ...prev, agreedToTerms: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 rounded border-slate-600 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs text-slate-300 leading-relaxed">
                    أشهد بصحة البيانات الواردة أعلاه وأوافق على لائحة الخدمات المصرفية لبنك حسابي،
                    وسياسة الحساب الواحد لكل رقم وطني، وربط الحساب بهاتفي الذكي داخل اللعبة.
                  </span>
                </label>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={!appForm.agreedToTerms || isSubmitting}
                  onClick={handleOpenAccount}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-950/60 transition-all hover:from-emerald-500 hover:to-emerald-400 disabled:opacity-50"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>تأكيد الطلب وفتح الحساب المصرفي</span>
                </button>
              </div>
            </div>
          ) : (
            /* ========================================================
               CASE B: PLAYER HAS AN ACTIVE BANK ACCOUNT
               FULL BANKING SERVICES: TELLER / TRANSFERS / STATEMENT
               ======================================================== */
            <div className="space-y-4">
              {/* Account Overview Header Card */}
              <div className="relative overflow-hidden rounded-2xl border border-emerald-600/50 bg-gradient-to-br from-emerald-950 via-slate-900 to-emerald-900 p-4 shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-emerald-300 font-medium">بطاقة حساب جاري — بنك حسابي</div>
                    <div className="text-lg font-bold text-white">{bankAccount.ownerDisplayName}</div>
                    <div className="font-mono text-sm tracking-wider text-amber-300">
                      {bankAccount.accountNumber}
                    </div>
                  </div>

                  <div className="text-left">
                    <div className="text-xs text-slate-400">الرصيد المتاح</div>
                    <div className="text-2xl font-black text-emerald-400">
                      {bankAccount.balanceSdg.toLocaleString()} <span className="text-sm font-medium text-emerald-200">SDG</span>
                    </div>
                    <div className="text-xs text-slate-400">
                      النقد باليد: <span className="font-bold text-amber-300">{cashOnHand.toLocaleString()} SDG</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-emerald-800/40 pt-2 text-xs text-slate-400">
                  <span>الرقم الوطني: <strong className="text-slate-200 font-mono">{nationalId}</strong></span>
                  <span className="flex items-center gap-1 text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    حساب نشط وموثق
                  </span>
                </div>
              </div>

              {/* Navigation Tabs */}
              <div className="flex border-b border-slate-700">
                <button
                  onClick={() => setActiveTab('services')}
                  className={`flex flex-1 items-center justify-center gap-2 border-b-2 py-2.5 text-sm font-semibold transition-colors ${
                    activeTab === 'services'
                      ? 'border-emerald-500 text-emerald-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ArrowDownRight className="h-4 w-4" />
                  <span>الصرافة (إيداع وسحب)</span>
                </button>

                <button
                  onClick={() => setActiveTab('transfer')}
                  className={`flex flex-1 items-center justify-center gap-2 border-b-2 py-2.5 text-sm font-semibold transition-colors ${
                    activeTab === 'transfer'
                      ? 'border-emerald-500 text-emerald-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Send className="h-4 w-4" />
                  <span>التحويلات المصرفية</span>
                </button>

                <button
                  onClick={() => setActiveTab('statement')}
                  className={`flex flex-1 items-center justify-center gap-2 border-b-2 py-2.5 text-sm font-semibold transition-colors ${
                    activeTab === 'statement'
                      ? 'border-emerald-500 text-emerald-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FileText className="h-4 w-4" />
                  <span>كشف الحساب والسجل</span>
                </button>
              </div>

              {/* Tab 1: Deposit and Withdrawal */}
              {activeTab === 'services' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-1">
                  {/* Cash Deposit Card */}
                  <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-800/60 p-4">
                    <div className="flex items-center gap-2 text-emerald-400">
                      <ArrowDownRight className="h-5 w-5" />
                      <h4 className="font-bold">إيداع نقدي بالحساب</h4>
                    </div>
                    <p className="text-xs text-slate-400">
                      أودع أموالك النقدية في حسابك البنكي لتأمينها واستخدامها في التطبيق.
                    </p>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1">المبلغ المطلوب إيداعه:</label>
                      <input
                        type="number"
                        min={1}
                        max={cashOnHand}
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 font-mono text-sm font-bold text-emerald-300 focus:border-emerald-400 focus:outline-none"
                      />
                    </div>

                    {/* Quick deposit chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {[500, 1000, 2000, 5000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setDepositAmount(String(amt))}
                          className="rounded bg-slate-700 px-2 py-1 text-xs text-slate-200 hover:bg-slate-600"
                        >
                          +{amt}
                        </button>
                      ))}
                      {cashOnHand > 0 && (
                        <button
                          type="button"
                          onClick={() => setDepositAmount(String(cashOnHand))}
                          className="rounded bg-emerald-900/60 px-2 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-800/80"
                        >
                          كل النقد ({cashOnHand})
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isSubmitting || cashOnHand <= 0}
                      onClick={handleDeposit}
                      className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors"
                    >
                      تنفيذ الإيداع النقدي
                    </button>
                  </div>

                  {/* Cash Withdrawal Card */}
                  <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-800/60 p-4">
                    <div className="flex items-center gap-2 text-amber-400">
                      <ArrowUpRight className="h-5 w-5" />
                      <h4 className="font-bold">سحب نقدي من الحساب</h4>
                    </div>
                    <p className="text-xs text-slate-400">
                      اسحب أموالاً نقدية بيدك للتسوق في السوق الشعبي أو دفع الأجرة.
                    </p>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1">المبلغ المطلوب سحبه:</label>
                      <input
                        type="number"
                        min={1}
                        max={bankAccount.balanceSdg}
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 font-mono text-sm font-bold text-amber-300 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    {/* Quick withdrawal chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {[500, 1000, 2000, 5000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setWithdrawAmount(String(amt))}
                          className="rounded bg-slate-700 px-2 py-1 text-xs text-slate-200 hover:bg-slate-600"
                        >
                          {amt}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={isSubmitting || bankAccount.balanceSdg <= 0}
                      onClick={handleWithdraw}
                      className="w-full rounded-lg bg-amber-600 py-2.5 text-sm font-bold text-white hover:bg-amber-500 disabled:opacity-50 transition-colors"
                    >
                      تنفيذ السحب النقدي
                    </button>
                  </div>
                </div>
              )}

              {/* Tab 2: Inter-Account Transfers */}
              {activeTab === 'transfer' && (
                <div className="space-y-4 rounded-xl border border-slate-700 bg-slate-800/60 p-4">
                  <div className="flex items-center justify-between border-b border-slate-700 pb-2">
                    <div className="flex items-center gap-2 text-emerald-400 font-bold">
                      <Send className="h-5 w-5" />
                      <span>تحويل مصرفي فوري</span>
                    </div>
                    <span className="text-xs text-slate-400">
                      الرصيد المتاح للتحويل: <strong className="text-emerald-300">{bankAccount.balanceSdg.toLocaleString()} SDG</strong>
                    </span>
                  </div>

                  {/* Known Accounts Quick Picker */}
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      دليل الحسابات المعتمدة في الخرطوم (اختر حساباً للتحويل المباشر):
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {KNOWN_BANK_ACCOUNTS.map((known) => (
                        <button
                          key={known.accountNumber}
                          type="button"
                          onClick={() => setTransferTarget(known.accountNumber)}
                          className={`flex items-start gap-2 rounded-lg border p-2 text-right transition-colors ${
                            transferTarget === known.accountNumber
                              ? 'border-emerald-500 bg-emerald-950/40 text-emerald-200'
                              : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <Building2 className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold">{known.holderNameAr}</div>
                            <div className="font-mono text-[11px] text-slate-400">{known.accountNumber}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-slate-300">رقم الحساب المحوّل إليه:</label>
                      <input
                        type="text"
                        value={transferTarget}
                        onChange={(e) => setTransferTarget(e.target.value.toUpperCase())}
                        placeholder="HSB-XXXXXXXXXX"
                        className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 font-mono text-sm uppercase text-slate-100 focus:border-emerald-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs text-slate-300">المبلغ (SDG):</label>
                      <input
                        type="number"
                        min={1}
                        max={bankAccount.balanceSdg}
                        value={transferAmount}
                        onChange={(e) => setTransferAmount(e.target.value)}
                        className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 font-mono text-sm font-bold text-amber-300 focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-300">ملاحظة التحويل (اختياري):</label>
                    <input
                      type="text"
                      value={transferNote}
                      onChange={(e) => setTransferNote(e.target.value)}
                      placeholder="مثال: تسوية بضاعة / دفعة مصاريف"
                      className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={isSubmitting || bankAccount.balanceSdg <= 0}
                    onClick={handleTransfer}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 py-2.5 text-sm font-bold text-white shadow-lg transition-colors hover:from-emerald-500 hover:to-emerald-400 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    <span>تأكيد التحويل المصرفي الفوري</span>
                  </button>
                </div>
              )}

              {/* Tab 3: Official Statement & Ledger */}
              {activeTab === 'statement' && (
                <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-800/60 p-4">
                  <div className="flex items-center justify-between border-b border-slate-700 pb-2">
                    <div className="flex items-center gap-2">
                      <FileText className="h-5 w-5 text-amber-300" />
                      <h4 className="font-bold text-slate-200">كشف حساب رسمي — بنك حسابي</h4>
                    </div>
                    <span className="text-xs text-slate-400">
                      تاريخ الإصدار: {currentClockStr} | اليوم {dayNumber}
                    </span>
                  </div>

                  {/* Summary Totals */}
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-900/80 p-3 text-center text-xs">
                    <div>
                      <div className="text-slate-400">عدد العمليات</div>
                      <div className="text-base font-bold text-slate-200">{bankAccount.transactions.length}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">الرصيد الافتتاحي</div>
                      <div className="text-base font-bold text-amber-300">
                        {bankAccount.transactions[bankAccount.transactions.length - 1]?.type === 'initial_deposit'
                          ? bankAccount.transactions[bankAccount.transactions.length - 1].amountSdg.toLocaleString()
                          : 0}{' '}
                        SDG
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">الرصيد الحالي</div>
                      <div className="text-base font-bold text-emerald-400">
                        {bankAccount.balanceSdg.toLocaleString()} SDG
                      </div>
                    </div>
                  </div>

                  {/* Transaction Ledger Table */}
                  <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-700">
                    {bankAccount.transactions.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        لا توجد حركات مصرفية مسجلة بعد.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-700/60 text-xs">
                        {bankAccount.transactions.map((tx) => {
                          const isIncoming =
                            tx.type === 'deposit' ||
                            tx.type === 'transfer_in' ||
                            tx.type === 'salary_deposit' ||
                            tx.type === 'initial_deposit';
                          return (
                            <div
                              key={tx.id}
                              className="flex items-center justify-between p-2.5 hover:bg-slate-700/30"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                                    isIncoming ? 'bg-emerald-950 text-emerald-400' : 'bg-rose-950 text-rose-400'
                                  }`}
                                >
                                  {isIncoming ? (
                                    <ArrowDownRight className="h-4 w-4" />
                                  ) : (
                                    <ArrowUpRight className="h-4 w-4" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="truncate font-semibold text-slate-200">{tx.descriptionAr}</div>
                                  <div className="text-[11px] text-slate-400 font-mono">
                                    معرّف: {tx.id.slice(0, 18)} | اليوم {tx.dayNumber}
                                  </div>
                                </div>
                              </div>

                              <div className="text-left shrink-0 font-mono">
                                <div
                                  className={`font-bold ${
                                    isIncoming ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {isIncoming ? '+' : '-'}
                                  {tx.amountSdg.toLocaleString()} SDG
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  الرصيد: {tx.balanceAfterSdg.toLocaleString()}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/80 px-5 py-3 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <Building2 className="h-4 w-4 text-emerald-400" />
            <span>بنك حسابي ش.م.س — مرخص من بنك السودان المركزي</span>
          </span>
          <button
            onClick={handleClose}
            className="rounded-lg bg-slate-800 px-4 py-1.5 font-medium text-slate-200 hover:bg-slate-700 transition-colors"
          >
            إغلاق النافذة
          </button>
        </div>
      </div>
    </div>
  );
}
