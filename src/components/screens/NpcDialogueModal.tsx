import { useState } from 'react';
import { HeartHandshake, MessageSquare, Sparkles, X } from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useGameStore } from '../../state/gameStore';
import { formatGameClockAr } from '../../engine/world/NpcAiSystem';

interface NpcDialogueModalProps {
  engine: GameEngine | null;
}

export function NpcDialogueModal({ engine }: NpcDialogueModalProps) {
  const activeNpcId = useGameStore((s) => s.activeNpcId);
  const activePlayer = useGameStore((s) => s.activePlayer);
  const gameTimeMinutes = useGameStore((s) => s.gameTimeMinutes);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const interactWithNpcChoice = useGameStore((s) => s.interactWithNpcChoice);

  const [replyAr, setReplyAr] = useState<string | null>(null);

  if (!activePlayer || !activeNpcId || !engine) return null;
  const profile = engine.world.buildings.npcAi.profiles.get(activeNpcId);
  if (!profile) return null;

  const rel =
    activePlayer.npcRelationships?.[activeNpcId] ??
    engine.world.buildings.npcAi.getDefaultRelationship(activeNpcId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-2xl bg-[#181410] border border-[#c88a36]/45 shadow-2xl overflow-hidden">
        <header className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <MessageSquare className="w-5 h-5 text-[#d69f4c]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#faf6ee]">{profile.nameAr}</h2>
              <p className="text-xs text-[#b8ae9e]">
                {profile.roleAr} · الساعة {formatGameClockAr(gameTimeMinutes)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveModal('none');
              engine.input.focusCanvas();
            }}
            className="min-h-[40px] min-w-[40px] rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#cbbda4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 space-y-4 text-xs overflow-y-auto">
          {/* Affinity & Relationship Memory */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-[#211b15] border border-white/10 p-3">
              <div className="flex items-center justify-between text-[#cbbda4] mb-1">
                <span className="inline-flex items-center gap-1">
                  <HeartHandshake className="w-3.5 h-3.5 text-rose-400" /> المودة
                </span>
                <span className="font-mono-num font-bold text-[#faf6ee]">{rel.affinity}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-rose-400" style={{ width: `${rel.affinity}%` }} />
              </div>
            </div>

            <div className="rounded-xl bg-[#211b15] border border-white/10 p-3">
              <div className="flex items-center justify-between text-[#cbbda4] mb-1">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" /> الثقة ({rel.lastMoodAr})
                </span>
                <span className="font-mono-num font-bold text-[#faf6ee]">{rel.trust}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${rel.trust}%` }} />
              </div>
            </div>
          </div>

          {rel.memories.length > 0 && (
            <div className="rounded-xl bg-[#14110e] border border-white/10 px-3.5 py-2.5">
              <div className="text-[11px] font-bold text-[#e8c474] mb-1">ما يتذكره عنك:</div>
              <div className="text-[11px] text-[#cbbda4]">{rel.memories[0]}</div>
            </div>
          )}

          {replyAr && (
            <div className="rounded-xl bg-[#261f18] border border-[#c88a36]/45 p-3.5 text-sm text-[#faf6ee] leading-relaxed">
              «{replyAr}»
            </div>
          )}

          <div className="space-y-2">
            {profile.dialogueOptions.map((choice) => (
              <button
                key={choice.id}
                type="button"
                onClick={() => {
                  const res = interactWithNpcChoice(activeNpcId, choice);
                  if (res.ok) {
                    engine.audio.playSuccessTone();
                    setReplyAr(choice.replyAr);
                  } else {
                    engine.audio.playErrorTone();
                    setReplyAr(res.errorAr || 'تعذر تنفيذ الخيار.');
                  }
                }}
                className="w-full text-right min-h-[42px] px-4 py-2.5 rounded-xl bg-[#211b15] hover:bg-[#2c241c] border border-white/15 hover:border-[#c88a36] text-[#faf6ee] font-semibold cursor-pointer"
              >
                {choice.textAr}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
