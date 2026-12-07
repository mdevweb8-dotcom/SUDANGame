import { useState } from 'react';
import { ArrowRight, Users } from 'lucide-react';
import {
  createDefaultPolyCustomization,
  PolyEditorCustomization,
} from '../../types/poly';
import { SUDAN_CHARACTER_PRESETS } from '../../data/sudanCharacterPresets';
import { useGameStore } from '../../state/gameStore';
import { PubgCharacterEditor } from '../character/PubgCharacterEditor';

export function CharacterCreatorScreen() {
  const activePlayer = useGameStore((s) => s.activePlayer);
  const mySudanCharacter = useGameStore((s) => s.mySudanCharacter);
  const creatorMode = useGameStore((s) => s.creatorMode);
  const creatorPresetDraft = useGameStore((s) => s.creatorPresetDraft);
  const saveAndEnterWorldWithPoly = useGameStore((s) => s.saveAndEnterWorldWithPoly);
  const createNewCharacterWithPoly = useGameStore((s) => s.createNewCharacterWithPoly);
  const setScreen = useGameStore((s) => s.setScreen);

  const isCreateMode = creatorMode === 'create' || !activePlayer;

  const [custom, setCustom] = useState<PolyEditorCustomization>(() => {
    if (isCreateMode) {
      if (creatorPresetDraft) return { ...creatorPresetDraft };
      return { ...SUDAN_CHARACTER_PRESETS[0].customization };
    }
    if (activePlayer?.character.poly) return { ...activePlayer.character.poly };
    if (mySudanCharacter) return { ...mySudanCharacter };
    return createDefaultPolyCustomization();
  });

  const handleSave = (portraitDataUrl?: string) => {
    if (isCreateMode) {
      createNewCharacterWithPoly(custom, portraitDataUrl);
    } else {
      saveAndEnterWorldWithPoly(custom, portraitDataUrl);
    }
  };

  return (
    <div className="w-full h-full bg-[#141210] text-[#ede7dd] flex flex-col overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-8 py-4 border-b border-white/8 bg-[#181512] shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setScreen(activePlayer ? 'loading' : 'charSelect')}
            className="min-h-[42px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowRight className="w-4 h-4" />
            <span>{activePlayer ? 'العودة للخرطوم' : 'رجوع'}</span>
          </button>
          <div>
            <h1 className="font-display text-lg font-bold text-[#f7f2ea]">
              {isCreateMode ? 'إنشاء شخصية جديدة' : 'تعديل الشخصية'}
            </h1>
            <p className="text-xs text-[#a69d90]">
              {isCreateMode
                ? 'اختر مجسماً جاهزاً أو خصّص الملامح بهدوء ثم أنشئ شخصيتك'
                : 'عدّل المظهر والملابس والقوام ثم احفظ التعديلات'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setScreen('charSelect')}
          className="min-h-[42px] px-4 rounded-xl bg-[#24201b] hover:bg-[#2d2822] border border-white/10 text-xs font-medium text-[#ede7dd] flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <Users className="w-4 h-4 text-[#d4a359]" />
          <span>شخصياتي والمجسمات</span>
        </button>
      </header>

      <main className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-6 lg:p-8">
        <div className="max-w-6xl mx-auto">
          <PubgCharacterEditor
            value={custom}
            onChange={setCustom}
            onSaveCharacter={handleSave}
            initialTab={isCreateMode ? 'model' : 'appearance'}
            primaryButtonLabel={
              isCreateMode ? 'إنشاء الشخصية ودخول الخرطوم' : 'حفظ التعديلات والعودة'
            }
          />
        </div>
      </main>
    </div>
  );
}
