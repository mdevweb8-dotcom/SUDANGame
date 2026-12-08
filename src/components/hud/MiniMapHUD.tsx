import { useEffect, useRef, useState } from 'react';
import { Maximize2, MapPin, Navigation, X } from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useViewportLayout } from './useViewportLayout';
import { useGameStore } from '../../state/gameStore';

interface MiniMapHUDProps {
  engine: GameEngine | null;
  onOpenFullMap?: () => void;
}

export interface CityLandmark {
  id: string;
  x: number;
  z: number;
  labelAr: string;
  categoryAr: string;
  color: string;
}

export const CITY_LANDMARKS: CityLandmark[] = [
  { id: 'house', x: -16, z: 75, labelAr: 'المنزل السوداني الخاص بك', categoryAr: 'السكن', color: '#f59e0b' },
  { id: 'bank', x: -22, z: 38.2, labelAr: 'فرع بنك حسابي الرئيسي', categoryAr: 'بنك', color: '#10b981' },
  { id: 'shop', x: 22, z: 38.2, labelAr: 'بقالة وبرادات الحاج بابكر (مكان العمل)', categoryAr: 'تجارة', color: '#34d399' },
  { id: 'fuel', x: 35, z: 4, labelAr: 'محطة وقود النيل', categoryAr: 'خدمات', color: '#fbbf24' },
  { id: 'repair', x: -36, z: 4, labelAr: 'ورشة صيانة الخرطوم', categoryAr: 'صيانة', color: '#f87171' },
  { id: 'garage', x: -26, z: 3, labelAr: 'معرض وكراج الخرطوم', categoryAr: 'مركبات', color: '#4ade80' },
  { id: 'corniche', x: 0, z: -20, labelAr: 'كورنيش النيل — الخرطوم', categoryAr: 'ترفيه', color: '#38bdf8' },
  { id: 'plaza', x: 0, z: 44, labelAr: 'ميدان الخرطوم الأوسط', categoryAr: 'معلم', color: '#e2e8f0' },
];

