import { useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCheck,
  Clock,
  MapPin,
  Phone,
  Send,
  Smartphone,
  Video,
  X,
} from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useGameStore } from '../../state/gameStore';
import { DAILY_JOB_BOARD, DailyJobListing } from '../../data/economyCatalog';
import { formatGameClockAr } from '../../engine/world/NpcAiSystem';

interface WhatsAppModalProps {
  engine?: GameEngine | null;
}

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
}

interface MessageItem {
  id: string;
  sender: 'user' | 'contact';
  senderName?: string;
  text: string;
  time: string;
}

const INITIAL_CONTACTS: ChatContact[] = [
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
    lastMessage: 'شفت إعلان في قروب فرص العمل، شوف الدكان في السوق الشعبي.',
    time: 'أمس',
    unread: 0,
  },
];

const INITIAL_MESSAGES: Record<string, MessageItem[]> = {
  mom: [
    {
      id: 'm1',
      sender: 'contact',
      text: 'صباح الخير يا ولدي، اشرب الشاي باللبن وافطر كويس قبل ما تدور على شغل.',
      time: '06:15',
    },
  ],
  neighbor_osman: [
    {
      id: 'n1',
      sender: 'contact',
      text: 'يا ولدي الحاج بابكر محتاج عامل أمين في دكانه بالسوق الشعبي، شوف قروب فرص العمل اليومية.',
      time: 'أمس',
    },
  ],
};

