import { useRef, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import {
  DEFAULT_FACE_FEATURES,
  POLY_CLOTHING_COLORS,
  POLY_CLOTHING_OPTIONS,
  POLY_HAIR_COLORS,
  POLY_HAIR_OPTIONS,
  POLY_MUSTACHE_OPTIONS,
  POLY_PANTS_OPTIONS,
  POLY_SHOES_OPTIONS,
  POLY_SKIN_COLORS,
  PolyEditorCustomization,
} from '../../types/poly';
import { SUDAN_CHARACTER_PRESETS } from '../../data/sudanCharacterPresets';
import {
  CharacterPreviewCanvas,
  CharacterPreviewHandle,
  PreviewAngle,
  PreviewPose,
} from '../viewport/CharacterPreviewCanvas';

type EditorTab = 'model' | 'appearance' | 'outfit' | 'body';

interface PubgCharacterEditorProps {
  value: PolyEditorCustomization;
  onChange: (next: PolyEditorCustomization) => void;
  onSaveCharacter: (portraitDataUrl?: string) => void;
  primaryButtonLabel?: string;
  initialTab?: EditorTab;
}

export function PubgCharacterEditor({
  value,
  onChange,
  onSaveCharacter,
  primaryButtonLabel = 'حفظ شخصيتي',
  initialTab = 'appearance',
}: PubgCharacterEditorProps) {
  const previewRef = useRef<CharacterPreviewHandle | null>(null);
  const [activeTab, setActiveTab] = useState<EditorTab>(initialTab);
  const [pose, setPose] = useState<PreviewPose>('Idle');
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [modelErrorAr, setModelErrorAr] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const patch = (partial: Partial<PolyEditorCustomization>) => {
    onChange({ ...value, ...partial });
  };

  const handleSave = () => {
    const portrait = previewRef.current?.capturePortrait();
    setSavedToast('تم الحفظ بنجاح — جاري التحضير...');
    window.setTimeout(() => {
      onSaveCharacter(portrait);
    }, 350);
  };

  const angles: { id: PreviewAngle; labelAr: string }[] = [
    { id: 'front', labelAr: 'أمام' },
    { id: 'face', labelAr: 'الوجه' },
    { id: 'side', labelAr: 'جانب' },
    { id: 'back', labelAr: 'خلف' },
  ];

  const poses: { id: PreviewPose; labelAr: string }[] = [
    { id: 'Idle', labelAr: 'وقوف' },
    { id: 'Walking', labelAr: 'مشي' },
    { id: 'Talking', labelAr: 'حديث' },
  ];

  const tabs: { id: EditorTab; labelAr: string }[] = [
    { id: 'model', labelAr: 'المجسم الجاهز' },
    { id: 'appearance', labelAr: 'الوجه والشعر' },
    { id: 'outfit', labelAr: 'الملابس والحذاء' },
    { id: 'body', labelAr: 'القوام والملامح' },
  ];

  return (
    <div className="rounded-2xl bg-[#1b1815] border border-white/10 overflow-hidden shadow-xl">
      {savedToast && (
        <div
          role="status"
          className="bg-emerald-950/75 border-b border-emerald-500/30 px-4 py-2.5 text-center text-sm font-medium text-emerald-200"
        >
          {savedToast}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Calm 3D Studio Preview with Clean Bottom Control Strip */}
        <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col gap-3 border-b lg:border-b-0 lg:border-l border-white/10 bg-[#151310]">
          <div className="h-[290px] sm:h-[370px] lg:h-[460px] relative">
            <CharacterPreviewCanvas
              ref={previewRef}
              polyConfig={value}
              pose={pose}
              autoRotate={autoRotate}
              onModelStatusChange={(loading, err) => {
                setIsModelLoading(loading);
                setModelErrorAr(err);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1 rounded-xl bg-[#1f1c18] p-1 border border-white/8">
              {angles.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => previewRef.current?.setCameraAngle(a.id)}
                  className="min-h-[36px] px-2.5 rounded-lg text-xs text-[#cfc6b8] hover:bg-white/8 hover:text-[#f5efe6] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {a.labelAr}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-[#1f1c18] p-1 border border-white/8">
              {poses.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPose(p.id)}
                  className={`min-h-[36px] px-2.5 rounded-lg text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    pose === p.id
                      ? 'bg-[#d4a359] text-[#141210] font-semibold'
                      : 'text-[#b5aca0] hover:text-[#f5efe6]'
                  }`}
                >
                  {p.labelAr}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setAutoRotate((a) => !a)}
                aria-label="تدوير تلقائي"
                title="تدوير تلقائي"
                className={`min-h-[36px] min-w-[36px] px-2 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  autoRotate
                    ? 'bg-[#d4a359]/20 text-[#e8c474]'
                    : 'text-[#8e8579] hover:text-[#e6dfd4]'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Calm Tabbed Controls (One Uncluttered Group at a Time) */}
        <div className="lg:col-span-7 p-4 sm:p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            {/* Character Name */}
            <div>
              <label
                htmlFor="char-name-input"
                className="block text-xs font-medium text-[#b8afa2] mb-2"
              >
                اسم الشخصية
              </label>
              <input
                id="char-name-input"
                type="text"
                dir="auto"
                value={value.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder="مثال: ود الخرطوم، محمد، آمنة..."
                className="w-full min-h-[46px] rounded-xl bg-[#141210] border border-white/12 focus:border-[#d4a359] outline-none px-4 text-sm text-[#f5efe6] placeholder:text-[#70685e]"
              />
            </div>

            {/* Clean Segmented Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#141210] border border-white/8">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[42px] px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-[#2a241e] text-[#f4dfb9] border border-[#d4a359]/35'
                      : 'text-[#a69d90] hover:text-[#ede7dd]'
                  }`}
                >
                  {tab.labelAr}
                </button>
              ))}
            </div>

            {/* Tab 1: Ready-Made 3D Model Picker */}
            {activeTab === 'model' && (
              <div className="space-y-3 pt-1">
                <p className="text-xs text-[#a69d90]">
                  اختر أي مجسم جاهز لتظهر معالمه مباشرة في العرض ثلاثي الأبعاد:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-2 gap-2.5 max-h-[300px] overflow-y-auto custom-scroll pl-1">
                  {SUDAN_CHARACTER_PRESETS.map((preset) => {
                    const isSelected = value.assetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...preset.customization,
                            name: value.name.trim() ? value.name : preset.customization.name,
                          })
                        }
                        className={`min-h-[54px] px-3.5 py-2.5 rounded-xl border text-right flex items-center gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#27211a] border-[#d4a359]/60 text-[#faf5ec]'
                            : 'bg-[#161411] border-white/8 text-[#cfc6b8] hover:border-white/20'
                        }`}
                      >
                        <div className="w-8 h-8 rounded-lg bg-[#100e0c] border border-white/10 flex flex-col items-center justify-center shrink-0">
                          <span
                            className="w-3.5 h-3.5 rounded-full"
                            style={{ backgroundColor: preset.customization.skinColor }}
                          />
                          <span
                            className="w-5 h-2 rounded-t mt-0.5"
                            style={{ backgroundColor: preset.customization.clothingColor }}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">{preset.titleAr}</div>
                          <div className="text-[11px] text-[#9b9285] truncate">{preset.roleAr}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tab 2: Face, Skin, Hair & Beard */}
            {activeTab === 'appearance' && (
              <div className="space-y-5 pt-1">
                <div>
                  <label className="block text-xs font-medium text-[#b8afa2] mb-2.5">
                    لون البشرة
                  </label>
                  <div className="grid grid-cols-4 gap-2.5">
                    {POLY_SKIN_COLORS.map((sc) => (
                      <button
                        key={sc.hex}
                        type="button"
                        onClick={() => patch({ skinColor: sc.hex })}
                        className={`min-h-[48px] px-2 py-2 rounded-xl border flex items-center justify-center gap-2 text-xs cursor-pointer transition-colors ${
                          value.skinColor === sc.hex
                            ? 'border-[#d4a359] bg-[#27211a] text-[#faf5ec] font-medium'
                            : 'border-white/8 bg-[#161411] text-[#a69d90] hover:border-white/20'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-white/25 shrink-0"
                          style={{ backgroundColor: sc.hex }}
                        />
                        <span>{sc.labelAr}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-white/8 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-medium text-[#b8afa2]">الشعر والرأس</label>
                    <div className="flex items-center gap-1.5">
                      {POLY_HAIR_COLORS.map((hc) => (
                        <button
                          key={hc.hex}
                          type="button"
                          onClick={() => patch({ hairColor: hc.hex })}
                          className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] flex items-center gap-1.5 cursor-pointer ${
                            value.hairColor === hc.hex
                              ? 'border-[#d4a359] bg-[#27211a] text-[#faf5ec]'
                              : 'border-white/8 bg-[#161411] text-[#a69d90]'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-white/25"
                            style={{ backgroundColor: hc.hex }}
                          />
                          <span>{hc.labelAr}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {POLY_HAIR_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => patch({ hairStyle: opt })}
                        className={`min-h-[44px] rounded-xl border text-xs cursor-pointer transition-colors ${
                          value.hairStyle === opt
                            ? 'border-[#d4a359] bg-[#27211a] text-[#faf5ec] font-medium'
                            : 'border-white/8 bg-[#161411] text-[#a69d90] hover:text-[#faf5ec]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-white/8">
                  <label className="block text-xs font-medium text-[#b8afa2] mb-2.5">
                    الشارب واللحية
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {POLY_MUSTACHE_OPTIONS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => patch({ mustacheStyle: m })}
                        className={`min-h-[44px] px-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                          value.mustacheStyle === m
                            ? 'border-[#d4a359] bg-[#27211a] text-[#faf5ec] font-medium'
                            : 'border-white/8 bg-[#161411] text-[#a69d90]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Clothing, Color, Pants & Shoes */}
            {activeTab === 'outfit' && (
              <div className="space-y-5 pt-1">
                <div>
                  <label className="block text-xs font-medium text-[#b8afa2] mb-2.5">
                    الزي والملابس
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {POLY_CLOTHING_OPTIONS.map((cl) => (
                      <button
                        key={cl}
                        type="button"
                        onClick={() =>
                          patch({
                            clothingStyle: cl,
                            pantsStyle:
                              cl === 'جلابية' || cl === 'توب سوداني'
                                ? 'جلابية'
                                : value.pantsStyle === 'جلابية'
                                ? 'قماش'
                                : value.pantsStyle,
                          })
                        }
                        className={`min-h-[44px] px-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                          value.clothingStyle === cl
                            ? 'border-[#d4a359] bg-[#27211a] text-[#faf5ec] font-medium'
                            : 'border-white/8 bg-[#161411] text-[#a69d90] hover:text-[#faf5ec]'
                        }`}
                      >
                        {cl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-white/8">
                  <label className="block text-xs font-medium text-[#b8afa2] mb-2.5">
                    لون الملابس
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {POLY_CLOTHING_COLORS.map((cc) => (
                      <button
                        key={cc.hex}
                        type="button"
                        onClick={() => patch({ clothingColor: cc.hex })}
                        className={`min-h-[42px] px-2 rounded-xl border text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                          value.clothingColor === cc.hex
                            ? 'border-[#d4a359] bg-[#27211a] text-[#faf5ec] font-medium'
                            : 'border-white/8 bg-[#161411] text-[#a69d90]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0"
                          style={{ backgroundColor: cc.hex }}
                        />
                        <span>{cc.labelAr}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-white/8">
                  <div>
                    <label className="block text-xs font-medium text-[#b8afa2] mb-2">
                      البنطلون
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {POLY_PANTS_OPTIONS.map((pt) => (
                        <button
                          key={pt}
                          type="button"
                          onClick={() => patch({ pantsStyle: pt })}
                          className={`min-h-[42px] rounded-xl border text-xs cursor-pointer ${
                            value.pantsStyle === pt
                              ? 'border-[#d4a359] bg-[#27211a] text-[#faf5ec] font-medium'
                              : 'border-white/8 bg-[#161411] text-[#a69d90]'
                          }`}
                        >
                          {pt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#b8afa2] mb-2">
                      الحذاء
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {POLY_SHOES_OPTIONS.map((sh) => (
                        <button
                          key={sh}
                          type="button"
                          onClick={() => patch({ shoesStyle: sh })}
                          className={`min-h-[42px] rounded-xl border text-xs cursor-pointer ${
                            value.shoesStyle === sh
                              ? 'border-[#d4a359] bg-[#27211a] text-[#faf5ec] font-medium'
                              : 'border-white/8 bg-[#161411] text-[#a69d90]'
                          }`}
                        >
                          {sh}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Body Proportions & Face Sliders */}
            {activeTab === 'body' && (
              <div className="space-y-5 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#161411] border border-white/8 p-4">
                    <div className="flex items-center justify-between text-xs mb-2.5">
                      <span className="text-[#cfc6b8]">الطول</span>
                      <span className="font-mono-num text-[#e8c474]">
                        {value.heightScale.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.9}
                      max={1.15}
                      step={0.01}
                      value={value.heightScale}
                      onChange={(e) => patch({ heightScale: Number(e.target.value) })}
                      className="w-full accent-[#d4a359]"
                    />
                  </div>

                  <div className="rounded-xl bg-[#161411] border border-white/8 p-4">
                    <div className="flex items-center justify-between text-xs mb-2.5">
                      <span className="text-[#cfc6b8]">البنية والحجم</span>
                      <span className="font-mono-num text-[#e8c474]">
                        {value.bulkScale.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.85}
                      max={1.25}
                      step={0.01}
                      value={value.bulkScale}
                      onChange={(e) => patch({ bulkScale: Number(e.target.value) })}
                      className="w-full accent-[#d4a359]"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-white/8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { key: 'eyeScale' as const, label: 'حجم العيون', min: 0.75, max: 1.35, step: 0.02 },
                    { key: 'browTilt' as const, label: 'ميل الحواجب', min: -0.28, max: 0.28, step: 0.02 },
                    { key: 'jawWidth' as const, label: 'عرض الفك', min: 0.8, max: 1.25, step: 0.02 },
                    { key: 'headScale' as const, label: 'حجم الرأس', min: 0.88, max: 1.15, step: 0.01 },
                  ].map((slider) => {
                    const ff = { ...DEFAULT_FACE_FEATURES, ...(value.faceFeatures ?? {}) };
                    const cur = ff[slider.key];
                    return (
                      <div
                        key={slider.key}
                        className="rounded-xl bg-[#161411] border border-white/8 p-3.5"
                      >
                        <div className="flex items-center justify-between text-xs mb-2">
                          <span className="text-[#cfc6b8]">{slider.label}</span>
                          <span className="font-mono-num text-[#e8c474]">{cur.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={slider.min}
                          max={slider.max}
                          step={slider.step}
                          value={cur}
                          onChange={(e) =>
                            patch({
                              faceFeatures: {
                                ...ff,
                                [slider.key]: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-[#d4a359]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Primary Confirm CTA */}
          <div className="pt-4 border-t border-white/8">
            <button
              type="button"
              disabled={isModelLoading || Boolean(modelErrorAr)}
              onClick={handleSave}
              className="w-full min-h-[50px] px-6 rounded-xl bg-[#d4a359] hover:bg-[#c39247] disabled:opacity-45 disabled:cursor-not-allowed text-[#141210] text-sm sm:text-base font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Check className="w-5 h-5" />
              <span>{primaryButtonLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
