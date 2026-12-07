import { useRef, useState } from 'react';
import {
  Activity,
  Bone,
  Camera,
  Eye,
  Grid,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Shirt,
  Smile,
  X,
} from 'lucide-react';
import {
  POLY_CLOTHING_COLORS,
  POLY_CLOTHING_OPTIONS,
  POLY_HAIR_OPTIONS,
  POLY_SKIN_COLORS,
  PolyEditorCustomization,
} from '../../types/poly';
import { SUDAN_CHARACTER_PRESETS } from '../../data/sudanCharacterPresets';
import { useGameStore } from '../../state/gameStore';
import { HumanoidClipName } from '../../engine/character/ProceduralAnimationClips';
import { FaceExpressionState } from '../../engine/character/ProceduralFaceTexture';
import {
  CharacterGeometryStats,
  CharacterPreviewCanvas,
  CharacterPreviewHandle,
  PreviewAngle,
} from '../viewport/CharacterPreviewCanvas';

interface CameraBtn {
  id: PreviewAngle;
  labelAr: string;
}

const CAMERA_ANGLES: CameraBtn[] = [
  { id: 'front', labelAr: 'أمام' },
  { id: 'three_quarter', labelAr: '45°' },
  { id: 'side', labelAr: 'جانب' },
  { id: 'back', labelAr: 'خلف' },
  { id: 'face', labelAr: 'الوجه' },
  { id: 'joints', labelAr: 'المفاصل' },
];

interface PoseTestBtn {
  clip: HumanoidClipName;
  labelAr: string;
  group: 'core' | 'joints';
}

const POSE_TESTS: PoseTestBtn[] = [
  { clip: 'apose', labelAr: 'A-Pose', group: 'core' },
  { clip: 'idle', labelAr: 'Idle (تنفس هادئ)', group: 'core' },
  { clip: 'walk', labelAr: 'Walking (مشي)', group: 'core' },
  { clip: 'run', labelAr: 'Running (جري)', group: 'core' },
  { clip: 'sit', labelAr: 'Sitting (جلوس)', group: 'core' },
  { clip: 'talk', labelAr: 'Talking (حديث)', group: 'core' },
  { clip: 'knee_bend', labelAr: 'ثني الركبتين', group: 'joints' },
  { clip: 'arm_raise', labelAr: 'تحريك الذراعين', group: 'joints' },
  { clip: 'body_twist', labelAr: 'دوران الجسم', group: 'joints' },
  { clip: 'head_look', labelAr: 'تحريك الرأس', group: 'joints' },
];

const EXPRESSION_TESTS: { id: FaceExpressionState | null; labelAr: string }[] = [
  { id: null, labelAr: 'تلقائي' },
  { id: 'closed', labelAr: 'فم مغلق' },
  { id: 'slightly_open', labelAr: 'مفتوح قليلاً' },
  { id: 'talking_open', labelAr: 'كلام' },
];