export function WhatsAppModal({ engine }: WhatsAppModalProps) {
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const activePlayer = useGameStore((s) => s.activePlayer);
  const dayNumber = useGameStore((s) => s.dayNumber);
  const gameTimeMinutes = useGameStore((s) => s.gameTimeMinutes);
  const unreadPhoneCount = useGameStore((s) => s.unreadPhoneCount);
  const applyForDailyJob = useGameStore((s) => s.applyForDailyJob);
  const markPhoneMessagesRead = useGameStore((s) => s.markPhoneMessagesRead);

  const [contacts, setContacts] = useState<ChatContact[]>(INITIAL_CONTACTS);
  const [selectedContactId, setSelectedContactId] = useState<string>('jobs_group');
  const [messages, setMessages] = useState<Record<string, MessageItem[]>>(INITIAL_MESSAGES);
  const [expandedJobId, setExpandedJobId] = useState<string>('shop_worker');
  const [inputMessage, setInputMessage] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const activeJobApp = activePlayer?.phoneData?.activeJobApp ?? null;
  const groupHistory = activePlayer?.phoneData?.groupMessages ?? [];

  const totalWorldMinutes = (dayNumber - 1) * 1440 + Math.floor(gameTimeMinutes);
  const currentClockStr = formatGameClockAr(gameTimeMinutes);

  useEffect(() => {
    if (selectedContactId === 'jobs_group' && unreadPhoneCount > 0) {
      markPhoneMessagesRead();
    }
  }, [selectedContactId, unreadPhoneCount, markPhoneMessagesRead]);

  const selectedContact = contacts.find((c) => c.id === selectedContactId) || contacts[0];
  const currentMessages = messages[selectedContactId] || [];

  const handleClose = () => {
    setActiveModal('none');
    engine?.input.focusCanvas();
  };

  const handleApplyJob = (job: DailyJobListing) => {
    const res = applyForDailyJob(job.id, totalWorldMinutes, currentClockStr);
    if (!res.ok) {
      setFeedbackMsg(res.errorAr || 'تعذر تقديم الطلب.');
      engine?.audio.playErrorTone();
      return;
    }
    engine?.audio.playSuccessTone();
    setFeedbackMsg('تم إرسال طلبك! ستتم مراجعته والرد خلال ساعتين داخل وقت اللعبة.');
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim()) return;

    if (selectedContactId === 'jobs_group') {
      setInputMessage('');
      return;
    }

    const newMsg: MessageItem = {
      id: Date.now().toString(),
      sender: 'user',
      text: inputMessage.trim(),
      time: currentClockStr,
    };

    setMessages((prev) => ({
      ...prev,
      [selectedContactId]: [...(prev[selectedContactId] || []), newMsg],
    }));

    setInputMessage('');

    const replyText =
      selectedContactId === 'mom'
        ? 'ربنا يحفظك ويفتح لك أبواب الرزق يا ولدي.'
        : 'موفق يا زول، تابع قروب الوظائف وتلقى الخير بإذن الله.';

    const replyMsg: MessageItem = {
      id: (Date.now() + 1).toString(),
      sender: 'contact',
      text: replyText,
      time: currentClockStr,
    };

    setMessages((prev) => ({
      ...prev,
      [selectedContactId]: [...(prev[selectedContactId] || []), replyMsg],
    }));

    setContacts((prev) =>
      prev.map((c) =>
        c.id === selectedContactId ? { ...c, lastMessage: replyText, time: currentClockStr } : c
      )
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/82">
      <div className="w-full max-w-4xl h-[88dvh] max-h-[92dvh] rounded-2xl bg-[#121b22] border border-[#2a3842] shadow-2xl overflow-hidden flex flex-col md:flex-row">
        {/* Sidebar: Phone Contacts & Daily Jobs Group */}
        <div className="w-full md:w-80 bg-[#111b21] border-b md:border-b-0 md:border-l border-[#222d34] flex flex-col max-h-[34vh] md:max-h-none">
          <div className="px-4 py-3 bg-[#202c33] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#e9edef]">الهاتف</div>
                <div className="text-[11px] font-mono-num text-[#8696a0]">
                  اليوم {dayNumber} · {currentClockStr}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="إغلاق الهاتف"
              className="p-2 rounded-lg hover:bg-white/10 text-[#8696a0] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#222d34]">
            {contacts.map((contact) => {
              const isSelected = contact.id === selectedContactId;
              const badgeCount =
                contact.id === 'jobs_group' ? unreadPhoneCount : contact.unread;
              return (
                <button
                  key={contact.id}
                  type="button"
                  onClick={() => {
                    setSelectedContactId(contact.id);
                    setFeedbackMsg(null);
                    setContacts((prev) =>
                      prev.map((c) => (c.id === contact.id ? { ...c, unread: 0 } : c))
                    );
                  }}
                  className={`w-full text-right flex items-center gap-3 px-3 py-3 cursor-pointer transition-colors ${
                    isSelected ? 'bg-[#2a3942]' : 'hover:bg-[#202c33]/65'
                  }`}
                >
                  <div
                    className={`relative w-11 h-11 rounded-lg ${contact.avatarBg} text-white flex items-center justify-center font-bold text-base shrink-0`}
                  >
                    {contact.isGroup ? <Briefcase className="w-5 h-5" /> : contact.name.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-bold text-[#e9edef] truncate">
                        {contact.name}
                      </span>
                      <span className="text-[10px] font-mono-num text-[#8696a0] shrink-0">
                        {contact.time}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-0.5 gap-2">
                      <p className="text-xs text-[#8696a0] truncate">{contact.lastMessage}</p>
                      {badgeCount > 0 && (
                        <span className="px-1.5 min-w-[20px] h-5 rounded-md bg-emerald-500 text-black font-bold text-[10px] flex items-center justify-center shrink-0">
                          {badgeCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Chat / Group Window */}
        <div className="flex-1 flex flex-col bg-[#0b141a] min-h-0">
          <div className="px-4 py-3 bg-[#202c33] flex items-center justify-between border-b border-[#222d34]">
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-lg ${selectedContact.avatarBg} text-white flex items-center justify-center font-bold`}
              >
                {selectedContact.isGroup ? (
                  <Briefcase className="w-4 h-4" />
                ) : (
                  selectedContact.name.charAt(0)
                )}
              </div>
              <div>
                <div className="text-sm font-bold text-[#e9edef]">{selectedContact.name}</div>
                <div className="text-[11px] text-[#8696a0]">
                  {selectedContact.role} · متصل بساعة المدينة ({currentClockStr})
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[#8696a0]">
              <span className="p-2 rounded-lg bg-white/5">
                <Phone className="w-4 h-4" />
              </span>
              <span className="p-2 rounded-lg bg-white/5">
                <Video className="w-4 h-4" />
              </span>
            </div>
          </div>

          <div className="flex-1 p-3 sm:p-4 overflow-y-auto space-y-3 bg-[#0e171e]">
            {selectedContactId === 'jobs_group' ? (
              <>
                <div className="bg-[#182229] text-[#cbbda4] text-xs px-3 py-2 rounded-xl border border-[#222d34]">
                  إعلانات العمل اليومية في الحي والسوق. عند التقديم على وظيفة، تتم مراجعة طلبك من صاحب العمل خلال <span className="text-emerald-300 font-bold">ساعتين داخل وقت اللعبة</span>.
                </div>

                {feedbackMsg && (
                  <div className="rounded-xl bg-emerald-950/70 border border-emerald-500/45 px-3.5 py-2.5 text-xs text-emerald-200">
                    {feedbackMsg}
                  </div>
                )}

                {DAILY_JOB_BOARD.map((job) => {
                  const isExpanded = expandedJobId === job.id;
                  const isAppliedHere = activeJobApp?.jobId === job.id;
                  const remainingMins =
                    isAppliedHere && activeJobApp?.status === 'pending'
                      ? Math.max(0, activeJobApp.resolveAtTotalMinutes - totalWorldMinutes)
                      : 0;
                  const resolveClock =
                    isAppliedHere && activeJobApp
                      ? formatGameClockAr(activeJobApp.resolveAtTotalMinutes % 1440)
                      : '';

                  return (
                    <div
                      key={job.id}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        job.availableForApply
                          ? 'bg-[#1a262f] border-amber-500/40'
                          : 'bg-[#151e25] border-white/10 opacity-85'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-[#faf6ee]">{job.titleAr}</h3>
                            {job.availableForApply ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                                متاح للتقديم
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-white/10 text-[#9ca3af] text-[10px]">
                                مكتمل حالياً
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-[#cbbda4]">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-[#d69f4c]" />
                              {job.locationAr}
                            </span>
                            <span className="font-mono-num font-bold text-amber-300">
                              {job.dailyPaySdg.toLocaleString()} جنيه لليوم
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setExpandedJobId(isExpanded ? '' : job.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#e9edef] cursor-pointer"
                        >
                          {isExpanded ? 'إخفاء' : 'التفاصيل'}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="mt-3 pt-3 border-t border-white/10 space-y-2.5 text-xs">
                          <p className="text-[#d7cbb7] leading-relaxed">{job.descriptionAr}</p>
                          <div>
                            <span className="text-[#8696a0] block mb-1">المهام المطلوبة:</span>
                            <div className="flex flex-wrap gap-1.5">
                              {job.tasksAr.map((t) => (
                                <span
                                  key={t}
                                  className="px-2 py-1 rounded bg-[#202c33] border border-white/10 text-[#e9edef]"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          </div>

                          {job.availableForApply && (
                            <div className="pt-1">
                              {!isAppliedHere ? (
                                <button
                                  type="button"
                                  onClick={() => handleApplyJob(job)}
                                  className="w-full min-h-[42px] rounded-xl bg-[#00a884] hover:bg-[#008f72] text-[#08120e] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                                >
                                  <Briefcase className="w-4 h-4" />
                                  <span>تقديم على الوظيفة الآن</span>
                                </button>
                              ) : activeJobApp?.status === 'pending' ? (
                                <div className="rounded-xl bg-amber-950/60 border border-amber-500/45 px-3 py-2.5 text-amber-200 flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 font-bold">
                                    <Clock className="w-4 h-4 text-amber-400" />
                                    قيد المراجعة — الرد الساعة {resolveClock}
                                  </span>
                                  <span className="font-mono-num text-[11px]">
                                    متبقي {remainingMins} د لعبة
                                  </span>
                                </div>
                              ) : (
                                <div className="rounded-xl bg-emerald-950/75 border border-emerald-500/55 px-3 py-2.5 text-emerald-200 font-bold">
                                  تم القبول! مبروك — أصبحت مقبولاً في وظيفة عامل دكان.
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {groupHistory.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <div className="text-[11px] font-bold text-[#8696a0]">سجل رسائل القروب</div>
                    {groupHistory.map((gm) => (
                      <div
                        key={gm.id}
                        className="rounded-xl bg-[#202c33] border border-white/10 px-3.5 py-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-emerald-300">{gm.senderAr}</span>
                          <span className="font-mono-num text-[10px] text-[#8696a0]">
                            {gm.timeLabelAr}
                          </span>
                        </div>
                        <p className="text-[#e9edef] leading-relaxed">{gm.textAr}</p>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                {currentMessages.map((msg) => {
                  const isUser = msg.sender === 'user';
                  return (
                    <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-lg px-3.5 py-2 text-xs shadow ${
                          isUser
                            ? 'bg-[#005c4b] text-[#e9edef] rounded-tr-none'
                            : 'bg-[#202c33] text-[#e9edef] rounded-tl-none'
                        }`}
                      >
                        <p className="leading-relaxed">{msg.text}</p>
                        <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-[#8696a0] font-mono-num">
                          <span>{msg.time}</span>
                          {isUser && <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>

          {selectedContactId !== 'jobs_group' && (
            <form
              onSubmit={handleSend}
              className="p-3 bg-[#202c33] flex items-center gap-2 border-t border-[#222d34]"
            >
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder="اكتب رسالة..."
                className="flex-1 rounded-lg bg-[#2a3942] border border-transparent px-4 py-2.5 text-xs text-[#e9edef] placeholder-[#8696a0] focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                className="p-3 rounded-lg bg-[#00a884] hover:bg-[#008f72] text-white flex items-center justify-center cursor-pointer transition-colors shadow"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
