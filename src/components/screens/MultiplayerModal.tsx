import { useState } from 'react';
import { Radio, Send, Users, Wifi, X } from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useGameStore } from '../../state/gameStore';

interface MultiplayerModalProps {
  engine: GameEngine | null;
}

function getDefaultWsUrl(): string {
  if (typeof window === 'undefined') return 'ws://localhost:3000/ws';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export function MultiplayerModal({ engine }: MultiplayerModalProps) {
  const activePlayer = useGameStore((s) => s.activePlayer);
  const status = useGameStore((s) => s.multiplayerStatus);
  const roomId = useGameStore((s) => s.multiplayerRoomId);
  const remotePlayersCount = useGameStore((s) => s.remotePlayersCount);
  const chatMessages = useGameStore((s) => s.chatMessages);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const [wsUrl, setWsUrl] = useState(getDefaultWsUrl);
  const [roomInput, setRoomInput] = useState(roomId || 'khartoum_main');
  const [chatInput, setChatInput] = useState('');

  if (!activePlayer) return null;

  const statusAr =
    status === 'connected'
      ? `متصل بخادم LAN — غرفة (${roomId})`
      : status === 'connecting'
      ? 'جاري الاتصال بالخادم...'
      : status === 'room_ready'
      ? 'مزامنة محلية جاهزة (BroadcastChannel)'
      : 'وضع فردي غير متصل';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-xl rounded-2xl bg-[#181410] border border-[#c88a36]/40 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <header className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Radio className="w-5 h-5 text-[#d69f4c]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#faf6ee]">اللعب الجماعي الشبكي (LAN Multiplayer)</h2>
              <p className="text-xs text-[#b8ae9e]">انضم لغرفة مشتركة عبر خادم WebSocket وتحدث مع أصدقائك</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveModal('none');
              engine?.input.focusCanvas();
            }}
            className="min-h-[40px] min-w-[40px] rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#cbbda4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 space-y-4 overflow-y-auto text-xs">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-[#211b15] border border-white/10 p-3">
              <div className="text-[#9c907e] flex items-center gap-1">
                <Wifi className="w-3.5 h-3.5 text-[#d69f4c]" /> الحالة
              </div>
              <div className="font-bold text-[#faf6ee] mt-0.5">{statusAr}</div>
            </div>
            <div className="rounded-xl bg-[#211b15] border border-white/10 p-3">
              <div className="text-[#9c907e] flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-emerald-400" /> اللاعبون حولك
              </div>
              <div className="font-mono-num font-bold text-[#faf6ee] mt-0.5">
                {remotePlayersCount} متصل
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#211b15] border border-white/10 p-4 space-y-2.5">
            <div className="font-bold text-[#e8c474]">الاتصال بغرفة LAN عبر WebSocket</div>
            <input
              type="text"
              dir="ltr"
              value={wsUrl}
              onChange={(e) => setWsUrl(e.target.value)}
              placeholder="ws://192.168.1.10:3000/ws"
              className="w-full rounded-lg bg-[#14110e] border border-white/15 px-3 py-2 text-[#faf6ee] font-mono-num"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
                placeholder="رمز الغرفة (مثلاً: khartoum_main)"
                className="flex-1 rounded-lg bg-[#14110e] border border-white/15 px-3 py-2 text-[#faf6ee]"
              />
              {status === 'connected' ? (
                <button
                  type="button"
                  onClick={() => engine?.multiplayer.disconnectLan()}
                  className="min-h-[38px] px-4 rounded-lg bg-red-900 hover:bg-red-800 text-white font-bold cursor-pointer"
                >
                  قطع الاتصال
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    engine?.multiplayer.connectToLanServer(
                      wsUrl,
                      roomInput,
                      activePlayer.playerId,
                      activePlayer.displayName
                    );
                    engine?.audio.playUiClick();
                  }}
                  className="min-h-[38px] px-4 rounded-lg bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] font-bold cursor-pointer"
                >
                  انضمام للغرفة
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#9c907e] leading-relaxed">
              ملاحظة: في تطبيق الهاتف (APK)، يتصل الهاتف كعميل LAN بخادم Node/WebSocket يعمل على الكمبيوتر أو نفس الشبكة المحلية، أو يتزامن داخل المتصفح عبر BroadcastChannel.
            </p>
          </div>

          {/* Room Chat */}
          <div className="rounded-xl bg-[#14110e] border border-white/10 p-3.5 space-y-2.5">
            <div className="font-bold text-[#e8c474]">محادثة الغرفة</div>
            <div className="h-32 overflow-y-auto space-y-1.5 pr-1">
              {chatMessages.length === 0 ? (
                <div className="text-[#8e8270]">لا توجد رسائل بعد — أرسل تحية لأصدقائك.</div>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id} className="text-[11px] text-[#f4efe6]">
                    <span className="font-bold text-[#e8c474]">{m.displayName}: </span>
                    <span>{m.messageAr}</span>
                  </div>
                ))
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && chatInput.trim()) {
                    engine?.multiplayer.sendChat(chatInput);
                    setChatInput('');
                  }
                }}
                placeholder="اكتب رسالة بالعربية..."
                className="flex-1 rounded-lg bg-[#211b15] border border-white/15 px-3 py-2 text-[#faf6ee]"
              />
              <button
                type="button"
                onClick={() => {
                  if (chatInput.trim()) {
                    engine?.multiplayer.sendChat(chatInput);
                    setChatInput('');
                  }
                }}
                className="min-h-[38px] px-3.5 rounded-lg bg-[#c88a36] text-[#14110e] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>إرسال</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
