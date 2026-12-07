import { ArrowRight, Play, Plus, Trash2, User, Edit3 } from 'lucide-react';
import {
  SUDAN_CHARACTER_PRESETS,
  SudanCharacterPreset,
} from '../../data/sudanCharacterPresets';
import { useGameStore } from '../../state/gameStore';

export function CharacterSelectScreen() {
  const characters = useGameStore((s) => s.characters);
  const activePlayer = useGameStore((s) => s.activePlayer);
  const selectCharacterForPlay = useGameStore((s) => s.selectCharacterForPlay);
  const deleteCharacterById = useGameStore((s) => s.deleteCharacterById);
  const createNewCharacterWithPoly = useGameStore((s) => s.createNewCharacterWithPoly);
  const openNewCharacterCreator = useGameStore((s) => s.openNewCharacterCreator);
  const openMyCharacterEditor = useGameStore((s) => s.openMyCharacterEditor);
  const setScreen = useGameStore((s) => s.setScreen);

  const handleEditSaved = (playerId: string) => {
    const found = characters.find((c) => c.playerId === playerId);
    if (!found) return;
    useGameStore.setState({
      activePlayer: found,
      mySudanCharacter: found.character.poly ?? useGameStore.getState().mySudanCharacter,
    });
    openMyCharacterEditor();
  };

  const handleInstantCreatePreset = (preset: SudanCharacterPreset) => {
    createNewCharacterWithPoly({ ...preset.customization });
  };

  return (
    <div className="w-full h-full bg-[#141210] text-[#ede7dd] flex flex-col overflow-hidden">
      {/* Calm Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-8 py-4 border-b border-white/8 bg-[#181512] shrink-0">
        <div className="flex items-center gap-3">
          {activePlayer && (
            <button
              type="button"
              onClick={() => setScreen('loading')}
              className="min-h-[42px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowRight className="w-4 h-4" />
              <span>رجوع للخرطوم</span>
            </button>
          )}
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-[#f7f2ea]">
              الشخصيات والمجسمات الجاهزة
            </h1>
            <p className="text-xs text-[#a69d90]">
              ادخل بشخصية محفوظة أو أنشئ شخصية جديدة فوراً من المجسمات الجاهزة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openNewCharacterCreator()}
            className="min-h-[42px] px-4 rounded-xl bg-[#d4a359] hover:bg-[#c39247] text-[#141210] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء شخصية جديدة</span>
          </button>

          {activePlayer && (
            <button
              type="button"
              onClick={() => setScreen('mainMenu')}
              className="min-h-[42px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-[#dfd7ca] cursor-pointer whitespace-nowrap"
            >
              القائمة الرئيسية
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-8 space-y-10">
        <div className="max-w-6xl mx-auto space-y-10">
          {/* Saved Characters */}
          {characters.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/8">
                <h2 className="font-display text-base sm:text-lg font-bold text-[#f7f2ea]">
                  شخصياتي المحفوظة ({characters.length})
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {characters.map((ch) => {
                  const isCurrent = activePlayer?.playerId === ch.playerId;
                  return (
                    <div
                      key={ch.playerId}
                      className={`rounded-2xl p-4 border transition-colors flex flex-col gap-4 ${
                        isCurrent
                          ? 'bg-[#1f1b16] border-[#d4a359]/50'
                          : 'bg-[#1a1714] border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#12100e] border border-white/10 shrink-0 flex items-center justify-center">
                          {ch.character.portraitDataUrl ? (
                            <img
                              src={ch.character.portraitDataUrl}
                              alt={ch.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-6 h-6 text-[#d4a359]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-[#f7f2ea] truncate">
                            {ch.displayName}
                          </div>
                          <div className="text-xs text-[#a69d90] truncate mt-0.5">
                            المستوى {ch.level} · الخرطوم
                          </div>
                          <div className="text-xs font-mono-num text-[#d4a359] mt-0.5">
                            {ch.money.toLocaleString()} SDG
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t border-white/8">
                        <button
                          type="button"
                          onClick={() => selectCharacterForPlay(ch.playerId)}
                          className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#d4a359] hover:bg-[#c39247] text-[#141210] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>دخول</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditSaved(ch.playerId)}
                          className="min-h-[42px] px-3 rounded-xl bg-[#24201b] hover:bg-[#2e2923] border border-white/10 text-xs text-[#ede7dd] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#d4a359]" />
                          <span>تعديل</span>
                        </button>
                        {characters.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteCharacterById(ch.playerId)}
                            aria-label={`حذف ${ch.displayName}`}
                            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#241b1a] hover:bg-red-950/60 border border-white/10 text-[#b5aca0] hover:text-red-300 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Ready-Made Models Gallery for Creating a New Character */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/8">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#f7f2ea]">
                  إنشاء شخصية جديدة بمجسم جاهز
                </h2>
                <p className="text-xs text-[#a69d90] mt-0.5">
                  اختر أي مجسم جاهز للعب مباشرة أو تخصيصه قبل الدخول
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {SUDAN_CHARACTER_PRESETS.map((preset) => (
                <div
                  key={preset.id}
                  className="rounded-2xl bg-[#1a1714] border border-white/10 hover:border-[#d4a359]/45 p-3.5 flex flex-col justify-between gap-3.5 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="w-full aspect-[4/3] rounded-xl bg-[#12100e] border border-white/6 flex flex-col items-center justify-center p-3">
                      <div
                        className="w-10 h-10 rounded-full border border-white/20 mb-1.5"
                        style={{ backgroundColor: preset.customization.skinColor }}
                      />
                      <div
                        className="w-16 h-8 rounded-t-2xl border border-white/15"
                        style={{ backgroundColor: preset.customization.clothingColor }}
                      />
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#f7f2ea] truncate">
                        {preset.titleAr}
                      </div>
                      <div className="text-xs text-[#a69d90] truncate mt-0.5">
                        {preset.roleAr}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-white/8">
                    <button
                      type="button"
                      onClick={() => openNewCharacterCreator({ ...preset.customization })}
                      className="min-h-[38px] px-2 rounded-lg bg-[#24201b] hover:bg-[#2f2a24] border border-white/10 text-[11px] font-medium text-[#ede7dd] cursor-pointer whitespace-nowrap"
                    >
                      تخصيص
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInstantCreatePreset(preset)}
                      className="min-h-[38px] px-2 rounded-lg bg-[#d4a359] hover:bg-[#c39247] text-[#141210] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      إنشاء ولعب
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