export function MiniMapHUD({ engine, onOpenFullMap }: MiniMapHUDProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { isCompactHeight } = useViewportLayout();

  useEffect(() => {
    if (!engine) return;
    let timer = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const size = canvas.width;
      const half = size * 0.5;
      const scale = 1.65;
      const snap = engine.getMinimapSnapshot();
      const activeDestId = useGameStore.getState().activeNavigationDestinationId;
      const dest = CITY_LANDMARKS.find((l) => l.id === activeDestId);

      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#1b1611';
      ctx.fillRect(0, 0, size, size);

      const toMapX = (wx: number) => half + (wx - snap.playerX) * scale;
      const toMapY = (wz: number) => half + (wz - snap.playerZ) * scale;

      // Blue Nile river band
      const nileBottomY = toMapY(-26);
      if (nileBottomY > 0) {
        ctx.fillStyle = '#185468';
        ctx.fillRect(0, 0, size, Math.min(size, nileBottomY));
      }

      // Roads
      ctx.fillStyle = '#332e29';
      const drawHorizRoad = (cz: number, widthM: number) => {
        ctx.fillRect(0, toMapY(cz - widthM * 0.5), size, widthM * scale);
      };
      drawHorizRoad(-8, 12);
      drawHorizRoad(31.5, 7.2);
      drawHorizRoad(60.5, 7.2);
      for (const nx of [-66, 66]) {
        ctx.fillRect(toMapX(nx - 3.6), toMapY(-14), 7.2 * scale, 84 * scale);
      }

      // Green navigation route line to active destination if selected
      if (dest) {
        ctx.save();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(half, half);
        ctx.lineTo(toMapX(snap.playerX), toMapY(60.5));
        ctx.lineTo(toMapX(dest.x), toMapY(60.5));
        ctx.lineTo(toMapX(dest.x), toMapY(dest.z));
        ctx.stroke();

        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(toMapX(dest.x), toMapY(dest.z), 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Player heading arrow
      ctx.save();
      ctx.translate(half, half);
      ctx.rotate(-snap.playerYaw);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#14110e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 6.5);
      ctx.lineTo(-4.5, -5);
      ctx.lineTo(0, -2.5);
      ctx.lineTo(4.5, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    draw();
    timer = window.setInterval(draw, 100);
    return () => window.clearInterval(timer);
  }, [engine]);

  const boxSizeClass = isCompactHeight
    ? 'w-[80px] h-[80px]'
    : 'w-[84px] h-[84px] min-[400px]:w-[96px] min-[400px]:h-[96px] sm:w-[118px] sm:h-[118px]';

  const activeDestId = useGameStore((s) => s.activeNavigationDestinationId);
  const activeDest = CITY_LANDMARKS.find((l) => l.id === activeDestId);

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => onOpenFullMap?.()}
        aria-label="فتح خريطة المدينة الكاملة"
        title="اضغط لفتح الخريطة الكاملة وتحديد الوجهات"
        className={`group relative rounded-xl overflow-hidden border-2 border-[#c88a36]/60 bg-[#14110e] shadow-xl shrink-0 cursor-pointer transition-transform active:scale-95 ${boxSizeClass}`}
      >
        <canvas ref={canvasRef} width={120} height={120} className="w-full h-full block" />
        <span className="absolute top-1 left-1 w-5 h-5 rounded-md bg-[#14110e]/85 border border-[#c88a36]/50 flex items-center justify-center text-[#e8c474]">
          <Maximize2 className="w-3 h-3" />
        </span>
        <span className="absolute bottom-1 right-1.5 text-[9px] font-semibold text-[#cbbda4]/90 pointer-events-none">
          النيل ↑
        </span>
      </button>

      {activeDest && (
        <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-950/80 border border-emerald-600/60 text-[10px] text-emerald-200 shadow">
          <Navigation className="w-3 h-3 text-emerald-400 animate-pulse" />
          <span className="truncate max-w-[100px] sm:max-w-[130px]">{activeDest.labelAr}</span>
          <button
            type="button"
            onClick={() => useGameStore.getState().setActiveNavigationDestination(null)}
            className="text-emerald-400 hover:text-white font-bold ml-1"
            title="إلغاء التوجيه"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

interface FullscreenMapModalProps {
  engine: GameEngine | null;
  onClose: () => void;
}

export function FullscreenMapModal({ engine, onClose }: FullscreenMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeDestinationId = useGameStore((s) => s.activeNavigationDestinationId);
  const setActiveNavigationDestination = useGameStore((s) => s.setActiveNavigationDestination);

  const [filterCategory, setFilterCategory] = useState<string>('all');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'm' || e.key === 'M') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  useEffect(() => {
    if (!engine) return;
    let timer = 0;

    const drawFullMap = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = canvas.width;
      const H = canvas.height;
      const snap = engine.getMinimapSnapshot();
      const activeDest = CITY_LANDMARKS.find((l) => l.id === activeDestinationId);

      const minX = -95;
      const maxX = 95;
      const minZ = -52;
      const maxZ = 98;
      const toX = (wx: number) => ((wx - minX) / (maxX - minX)) * W;
      const toY = (wz: number) => ((wz - minZ) / (maxZ - minZ)) * H;
      const scaleX = W / (maxX - minX);
      const scaleZ = H / (maxZ - minZ);

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#1b1611';
      ctx.fillRect(0, 0, W, H);

      // Grid lines
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      for (let gx = -80; gx <= 80; gx += 20) {
        const px = toX(gx);
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, H);
        ctx.stroke();
      }
      for (let gz = -40; gz <= 80; gz += 20) {
        const py = toY(gz);
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(W, py);
        ctx.stroke();
      }

      // Blue Nile water band
      const nileEndY = toY(-26);
      ctx.fillStyle = '#164e63';
      ctx.fillRect(0, 0, W, nileEndY);
      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 14px "IBM Plex Sans Arabic", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('النيل الأزرق — الخرطوم', W * 0.5, Math.max(22, nileEndY * 0.55));

      // Roads
      ctx.fillStyle = '#332e29';
      for (const [cz, rw] of [
        [-8, 12],
        [31.5, 7.2],
        [60.5, 7.2],
      ]) {
        ctx.fillRect(0, toY(cz - rw * 0.5), W, rw * scaleZ);
      }
      for (const nx of [-66, 66]) {
        ctx.fillRect(toX(nx - 3.6), toY(-14), 7.2 * scaleX, 88 * scaleZ);
      }

      // Road centerline
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(0, toY(-8));
      ctx.lineTo(W, toY(-8));
      ctx.stroke();
      ctx.setLineDash([]);

      // Vehicles
      ctx.fillStyle = '#38bdf8';
      for (const v of snap.vehicles) {
        ctx.beginPath();
        ctx.arc(toX(v.x), toY(v.z), 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Green Route to Active Destination
      if (activeDest) {
        ctx.save();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(toX(snap.playerX), toY(snap.playerZ));
        ctx.lineTo(toX(snap.playerX), toY(60.5));
        ctx.lineTo(toX(activeDest.x), toY(60.5));
        ctx.lineTo(toX(activeDest.x), toY(activeDest.z));
        ctx.stroke();

        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(toX(activeDest.x), toY(activeDest.z), 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Render all landmarks & POIs
      for (const lm of CITY_LANDMARKS) {
        if (filterCategory !== 'all' && lm.categoryAr !== filterCategory) continue;
        const lx = toX(lm.x);
        const ly = toY(lm.z);
        const isActive = lm.id === activeDestinationId;

        ctx.fillStyle = lm.color;
        ctx.beginPath();
        ctx.arc(lx, ly, isActive ? 8 : 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isActive ? '#ffffff' : '#14110e';
        ctx.lineWidth = isActive ? 3 : 1.5;
        ctx.stroke();

        ctx.fillStyle = 'rgba(20, 17, 14, 0.9)';
        ctx.fillRect(lx - 52, ly + 8, 104, 18);
        ctx.strokeStyle = isActive ? '#10b981' : 'rgba(255,255,255,0.15)';
        ctx.lineWidth = isActive ? 1.5 : 1;
        ctx.strokeRect(lx - 52, ly + 8, 104, 18);

        ctx.fillStyle = isActive ? '#34d399' : '#faf6ee';
        ctx.font = '600 11px "IBM Plex Sans Arabic", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lm.labelAr, lx, ly + 21);
      }

      // Player marker
      const px = toX(snap.playerX);
      const py = toY(snap.playerZ);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.3)';
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-snap.playerYaw);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#14110e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 11);
      ctx.lineTo(-8, -8);
      ctx.lineTo(0, -4);
      ctx.lineTo(8, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    drawFullMap();
    timer = window.setInterval(drawFullMap, 120);
    return () => window.clearInterval(timer);
  }, [engine, activeDestinationId, filterCategory]);

  // Click on canvas to select nearest landmark destination
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const W = canvas.width;
    const H = canvas.height;
    const minX = -95;
    const maxX = 95;
    const minZ = -52;
    const maxZ = 98;
    const toX = (wx: number) => ((wx - minX) / (maxX - minX)) * W;
    const toY = (wz: number) => ((wz - minZ) / (maxZ - minZ)) * H;

    let nearest: CityLandmark | null = null;
    let minDist = 45; // pixel threshold

    for (const lm of CITY_LANDMARKS) {
      const lx = toX(lm.x);
      const ly = toY(lm.z);
      const dist = Math.hypot(clickX - lx, clickY - ly);
      if (dist < minDist) {
        minDist = dist;
        nearest = lm;
      }
    }

    if (nearest) {
      if (activeDestinationId === nearest.id) {
        setActiveNavigationDestination(null);
      } else {
        setActiveNavigationDestination(nearest.id);
        engine?.audio?.playUiClick?.();
      }
    }
  };

  const snap = engine?.getMinimapSnapshot();
  const activeDest = CITY_LANDMARKS.find((l) => l.id === activeDestinationId);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[94dvh] rounded-2xl bg-[#16120e] border border-[#c88a36]/55 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#1c1611]">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#d69f4c]" />
            <h2 className="font-display text-base font-bold text-[#faf6ee]">
              خريطة الخرطوم الشاملة — نظام التوجيه الذكي
            </h2>
            {snap && (
              <span className="hidden sm:inline font-mono-num text-xs text-[#b8ae9e]">
                (الإحداثيات: {Math.round(snap.playerX)}, {Math.round(snap.playerZ)})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {activeDest && (
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-950 border border-emerald-600 text-xs text-emerald-200">
                <Navigation className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                <span>الوجهة: {activeDest.labelAr}</span>
                <button
                  onClick={() => setActiveNavigationDestination(null)}
                  className="text-emerald-400 hover:text-white font-bold ml-1"
                >
                  ×
                </button>
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 rounded-xl bg-[#c88a36] hover:bg-[#b57a29] text-[#14110e] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>إغلاق</span>
            </button>
          </div>
        </div>

        {/* Category Filters */}
        <div className="flex items-center gap-1.5 px-4 py-2 bg-[#1a1510] border-b border-white/10 overflow-x-auto text-xs">
          <span className="text-[#b8ae9e] font-semibold ml-1">تصفية المعالم:</span>
          {[
            { id: 'all', label: 'الكل' },
            { id: 'السكن', label: 'المنزل الخاص' },
            { id: 'بنك', label: 'البنوك' },
            { id: 'تجارة', label: 'التجارة والعمل' },
            { id: 'خدمات', label: 'الخدمات' },
            { id: 'مركبات', label: 'المركبات والكراج' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setFilterCategory(cat.id)}
              className={`px-3 py-1 rounded-lg border text-xs font-medium transition-colors shrink-0 ${
                filterCategory === cat.id
                  ? 'bg-[#c88a36] text-[#14110e] border-[#d69f4c]'
                  : 'bg-[#221c16] text-[#cbbda4] border-white/10 hover:bg-[#2c241c]'
              }`}
            >
              {cat.label}
            </button>
          ))}
          <span className="text-[11px] text-[#9c907e] mr-auto hidden sm:inline">
            💡 اضغط مباشرة على أي معلم في الخريطة لرسم الخط الأخضر للوجهة
          </span>
        </div>

        {/* Canvas Map View */}
        <div className="relative flex-1 min-h-[300px] bg-[#14110e] flex items-center justify-center p-2">
          <canvas
            ref={canvasRef}
            width={840}
            height={540}
            onClick={handleCanvasClick}
            className="w-full h-full max-h-[70dvh] object-contain rounded-xl border border-white/10 cursor-crosshair shadow-inner"
          />
        </div>

        {/* Landmarks Quick Selection Footer */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 px-4 py-3 border-t border-white/10 bg-[#1c1611]">
          {CITY_LANDMARKS.map((lm) => {
            const isSel = lm.id === activeDestinationId;
            return (
              <button
                key={lm.id}
                onClick={() => setActiveNavigationDestination(isSel ? null : lm.id)}
                className={`flex items-center gap-2 p-2 rounded-xl border text-right transition-all cursor-pointer ${
                  isSel
                    ? 'bg-emerald-950/80 border-emerald-500 text-emerald-200 shadow-md'
                    : 'bg-[#221c16] hover:bg-[#2c241c] border-white/10 text-[#faf6ee]'
                }`}
              >
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: lm.color }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold">{lm.labelAr}</div>
                  <div className="text-[10px] text-[#b8ae9e]">{lm.categoryAr}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
