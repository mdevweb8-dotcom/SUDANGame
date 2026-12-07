import { ChangeEvent, useState } from 'react';
import { X, Volume2, VolumeX, Download, Upload, Copy } from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import { GraphicsQuality } from '../../types/player';
import { SaveSystem } from '../../engine/save/SaveSystem';
import { GameEngine } from '../../engine/core/GameEngine';

interface SettingsModalProps {
  engine?: GameEngine | null;
}

export function SettingsModal({ engine }: SettingsModalProps) {
  const settings = useGameStore((s) => s.globalSettings);
  const screen = useGameStore((s) => s.screen);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const reloadFromStorage = useGameStore((s) => s.reloadFromStorage);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const [importJson, setImportJson] = useState('');
  const [backupNotice, setBackupNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const handleClose = () => {
    setActiveModal(screen === 'playing' ? 'pause' : 'none');
  };

  const handleExportDownload = () => {
    const json = SaveSystem.exportSaveBundleJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sudan_life_rp_save_v2_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice({ ok: true, text: 'تم تصدير ملف الحفظ (Save v2) وتنزيله على جهازك.' });
  };

  const handleCopyJson = async () => {
    const json = SaveSystem.exportSaveBundleJson();
    try {
      await navigator.clipboard.writeText(json);
      setBackupNotice({ ok: true, text: 'تم نسخ بيانات الحفظ JSON إلى الحافظة.' });
    } catch {
      setImportJson(json);
      setBackupNotice({ ok: true, text: 'تم عرض نص الحفظ في المربع بالأسفل لنسخه يدوياً.' });
    }
  };

  const applyImportedJson = (raw: string) => {
    const res = SaveSystem.importSaveBundleJson(raw);
    if (!res.ok) {
      setBackupNotice({ ok: false, text: res.errorAr });
      return;
    }
    reloadFromStorage();
    void engine?.syncAllAppearanceAndWorld();
    setImportJson('');
    setBackupNotice({ ok: true, text: `تم استيراد واستعادة ${res.count} ملف شخصية بنجاح!` });
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        applyImportedJson(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-[#181410] border border-[#c88a36]/35 shadow-2xl overflow-hidden">
        <header className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h2 className="font-display text-lg font-bold text-[#faf6ee]">إعدادات اللعبة والأداء</h2>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[38px] min-w-[38px] rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#cbbda4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto custom-scroll p-6 space-y-6 text-sm">
          {/* Graphics Quality */}
          <div>
            <label className="block text-xs font-bold text-[#e8c474] mb-2">
              جودة الرسوميات والأداء (Quality Settings)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'low', labelAr: 'خفيف جداً (هواتف قديمة)' },
                { id: 'medium', labelAr: 'متوسطة (متوازنة)' },
                { id: 'high', labelAr: 'عالية (تفاصيل كاملة)' },
              ] as { id: GraphicsQuality; labelAr: string }[]).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => updateSettings({ quality: q.id })}
                  className={`min-h-[42px] px-2 rounded-xl border text-xs cursor-pointer ${
                    settings.quality === q.id
                      ? 'bg-[#c88a36] text-[#14110e] border-[#c88a36] font-bold'
                      : 'bg-[#221c16] text-[#d8cbb5] border-white/10'
                  }`}
                >
                  {q.labelAr}
                </button>
              ))}
            </div>
          </div>

          {/* FPS Monitor Toggle */}
          <div className="flex items-center justify-between gap-4 py-2 border-y border-white/10">
            <div>
              <div className="text-xs font-bold text-[#f4efe6]">مراقب الأداء (FPS Monitor)</div>
              <div className="text-[11px] text-[#9c907e]">عرض الإطارات ونداءات الرسم داخل اللعب</div>
            </div>
            <button
              type="button"
              onClick={() => updateSettings({ showFps: !settings.showFps })}
              className={`min-w-[68px] min-h-[36px] rounded-lg text-xs font-bold cursor-pointer ${
                settings.showFps
                  ? 'bg-[#c88a36] text-[#14110e]'
                  : 'bg-[#241e18] text-[#b8ae9e] border border-white/15'
              }`}
            >
              {settings.showFps ? 'مفعل' : 'معطل'}
            </button>
          </div>

          {/* Camera Distance & Sensitivity */}
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-bold text-[#e8c474]">حساسية دوران الكاميرا</span>
                <span className="font-mono-num">{settings.cameraSensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.1}
                value={settings.cameraSensitivity}
                onChange={(e) => updateSettings({ cameraSensitivity: Number(e.target.value) })}
                className="w-full accent-[#c88a36]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-bold text-[#e8c474]">مسافة كاميرا المنظور الثالث</span>
                <span className="font-mono-num">{settings.thirdPersonDistance.toFixed(1)} m</span>
              </div>
              <input
                type="range"
                min={2.8}
                max={7.5}
                step={0.2}
                value={settings.thirdPersonDistance}
                onChange={(e) => updateSettings({ thirdPersonDistance: Number(e.target.value) })}
                className="w-full accent-[#c88a36]"
              />
            </div>
          </div>

          {/* Android Touch Controls Customization */}
          <div className="space-y-4 pt-2 border-t border-white/10">
            <h3 className="text-xs font-bold text-[#e8c474]">إعدادات أزرار اللمس للهاتف (Android)</h3>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[#d8cbb5]">حجم عناصر التحكم</span>
                <span className="font-mono-num">{Math.round(settings.touchControlsScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={settings.touchControlsScale}
                onChange={(e) => updateSettings({ touchControlsScale: Number(e.target.value) })}
                className="w-full accent-[#c88a36]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[#d8cbb5]">شفافية عناصر التحكم</span>
                <span className="font-mono-num">{Math.round(settings.touchControlsOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1.0}
                step={0.05}
                value={settings.touchControlsOpacity}
                onChange={(e) => updateSettings({ touchControlsOpacity: Number(e.target.value) })}
                className="w-full accent-[#c88a36]"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-[#f4efe6]">إظهار أزرار اللمس على الحاسوب</div>
                <div className="text-[11px] text-[#9c907e]">لمعاينة واختبار تخطيط الهاتف من المتصفح</div>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateSettings({ alwaysShowTouchControls: !settings.alwaysShowTouchControls })
                }
                className={`min-w-[68px] min-h-[36px] rounded-lg text-xs font-bold cursor-pointer ${
                  settings.alwaysShowTouchControls
                    ? 'bg-[#c88a36] text-[#14110e]'
                    : 'bg-[#241e18] text-[#b8ae9e] border border-white/15'
                }`}
              >
                {settings.alwaysShowTouchControls ? 'ظاهرة' : 'تلقائي'}
              </button>
            </div>
          </div>

          {/* Audio */}
          <div className="space-y-3 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#e8c474]">مستوى الصوت</span>
              <button
                type="button"
                onClick={() => updateSettings({ muted: !settings.muted })}
                className="text-xs text-[#d8cbb5] flex items-center gap-1.5 cursor-pointer"
              >
                {settings.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-[#d69f4c]" />}
                <span>{settings.muted ? 'كتم الصوت' : `${Math.round(settings.masterVolume * 100)}%`}</span>
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => updateSettings({ masterVolume: Number(e.target.value), muted: false })}
              className="w-full accent-[#c88a36]"
            />
          </div>

          {/* Save Schema v2 Export & Import Backup */}
          <div className="space-y-3 pt-2 border-t border-white/10">
            <h3 className="text-xs font-bold text-[#e8c474]">النسخ الاحتياطي ونقل الحفظ (Save v2 JSON)</h3>
            {backupNotice && (
              <div
                className={`rounded-xl px-3 py-2 text-xs border ${
                  backupNotice.ok
                    ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                    : 'bg-red-950/60 border-red-500/40 text-red-200'
                }`}
              >
                {backupNotice.text}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportDownload}
                className="min-h-[40px] px-3 rounded-xl bg-[#241d17] hover:bg-[#2f261e] border border-[#c88a36]/40 text-xs font-bold text-[#e8c474] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تصدير ملف JSON</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyJson()}
                className="min-h-[40px] px-3 rounded-xl bg-[#241d17] hover:bg-[#2f261e] border border-white/15 text-xs font-bold text-[#f4efe6] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#d69f4c]" />
                <span>نسخ الحفظ</span>
              </button>
            </div>

            <label className="min-h-[40px] px-3 rounded-xl bg-[#221c16] hover:bg-[#2c241d] border border-white/15 text-xs text-[#d8cbb5] flex items-center justify-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#d69f4c]" />
              <span>استيراد ملف حفظ JSON من الجهاز</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <div className="space-y-2">
              <textarea
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                rows={3}
                placeholder="أو الصق نص JSON للحفظ الاحتياطي هنا لاستعادته..."
                className="w-full rounded-xl bg-[#120f0c] border border-white/15 px-3 py-2 text-[11px] font-mono-num text-[#f4efe6] focus:outline-none focus:border-[#c88a36]"
              />
              {importJson.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => applyImportedJson(importJson)}
                  className="w-full min-h-[38px] rounded-xl bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] text-xs font-bold cursor-pointer"
                >
                  استعادة البيانات من النص
                </button>
              )}
            </div>
          </div>
        </div>

        <footer className="px-6 py-4 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[42px] px-6 rounded-xl bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] text-xs font-bold cursor-pointer"
          >
            حفظ وإغلاق
          </button>
        </footer>
      </div>
    </div>
  );
}
