import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BatteryCharging,
  Briefcase,
  Building2,
  CheckCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Send,
  ShieldCheck,
  Smartphone,
  Sunrise,
  Sunset,
  UserCheck,
  Wifi,
  X,
} from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useGameStore } from '../../state/gameStore';
import { DAILY_JOB_BOARD, DailyJobListing } from '../../data/economyCatalog';
import { formatGameClockAr } from '../../engine/world/NpcAiSystem';
import { SaveSystem } from '../../engine/save/SaveSystem';
import { KNOWN_BANK_ACCOUNTS } from '../../types/bank';

interface SmartphoneModalProps {
  engine?: GameEngine | null;
  initialTab?: 'messages' | 'hesabi' | 'clock';
}

type PhoneAppId = 'messages' | 'hesabi' | 'clock';

interface ChatContact {
  id: string;
  name: string;
  role: string;
  avatarBg: string;
  online: boolean;
  lastMessage: string;
  time: string;
  unread: number;
  isGroup?: boolean;
  isBank?: boolean;
}

const INITIAL_CONTACTS: ChatContact[] = [
  {
    id: 'bank_sms',
    name: 'بنك حسابي (إشعارات SMS)',
    role: 'الخدمات المصرفية',
    avatarBg: 'bg-emerald-700',
    online: true,
    lastMessage: 'إشعارات التحويلات والرواتب والإيداع',
    time: 'الآن',
    unread: 0,
    isBank: true,
  },
  {
    id: 'jobs_group',
    name: 'فرص عمل يومية | الحي والسوق',
    role: 'قروب إعلانات العمل',
    avatarBg: 'bg-amber-600',
    online: true,
    lastMessage: 'مطلوب عامل دكان في السوق الشعبي — 3,000 جنيه/اليوم',
    time: '06:30',
    unread: 1,
    isGroup: true,
  },
  {
    id: 'mom',
    name: 'الوالدة (أم أحمد)',
    role: 'العائلة',
    avatarBg: 'bg-emerald-600',
    online: true,
    lastMessage: 'يا ولدي ربنا يرزقك بالعمل الطيب، اشرب شايك قبل ما تطلع.',
    time: '06:15',
    unread: 0,
  },
  {
    id: 'neighbor_osman',
    name: 'العم عثمان (جار الحي)',
    role: 'السوق والحي',
    avatarBg: 'bg-sky-700',
    online: true,
    lastMessage: 'فرع بنك حسابي مفتوح في شارع الرياض، تقدر تفتح حسابك هناك.',
    time: 'أمس',
    unread: 0,
  },
];