export function CharacterTestStudioModal() {
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const mySudanCharacter = useGameStore((s) => s.mySudanCharacter);

  const previewRef = useRef<CharacterPreviewHandle | null>(null);
  const [config, setConfig] = useState<PolyEditorCustomization>(() =>
    mySudanCharacter
      ? { ...mySudanCharacter }
      : { ...SUDAN_CHARACTER_PRESETS[0].customization }
  );
  const [activeAngle, setActiveAngle] = useState<PreviewAngle>('three_quarter');
  const [testClip, setTestClip] = useState<HumanoidClipName>('apose');
  const [faceExpr, setFaceExpr] = useState<FaceExpressionState | null>('closed');
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [showJointMarkers, setShowJointMarkers] = useState(false);
  const [rotationDir, setRotationDir] = useState<-1 | 0 | 1>(0);
  const [stats, setStats] = useState<CharacterGeometryStats>({
    meshes: 0,
    triangles: 0,
    bones: 20,
  });

  const handleSelectAngle = (angle: PreviewAngle) => {
    setActiveAngle(angle);
    previewRef.current?.setCameraAngle(angle);
    if (angle === 'joints') {
      setShowJointMarkers(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0c0a08]/95 flex flex-col overflow-hidden text-[#f4efe6]"
      role="dialog"
      aria-label="وضع اختبار وفحص جودة الشخصيات"
    >
      {/* Top Diagnostic Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[#15110d] border-b border-[#c88a36]/30 shrink-0">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#d69f4c]" />
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#faf6ee]">
              استوديو فحص جودة الشخصيات (Offline Procedural Lab)
            </h2>
            <p className="text-[11px] text-[#cbbda4]">
              فحص التشريح والمنحنيات والهيكل العظمي والملامح والملابس محلياً دون إنترنت
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[#0e0b08] border border-white/10 text-xs font-mono-num">
            <span>
              المضلعات:{' '}
              <strong className="text-[#e8c474]">{stats.triangles.toLocaleString()}</strong>
            </span>
            <span className="text-white/20">|</span>
            <span>
              الأجزاء: <strong className="text-[#e8c474]">{stats.meshes}</strong>
            </span>
            <span className="text-white/20">|</span>
            <span>
              العظام: <strong className="text-[#e8c474]">{stats.bones}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="min-h-[38px] px-3.5 rounded-lg bg-white/10 hover:bg-red-500/25 border border-white/15 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>إغلاق</span>
          </button>
        </div>
      </header>

      {/* Main Split Body */}
      <div className="flex-1 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* 3D Viewport Column */}
        <div className="lg:col-span-7 p-4 flex flex-col gap-3 bg-[#110e0b] min-h-[420px] lg:h-full">
          <div className="flex-1 min-h-[360px] relative">
            <CharacterPreviewCanvas
              ref={previewRef}
              polyConfig={config}
              pose="Idle"
              forcedTestClip={testClip}
              forcedFaceExpression={faceExpr}
              showSkeleton={showSkeleton}
              wireframe={wireframe}
              showJointMarkers={showJointMarkers}
              rotationDir={rotationDir}
              autoRotate={false}
              onStats={setStats}
            />

            {/* Top viewport tools */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onMouseDown={() => setRotationDir(-1)}
                  onMouseUp={() => setRotationDir(0)}
                  onMouseLeave={() => setRotationDir(0)}
                  onClick={() => previewRef.current?.rotateBy(-Math.PI / 6)}
                  className="min-h-[34px] px-2.5 rounded-lg bg-[#14110e]/95 hover:bg-[#c88a36] hover:text-[#14110e] border border-white/15 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>يمين</span>
                </button>
                <button
                  type="button"
                  onMouseDown={() => setRotationDir(1)}
                  onMouseUp={() => setRotationDir(0)}
                  onMouseLeave={() => setRotationDir(0)}
                  onClick={() => previewRef.current?.rotateBy(Math.PI / 6)}
                  className="min-h-[34px] px-2.5 rounded-lg bg-[#14110e]/95 hover:bg-[#c88a36] hover:text-[#14110e] border border-white/15 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <span>يسار</span>
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowSkeleton((v) => !v)}
                  className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    showSkeleton
                      ? 'bg-[#c88a36] text-[#14110e] border-[#c88a36]'
                      : 'bg-[#14110e]/95 text-[#e7dec9] border-white/15'
                  }`}
                >
                  <Bone className="w-3.5 h-3.5" />
                  <span>إظهار العظام</span>
                </button>

                <button
                  type="button"
                  onClick={() => setWireframe((v) => !v)}
                  className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    wireframe
                      ? 'bg-[#c88a36] text-[#14110e] border-[#c88a36]'
                      : 'bg-[#14110e]/95 text-[#e7dec9] border-white/15'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>الشبكة</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowJointMarkers((v) => !v)}
                  className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    showJointMarkers
                      ? 'bg-[#c88a36] text-[#14110e] border-[#c88a36]'
                      : 'bg-[#14110e]/95 text-[#e7dec9] border-white/15'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>نقاط المفاصل</span>
                </button>
              </div>
            </div>

            {/* Bottom Camera Angle Bar */}
            <div className="absolute bottom-3 left-3 right-3 flex justify-center pointer-events-none">
              <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-[#14110e]/95 border border-white/15 rounded-xl p-1.5">
                <span className="text-[11px] text-[#d69f4c] font-bold px-2 flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5" />
                  الزاوية:
                </span>
                {CAMERA_ANGLES.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => handleSelectAngle(a.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      activeAngle === a.id
                        ? 'bg-[#c88a36] text-[#14110e]'
                        : 'text-[#e7dec9] hover:bg-white/10'
                    }`}
                  >
                    {a.labelAr}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Controls Column */}
        <div className="lg:col-span-5 p-4 sm:p-5 space-y-5 lg:overflow-y-auto custom-scroll bg-[#15110d] border-t lg:border-t-0 lg:border-r border-white/10">
          {/* 1. Pose & Joint Articulation Tests */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#e8c474]">
              <Activity className="w-4 h-4" />
              <span>اختبار الحركات والمفاصل (AnimationMixer + Skeleton)</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {POSE_TESTS.map((item) => (
                <button
                  key={item.clip}
                  type="button"
                  onClick={() => setTestClip(item.clip)}
                  className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    testClip === item.clip
                      ? 'bg-[#c88a36] text-[#14110e] border-[#c88a36]'
                      : 'bg-[#1c1712] text-[#e7dec9] border-white/10 hover:border-[#c88a36]/50'
                  }`}
                >
                  {item.labelAr}
                </button>
              ))}
            </div>
          </section>

          {/* 2. Facial Expression & Morph Target Tests */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-[#e8c474]">
                <Smile className="w-4 h-4" />
                <span>اختبار ملامح الوجه وتعبيراته (CanvasTexture + Morph)</span>
              </div>
              <button
                type="button"
                onClick={() => handleSelectAngle('face')}
                className="text-[11px] text-[#d69f4c] underline cursor-pointer"
              >
                تقريب على الوجه
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {EXPRESSION_TESTS.map((expr) => (
                <button
                  key={String(expr.id)}
                  type="button"
                  onClick={() => setFaceExpr(expr.id)}
                  className={`min-h-[36px] px-2 rounded-xl border text-xs cursor-pointer ${
                    faceExpr === expr.id
                      ? 'bg-[#c88a36]/25 text-white border-[#c88a36] font-bold'
                      : 'bg-[#1c1712] text-[#cbbda4] border-white/10'
                  }`}
                >
                  {expr.labelAr}
                </button>
              ))}
            </div>
          </section>

          {/* 3. Full Clothing Registry Switcher */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#e8c474]">
              <Shirt className="w-4 h-4" />
              <span>اختبار جميع الملابس السودانية والمهنية</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {POLY_CLOTHING_OPTIONS.map((cl) => (
                <button
                  key={cl}
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      clothingStyle: cl,
                      pantsStyle:
                        cl === 'جلابية' || cl === 'توب سوداني'
                          ? 'جلابية'
                          : prev.pantsStyle === 'جلابية'
                          ? 'قماش'
                          : prev.pantsStyle,
                    }))
                  }
                  className={`min-h-[36px] px-2 rounded-xl border text-xs cursor-pointer ${
                    config.clothingStyle === cl
                      ? 'bg-[#c88a36]/25 text-white border-[#c88a36] font-bold'
                      : 'bg-[#1c1712] text-[#cbbda4] border-white/10'
                  }`}
                >
                  {cl}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {POLY_CLOTHING_COLORS.map((cc) => (
                <button
                  key={cc.hex}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, clothingColor: cc.hex }))}
                  className={`px-2 py-1 rounded-lg border text-[11px] flex items-center gap-1 cursor-pointer ${
                    config.clothingColor === cc.hex
                      ? 'border-[#c88a36] bg-[#c88a36]/20 text-white font-bold'
                      : 'border-white/10 bg-[#1c1712] text-[#b8ae9e]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-white/30"
                    style={{ backgroundColor: cc.hex }}
                  />
                  <span>{cc.labelAr}</span>
                </button>
              ))}
            </div>
          </section>

          {/* 4. Skin Tone & Headwear Quick Checks */}
          <section className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-[11px] font-bold text-[#e8c474] mb-1.5">لون البشرة</span>
              <div className="grid grid-cols-2 gap-1.5">
                {POLY_SKIN_COLORS.map((sc) => (
                  <button
                    key={sc.hex}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, skinColor: sc.hex }))}
                    className={`py-1.5 px-2 rounded-lg border text-[11px] flex items-center gap-1.5 cursor-pointer ${
                      config.skinColor === sc.hex
                        ? 'border-[#c88a36] bg-[#c88a36]/20 text-white font-bold'
                        : 'border-white/10 bg-[#1c1712] text-[#b8ae9e]'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-white/30"
                      style={{ backgroundColor: sc.hex }}
                    />
                    <span>{sc.labelAr}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-bold text-[#e8c474] mb-1.5">الشعر / الرأس</span>
              <div className="grid grid-cols-2 gap-1.5">
                {POLY_HAIR_OPTIONS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, hairStyle: h }))}
                    className={`py-1.5 px-2 rounded-lg border text-[11px] cursor-pointer ${
                      config.hairStyle === h
                        ? 'border-[#c88a36] bg-[#c88a36]/20 text-white font-bold'
                        : 'border-white/10 bg-[#1c1712] text-[#b8ae9e]'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 5. Ready-made Sudan Preset Switcher */}
          <section className="space-y-2">
            <span className="block text-xs font-bold text-[#e8c474]">
              شخصيات سودانية جاهزة للاختبار السريع
            </span>
            <div className="grid grid-cols-2 gap-2">
              {SUDAN_CHARACTER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setConfig({ ...preset.customization })}
                  className={`p-2 rounded-xl border text-right cursor-pointer ${
                    config.assetId === preset.id
                      ? 'bg-[#c88a36]/20 border-[#c88a36] text-white'
                      : 'bg-[#1c1712] border-white/10 text-[#cbbda4] hover:border-[#c88a36]/40'
                  }`}
                >
                  <div className="text-xs font-bold truncate">{preset.titleAr}</div>
                  <div className="text-[10px] text-[#9c907e] truncate">{preset.roleAr}</div>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
