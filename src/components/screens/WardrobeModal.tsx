import { useState } from 'react';
import { Shirt, X, CheckCircle2 } from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useGameStore } from '../../state/gameStore';
import { PolyEditorCustomization } from '../../types/poly';

interface WardrobeModalProps {
  engine: GameEngine | null;
}

const TOP_OPTIONS: PolyEditorCustomization['clothingStyle'][] = [
  'جلابية',
  'توب سوداني',
  'تيشيرت',
  'قميص',
  'بدلة',
  'ملابس عمال',
  'لبس طبيب',
  'لبس شرطة',
  'فنيلة',
];
const PANTS_OPTIONS: PolyEditorCustomization['pantsStyle'][] = ['جلابية', 'جينز', 'قماش', 'شورت'];
const SHOE_OPTIONS: PolyEditorCustomization['shoesStyle'][] = ['سفنجة', 'كوتشي', 'جزمة'];
const HAIR_OPTIONS: PolyEditorCustomization['hairStyle'][] = ['طاقية', 'كاب', 'قصير', 'كيرلي', 'طويل', 'أصلع'];
const COLORS = ['#f8fafc', '#1e293b', '#c88a36', '#166534', '#7c2d12', '#1d4ed8', '#7e22ce'];

export function WardrobeModal({ engine }: WardrobeModalProps) {
  const activePlayer = useGameStore((s) => s.activePlayer);
  const myChar = useGameStore((s) => s.mySudanCharacter);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const equipWardrobeOutfit = useGameStore((s) => s.equipWardrobeOutfit);
  const [notice, setNotice] = useState<string | null>(null);

  if (!activePlayer) return null;
  const poly = myChar ?? activePlayer.character.poly;

  const applyPatch = (patch: Parameters<typeof equipWardrobeOutfit>[0], msgAr: string) => {
    equipWardrobeOutfit(patch);
    const updated = useGameStore.getState().activePlayer;
    if (updated && engine) {
      void engine.refreshCharacterAppearance(updated.character);
    }
    engine?.audio.playUiClick();
    setNotice(msgAr);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-xl rounded-2xl bg-[#181410] border border-[#c88a36]/40 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <header className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Shirt className="w-5 h-5 text-[#d69f4c]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#faf6ee]">خزانة الملابس والمظهر الفوري</h2>
              <p className="text-xs text-[#b8ae9e]">بدّل ملابسك وألوانك مباشرة على الشخصية في العالم</p>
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
          {notice && (
            <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/40 px-4 py-2.5 text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {!poly ? (
            <div className="text-[#9c907e]">لا تتوفر بيانات تخصيص.</div>
          ) : (
            <>
              <div>
                <div className="font-bold text-[#e8c474] mb-2">الزي العلوي</div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {TOP_OPTIONS.map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => applyPatch({ clothingStyle: style }, `تم ارتداء: ${style}`)}
                      className={`min-h-[40px] rounded-lg border font-bold cursor-pointer ${
                        poly.clothingStyle === style
                          ? 'bg-[#c88a36] text-[#14110e] border-[#ffe2ad]'
                          : 'bg-[#211b15] text-[#f4efe6] border-white/15'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-bold text-[#e8c474] mb-2">السروال / البنطال</div>
                <div className="grid grid-cols-4 gap-2">
                  {PANTS_OPTIONS.map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => applyPatch({ pantsStyle: style }, `تم تغيير البنطال إلى: ${style}`)}
                      className={`min-h-[40px] rounded-lg border font-bold cursor-pointer ${
                        poly.pantsStyle === style
                          ? 'bg-[#c88a36] text-[#14110e] border-[#ffe2ad]'
                          : 'bg-[#211b15] text-[#f4efe6] border-white/15'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-bold text-[#e8c474] mb-2">الحذاء</div>
                <div className="grid grid-cols-3 gap-2">
                  {SHOE_OPTIONS.map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => applyPatch({ shoesStyle: style }, `تم اختيار الحذاء: ${style}`)}
                      className={`min-h-[40px] rounded-lg border font-bold cursor-pointer ${
                        poly.shoesStyle === style
                          ? 'bg-[#c88a36] text-[#14110e] border-[#ffe2ad]'
                          : 'bg-[#211b15] text-[#f4efe6] border-white/15'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-bold text-[#e8c474] mb-2">غطاء الرأس والشعر</div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {HAIR_OPTIONS.map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => applyPatch({ hairStyle: style }, `تم تعديل الرأس: ${style}`)}
                      className={`min-h-[40px] rounded-lg border font-bold cursor-pointer ${
                        poly.hairStyle === style
                          ? 'bg-[#c88a36] text-[#14110e] border-[#ffe2ad]'
                          : 'bg-[#211b15] text-[#f4efe6] border-white/15'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-bold text-[#e8c474] mb-2">لون الملابس</div>
                <div className="flex flex-wrap gap-2.5">
                  {COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => applyPatch({ clothingColor: hex }, 'تم تحديث لون الملابس في العالم!')}
                      className={`w-10 h-10 rounded-full border-2 cursor-pointer ${
                        poly.clothingColor === hex ? 'border-[#ffe2ad] scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