export function SmartphoneModal({ engine, initialTab = 'messages' }: SmartphoneModalProps) {
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const activePlayer = useGameStore((s) => s.activePlayer);
  const updateActivePlayer = useGameStore((s) => s.updateActivePlayer);
  const dayNumber = useGameStore((s) => s.dayNumber);
  const gameTimeMinutes = useGameStore((s) => s.gameTimeMinutes);
  const unreadPhoneCount = useGameStore((s) => s.unreadPhoneCount);
  const applyForDailyJob = useGameStore((s) => s.applyForDailyJob);
  const markPhoneMessagesRead = useGameStore((s) => s.markPhoneMessagesRead);

  const [activeApp, setActiveApp] = useState<PhoneAppId>(initialTab);

  // Messages App State
  const [contacts, setContacts] = useState<ChatContact[]>(INITIAL_CONTACTS);
  const [selectedContactId, setSelectedContactId] = useState<string>('bank_sms');
  const [expandedJobId, setExpandedJobId] = useState<string>('shop_worker');
  const [inputMessage, setInputMessage] = useState('');
  const [messagesFeedback, setMessagesFeedback] = useState<string | null>(null);

  // Hesabi App State
  const [showBalance, setShowBalance] = useState(true);
  const [transferTarget, setTransferTarget] = useState('HSB-1002003001');
  const [transferAmount, setTransferAmount] = useState('500');
  const [transferNote, setTransferNote] = useState('');
  const [hesabiFeedback, setHesabiFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);

  const bankAccount = activePlayer?.bankAccount ?? null;
  const nationalId = activePlayer?.nationalId || 'SDN-000000000';
  const groupHistory = activePlayer?.phoneData?.groupMessages ?? [];
  const activeJobApp = activePlayer?.phoneData?.activeJobApp ?? null;

  const totalWorldMinutes = (dayNumber - 1) * 1440 + Math.floor(gameTimeMinutes);
  const currentClockStr = formatGameClockAr(gameTimeMinutes);

  useEffect(() => {
    if (activeApp === 'messages' && unreadPhoneCount > 0) {
      markPhoneMessagesRead();
    }
  }, [activeApp, unreadPhoneCount, markPhoneMessagesRead]);

  const handleClose = () => {
    setActiveModal('none');
    engine?.input.focusCanvas();
  };

  // Job Application
  const handleApplyJob = (job: DailyJobListing) => {
    const res = applyForDailyJob(job.id, totalWorldMinutes, currentClockStr);
    if (!res.ok) {
      setMessagesFeedback(res.errorAr || 'تعذر تقديم الطلب.');
      engine?.audio?.playErrorTone?.();
      return;
    }
    engine?.audio?.playSuccessTone?.();
    setMessagesFeedback('تم إرسال طلبك! ستتم مراجعته وإرسال إشعار لك خلال ساعتين داخل وقت اللعبة.');
  };

  // Mobile App Bank Transfer
  const handleMobileTransfer = () => {
    if (!activePlayer || !bankAccount) return;
    const amount = parseInt(transferAmount, 10);
    if (isNaN(amount) || amount <= 0) {
      setHesabiFeedback({ type: 'error', msg: 'يرجى إدخال مبلغ صحيح للتحويل.' });
      return;
    }
    if (amount > bankAccount.balanceSdg) {
      setHesabiFeedback({ type: 'error', msg: 'رصيدك الحالي لا يكفي لإتمام هذا التحويل.' });
      return;
    }

    setIsTransferring(true);
    setHesabiFeedback(null);

    const res = SaveSystem.executeBankTransfer(
      activePlayer.playerId,
      transferTarget.trim(),
      amount,
      dayNumber,
      Math.floor(gameTimeMinutes),
      transferNote.trim() || undefined
    );

    setIsTransferring(false);

    if (res.ok) {
      updateActivePlayer(() => res.updatedPlayer);
      engine?.audio?.playPhoneNotification?.();
      setHesabiFeedback({
        type: 'success',
        msg: `تم تحويل ${amount.toLocaleString()} SDG إلى ${res.recipientNameAr} بنجاح!`,
      });
      setTransferNote('');
    } else {
      engine?.audio?.playErrorTone?.();
      setHesabiFeedback({ type: 'error', msg: res.errorAr });
    }
  };

  // Guided navigation to Bank Branch
  const handleGuideToBranch = () => {
    handleClose();
    useGameStore.getState().showDialogueToast(
      'موقع بنك حسابي',
      'فرع بنك حسابي يقع غرب ميدان الخرطوم بشارع الرياض مقابل دكان السوق الشعبي (-22, 38).'
    );
  };

  // Prayer times in Khartoum (minutes from midnight)
  const prayerTimes = [
    { nameAr: 'الفجر', timeStr: '04:45', min: 285 },
    { nameAr: 'الشروق', timeStr: '06:05', min: 365 },
    { nameAr: 'الظهر', timeStr: '12:15', min: 735 },
    { nameAr: 'العصر', timeStr: '15:35', min: 935 },
    { nameAr: 'المغرب', timeStr: '18:20', min: 1100 },
    { nameAr: 'العشاء', timeStr: '19:35', min: 1175 },
  ];

  const currentMin = Math.floor(gameTimeMinutes);
  // Find current prayer window
  let activePrayerIdx = prayerTimes.length - 1;
  for (let i = 0; i < prayerTimes.length; i++) {
    if (currentMin < prayerTimes[i].min) {
      activePrayerIdx = (i - 1 + prayerTimes.length) % prayerTimes.length;
      break;
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4 backdrop-blur-sm select-none" dir="rtl">
      {/* Smartphone Shell Frame */}
      <div className="relative flex h-[88vh] max-h-[760px] w-full max-w-[420px] flex-col overflow-hidden rounded-[40px] border-[6px] border-slate-700 bg-slate-950 shadow-2xl ring-1 ring-white/10">
        {/* Top Speaker / Dynamic Island */}
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 flex h-4 w-28 items-center justify-center rounded-full bg-black/80">
          <div className="h-1.5 w-12 rounded-full bg-slate-800" />
        </div>

        {/* Top Phone Status Bar */}
        <div className="z-10 flex h-10 items-center justify-between px-6 pt-2 text-[12px] font-semibold text-slate-300">
          <span className="font-mono">{currentClockStr}</span>
          <div className="flex items-center gap-1.5 text-slate-400">
            <span className="text-[10px]">Zain SD</span>
            <Wifi className="h-3.5 w-3.5 text-slate-300" />
            <BatteryCharging className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-[10px] text-slate-300">96%</span>
          </div>
        </div>

        {/* App Title Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-4 py-2">
          <div className="flex items-center gap-2">
            {activeApp === 'messages' && (
              <>
                <MessageSquare className="h-5 w-5 text-emerald-400" />
                <span className="text-sm font-bold text-white">الرسائل والإشعارات</span>
              </>
            )}
            {activeApp === 'hesabi' && (
              <>
                <Building2 className="h-5 w-5 text-amber-300" />
                <span className="text-sm font-bold text-white">تطبيق حسابي المصرفي</span>
              </>
            )}
            {activeApp === 'clock' && (
              <>
                <Clock className="h-5 w-5 text-sky-400" />
                <span className="text-sm font-bold text-white">الساعة والتقويم</span>
              </>
            )}
          </div>

          <button
            onClick={handleClose}
            className="rounded-full p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="إغلاق الهاتف"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Phone Content Screen */}
        <div className="flex-1 overflow-y-auto bg-slate-950 p-3 text-slate-100">
          {/* ========================================================
              APP 1: MESSAGES (الرسائل)
              ======================================================== */}
          {activeApp === 'messages' && (
            <div className="space-y-3">
              {/* Contacts / Channels List */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
                {contacts.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedContactId(c.id)}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 shrink-0 transition-colors ${
                      selectedContactId === c.id
                        ? 'bg-emerald-600 text-white font-bold'
                        : 'bg-slate-850 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span>{c.name.split(' ')[0]}</span>
                    {c.id === 'bank_sms' && groupHistory.length > 0 && (
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[10px] font-bold text-black">
                        {groupHistory.length}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {messagesFeedback && (
                <div className="rounded-lg bg-emerald-950/80 border border-emerald-700/60 p-2.5 text-xs text-emerald-200">
                  {messagesFeedback}
                </div>
              )}

              {/* Bank SMS Alerts View */}
              {selectedContactId === 'bank_sms' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between rounded-lg bg-slate-900 p-2.5 text-xs border border-emerald-900/60">
                    <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
                      <Building2 className="h-4 w-4" />
                      إشعارات بنك حسابي الرسمية
                    </span>
                    <span className="text-[11px] text-slate-400">{groupHistory.length} إشعار</span>
                  </div>

                  {groupHistory.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center text-xs text-slate-400">
                      لا توجد إشعارات مصرفية واردة حتى الآن.
                      {bankAccount
                        ? ' ستصلك رسائل فورية عند كل إيداع، سحب، تحويل، أو استلام راتب.'
                        : ' يمكنك زيارة فرع بنك حسابي لفتح حسابك وتفعيل الإشعارات.'}
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[460px] overflow-y-auto">
                      {groupHistory.map((msg) => (
                        <div
                          key={msg.id}
                          className="rounded-xl border border-slate-800 bg-slate-900 p-3 shadow text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between text-[11px] text-emerald-400 font-semibold">
                            <span>{msg.senderAr}</span>
                            <span className="text-slate-400 font-mono">{msg.timeLabelAr}</span>
                          </div>
                          <p className="text-slate-200 leading-relaxed">{msg.textAr}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Daily Jobs Group View */}
              {selectedContactId === 'jobs_group' && (
                <div className="space-y-3">
                  <div className="rounded-lg bg-amber-950/30 border border-amber-600/30 p-2.5 text-xs text-amber-200">
                    <div className="font-bold">لوحة إعلانات العمل اليومي — الخرطوم</div>
                    <div className="text-[11px] text-amber-300/80">
                      اختر وظيفة يومية وتوجه لموقع العمل لكسب الراتب.
                    </div>
                  </div>

                  {activeJobApp && activeJobApp.status === 'pending' && (
                    <div className="rounded-xl border border-sky-600/40 bg-sky-950/40 p-3 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-sky-300">
                        <Clock className="h-4 w-4 animate-spin text-sky-400" />
                        <span>طلب قيد المراجعة: {activeJobApp.jobTitleAr}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-sky-200/80">
                        تم التقديم. ستصلك رسالة القبول على الهاتف فور انتهاء وقت المعالجة.
                      </p>
                    </div>
                  )}

                  <div className="space-y-2">
                    {DAILY_JOB_BOARD.map((job) => {
                      const isExpanded = expandedJobId === job.id;
                      return (
                        <div
                          key={job.id}
                          className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs space-y-2"
                        >
                          <div
                            onClick={() => setExpandedJobId(isExpanded ? '' : job.id)}
                            className="flex cursor-pointer items-center justify-between"
                          >
                            <div>
                              <div className="font-bold text-slate-100">{job.titleAr}</div>
                              <div className="text-[11px] text-emerald-400 font-semibold">
                                {job.dailyPaySdg.toLocaleString()} SDG / اليوم
                              </div>
                            </div>
                            <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                              {job.locationAr}
                            </span>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-slate-800 pt-2 space-y-2">
                              <p className="text-slate-300 leading-relaxed text-[11px]">
                                {job.descriptionAr}
                              </p>
                              <div className="flex items-center justify-between pt-1">
                                <span className="text-[10px] text-slate-400">
                                  المهام: {job.tasksAr.join('، ')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleApplyJob(job)}
                                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 transition-colors"
                                >
                                  تقديم على الوظيفة
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Family and Neighbor Chats */}
              {(selectedContactId === 'mom' || selectedContactId === 'neighbor_osman') && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs space-y-2">
                    <div className="font-bold text-emerald-300">
                      {selectedContactId === 'mom' ? 'الوالدة أم أحمد' : 'العم عثمان'}
                    </div>
                    <p className="text-slate-200 leading-relaxed">
                      {selectedContactId === 'mom'
                        ? 'صباح الخير يا ولدي، ربنا يرزقك بالرزق الحلال، واشرب مويتك الباردة قبل ما تتعب في المشوار.'
                        : 'يا ولدي الخرطوم مفتوحة للخير، اشتغل في الدكان أو سوق الركشة وافتح حسابك في بنك حسابي بشارع الرياض.'}
                    </p>
                    <div className="text-left text-[10px] text-slate-400 font-mono">06:45</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================
              APP 2: HESABI BANKING APP (تطبيق حسابي)
              ======================================================== */}
          {activeApp === 'hesabi' && (
            <div className="space-y-3">
              {!bankAccount ? (
                /* Unbanked Screen: Clear guidance to visit physical branch */
                <div className="space-y-4 rounded-2xl border border-amber-600/40 bg-gradient-to-b from-slate-900 to-emerald-950/40 p-5 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-emerald-900/60 shadow-lg">
                    <Building2 className="h-8 w-8 text-amber-300" />
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-amber-200">لم يتم فتح حساب بعد</h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">
                      أهلاً بك يا <strong>{activePlayer?.displayName}</strong>.
                      لتفعيل الخدمات المصرفية، وتحويل الأموال، واستلام الرواتب عبر هاتفك،
                      يجب زيارة <strong>فرع بنك حسابي الرئيسي</strong> بميدان الخرطوم والتحدث مع موظف البنك.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-3 text-right text-xs space-y-1.5">
                    <div className="font-bold text-emerald-300">متطلبات فتح الحساب:</div>
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span>الرقم الوطني الافتراضي: <strong className="font-mono text-amber-300">{nationalId}</strong></span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span>تعبئة الاستمارة الرسمية لدى موظف الفرع</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span>إيداع افتتاحي اختياري (نقداً)</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleGuideToBranch}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 py-2.5 text-xs font-bold text-white shadow-lg hover:from-emerald-500 hover:to-emerald-400 transition-all"
                  >
                    <Navigation className="h-4 w-4" />
                    <span>تحديد موقع فرع البنك على الخريطة</span>
                  </button>
                </div>
              ) : (
                /* Banked Screen: Full Mobile Banking Dashboard */
                <div className="space-y-3">
                  {/* Digital Debit Card */}
                  <div className="relative overflow-hidden rounded-2xl border border-amber-500/40 bg-gradient-to-br from-emerald-900 via-slate-900 to-emerald-950 p-4 shadow-xl">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Building2 className="h-4 w-4 text-amber-300" />
                        <span className="text-xs font-bold tracking-wider text-amber-200">بنك حسابي</span>
                      </div>
                      <span className="rounded-full bg-emerald-800/60 px-2 py-0.5 text-[10px] font-mono text-emerald-200">
                        DEBIT
                      </span>
                    </div>

                    <div className="mt-4">
                      <div className="text-[11px] text-slate-400">الرصيد المتاح</div>
                      <div className="flex items-center gap-2">
                        <span className="text-2xl font-black text-white font-mono">
                          {showBalance ? bankAccount.balanceSdg.toLocaleString() : '••••••'}
                        </span>
                        <span className="text-xs font-bold text-emerald-400">SDG</span>
                        <button
                          type="button"
                          onClick={() => setShowBalance(!showBalance)}
                          className="text-slate-400 hover:text-slate-200"
                          title="إظهار/إخفاء الرصيد"
                        >
                          {showBalance ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex items-end justify-between border-t border-emerald-800/40 pt-2 text-xs">
                      <div>
                        <div className="font-mono text-xs font-bold tracking-widest text-amber-300">
                          {bankAccount.accountNumber}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-200">
                          {bankAccount.ownerDisplayName}
                        </div>
                      </div>
                      <div className="text-left font-mono text-[10px] text-slate-400">
                        {nationalId}
                      </div>
                    </div>
                  </div>

                  {hesabiFeedback && (
                    <div
                      className={`flex items-center gap-2 rounded-xl p-2.5 text-xs font-medium ${
                        hesabiFeedback.type === 'success'
                          ? 'bg-emerald-950/80 text-emerald-200 border border-emerald-700'
                          : 'bg-rose-950/80 text-rose-200 border border-rose-800'
                      }`}
                    >
                      {hesabiFeedback.type === 'success' ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      )}
                      <span>{hesabiFeedback.msg}</span>
                    </div>
                  )}

                  {/* Mobile Quick Transfer Box */}
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-bold text-emerald-300">
                      <span className="flex items-center gap-1.5">
                        <Send className="h-4 w-4" />
                        تحويل مصرفي سريع عبر التطبيق
                      </span>
                    </div>

                    {/* Quick Account Picker */}
                    <div className="flex gap-1 overflow-x-auto pb-1">
                      {KNOWN_BANK_ACCOUNTS.map((known) => (
                        <button
                          key={known.accountNumber}
                          type="button"
                          onClick={() => setTransferTarget(known.accountNumber)}
                          className={`rounded-lg border px-2 py-1 text-[11px] shrink-0 ${
                            transferTarget === known.accountNumber
                              ? 'border-emerald-500 bg-emerald-950 text-emerald-300'
                              : 'border-slate-700 bg-slate-800 text-slate-300'
                          }`}
                        >
                          {known.holderNameAr.split(' ')[0]}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={transferTarget}
                        onChange={(e) => setTransferTarget(e.target.value.toUpperCase())}
                        placeholder="رقم الحساب (HSB-...)"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs uppercase text-slate-100 focus:border-emerald-400 focus:outline-none"
                      />

                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={1}
                          max={bankAccount.balanceSdg}
                          value={transferAmount}
                          onChange={(e) => setTransferAmount(e.target.value)}
                          placeholder="المبلغ (SDG)"
                          className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-amber-300 focus:border-amber-400 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={transferNote}
                          onChange={(e) => setTransferNote(e.target.value)}
                          placeholder="ملاحظة التحويل..."
                          className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isTransferring || bankAccount.balanceSdg <= 0}
                      onClick={handleMobileTransfer}
                      className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors"
                    >
                      إرسال التحويل فوراً
                    </button>
                  </div>

                  {/* Recent Transactions List */}
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-bold text-slate-300">
                      <span>سجل المعاملات الأخيرة</span>
                      <span className="text-[11px] text-slate-400 font-normal">
                        {bankAccount.transactions.length} معاملة
                      </span>
                    </div>

                    <div className="max-h-40 overflow-y-auto space-y-1.5">
                      {bankAccount.transactions.length === 0 ? (
                        <div className="py-4 text-center text-slate-500 text-[11px]">
                          لا توجد حركات مسجلة بعد.
                        </div>
                      ) : (
                        bankAccount.transactions.slice(0, 8).map((tx) => {
                          const isIncoming =
                            tx.type === 'deposit' ||
                            tx.type === 'transfer_in' ||
                            tx.type === 'salary_deposit' ||
                            tx.type === 'initial_deposit';
                          return (
                            <div
                              key={tx.id}
                              className="flex items-center justify-between rounded-lg bg-slate-950/60 p-2 text-[11px]"
                            >
                              <div className="truncate max-w-[190px]">
                                <div className="truncate font-semibold text-slate-200">
                                  {tx.descriptionAr}
                                </div>
                                <div className="text-[10px] text-slate-400 font-mono">
                                  اليوم {tx.dayNumber}
                                </div>
                              </div>
                              <div
                                className={`font-mono font-bold shrink-0 ${
                                  isIncoming ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {isIncoming ? '+' : '-'}
                                {tx.amountSdg.toLocaleString()} SDG
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================
              APP 3: CLOCK & CALENDAR (الساعة والتقويم)
              ======================================================== */}
          {activeApp === 'clock' && (
            <div className="space-y-4 text-center">
              {/* Digital In-game Clock Display */}
              <div className="rounded-2xl border border-sky-600/30 bg-gradient-to-b from-sky-950/40 to-slate-900 p-6 shadow-lg">
                <div className="text-xs font-semibold uppercase tracking-widest text-sky-400">
                  توقيت الخرطوم الموحد داخل اللعبة
                </div>
                <div className="my-2 font-mono text-5xl font-black tracking-tight text-white">
                  {currentClockStr}
                </div>
                <div className="text-xs font-medium text-slate-300">
                  اليوم {dayNumber} في الخرطوم — جمهورية السودان
                </div>
              </div>

              {/* Sudanese Prayer Times Schedule */}
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3.5 text-right text-xs space-y-2">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="font-bold text-amber-300 flex items-center gap-1.5">
                    <Sunrise className="h-4 w-4" />
                    مواقيت الصلاة في الخرطوم
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">حسب حركة الشمس</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {prayerTimes.map((p, idx) => {
                    const isCurrent = idx === activePrayerIdx;
                    return (
                      <div
                        key={p.nameAr}
                        className={`flex items-center justify-between rounded-lg p-2 text-xs transition-colors ${
                          isCurrent
                            ? 'bg-amber-950/60 border border-amber-500/60 text-amber-200 font-bold'
                            : 'bg-slate-950/60 border border-slate-800 text-slate-300'
                        }`}
                      >
                        <span>{p.nameAr}</span>
                        <span className="font-mono">{p.timeStr}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Canonical Time Scale Info Badge */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-right text-xs space-y-1 text-slate-300">
                <div className="font-bold text-emerald-400">المقياس الزمني الموحد (Unified Scale):</div>
                <div className="text-[11px] text-slate-400 leading-relaxed">
                  دقيقتان من الوقت الحقيقي = ساعة واحدة كاملة داخل اللعبة.
                  <br />
                  اليوم الكامل في الخرطوم = 48 دقيقة حقيقية.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom App Dock / Navigation Bar */}
        <div className="z-10 flex h-16 items-center justify-around border-t border-slate-800 bg-slate-900/90 px-4 py-2">
          {/* App 1: Messages */}
          <button
            type="button"
            onClick={() => setActiveApp('messages')}
            className={`relative flex flex-col items-center gap-0.5 rounded-xl px-4 py-1 transition-colors ${
              activeApp === 'messages'
                ? 'text-emerald-400 font-bold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageSquare className="h-5 w-5" />
            <span className="text-[10px]">الرسائل</span>
            {groupHistory.length > 0 && (
              <span className="absolute top-0 right-3 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-bold text-black">
                {groupHistory.length}
              </span>
            )}
          </button>

          {/* App 2: Hesabi Banking */}
          <button
            type="button"
            onClick={() => setActiveApp('hesabi')}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-4 py-1 transition-colors ${
              activeApp === 'hesabi'
                ? 'text-amber-300 font-bold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Building2 className="h-5 w-5" />
            <span className="text-[10px]">حسابي</span>
          </button>

          {/* App 3: Clock & Calendar */}
          <button
            type="button"
            onClick={() => setActiveApp('clock')}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-4 py-1 transition-colors ${
              activeApp === 'clock'
                ? 'text-sky-400 font-bold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Clock className="h-5 w-5" />
            <span className="text-[10px]">الساعة</span>
          </button>
        </div>

        {/* Home Indicator Bar */}
        <div className="flex h-3 items-center justify-center bg-slate-950 pb-1">
          <div className="h-1 w-24 rounded-full bg-slate-600" />
        </div>
      </div>
    </div>
  );
}
