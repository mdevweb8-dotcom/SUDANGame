import { useEffect, useRef } from 'react';
import { Maximize2, MapPin, X } from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useViewportLayout } from './useViewportLayout';

interface MiniMapHUDProps {
  engine: GameEngine | null;
  onOpenFullMap?: () => void;
}

const CITY_LANDMARKS: { x: number; z: number; labelAr: string; color: string }[] = [
  { x: 0, z: -20, labelAr: 'الكورنيش والنيل', color: '#38bdf8' },
  { x: 35, z: 4, labelAr: 'محطة وقود النيل', color: '#fbbf24' },
  { x: -36, z: 4, labelAr: 'ورشة الصيانة', color: '#f87171' },
  { x: -26, z: 3, labelAr: 'معرض وكراج الخرطوم', color: '#4ade80' },
  { x: 0, z: 44, labelAr: 'ميدان الخرطوم الأوسط', color: '#e2e8f0' },
  { x: 22, z: 38.2, labelAr: 'بقالة الحاج بابكر (مكان العمل)', color: '#10b981' },
  { x: -16, z: 75, labelAr: 'المنزل القديم', color: '#f59e0b' },
  { x: 0, z: 74, labelAr: 'الضاحية الجنوبية', color: '#86efac' },
];

/**
 * MiniMapHUD:
 * Compact interactive corner radar showing live Blue Nile, roads,
 * vehicles, and player position/heading. Tapping opens the Fullscreen City Map.
 */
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

      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#1b1611';
      ctx.fillRect(0, 0, size, size);

      const toMapX = (wx: number) => half + (wx - snap.playerX) * scale;
      const toMapY = (wz: number) => half + (wz - snap.playerZ) * scale;

      // Blue Nile river band (north of z = -26)
      const nileBottomY = toMapY(-26);
      if (nileBottomY > 0) {
        ctx.fillStyle = '#185468';
        ctx.fillRect(0, 0, size, Math.min(size, nileBottomY));
      }

      // Major horizontal & vertical roads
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

      // Green navigation route to Souq Shaabi Shop
      const targetShopX = 22.0;
      const targetShopZ = 38.2;
      ctx.save();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(half, half);
      ctx.lineTo(toMapX(snap.playerX), toMapY(60.5));
      ctx.lineTo(toMapX(targetShopX), toMapY(60.5));
      ctx.lineTo(toMapX(targetShopX), toMapY(targetShopZ));
      ctx.stroke();

      // Destination green pin on minimap
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(toMapX(targetShopX), toMapY(targetShopZ), 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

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

  return (
    <button
      type="button"
      onClick={() => onOpenFullMap?.()}
      aria-label="فتح خريطة المدينة الكاملة"
      title="اضغط لفتح الخريطة الكاملة"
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
  );
}

interface FullscreenMapModalProps {
  engine: GameEngine | null;
  onClose: () => void;
}

export function FullscreenMapModal({ engine, onClose }: FullscreenMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

      // World map bounds: X in [-95, 95], Z in [-52, 98]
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

      // Subtle coordinate grid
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

      // Blue Nile water band (north of z = -26)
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

      // Road center lane markings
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

      // Green Navigation Route connecting Player to Shop (مكان العمل)
      const targetShopX = 22.0;
      const targetShopZ = 38.2;
      ctx.save();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(toX(snap.playerX), toY(snap.playerZ));
      ctx.lineTo(toX(snap.playerX), toY(60.5));
      ctx.lineTo(toX(targetShopX), toY(60.5));
      ctx.lineTo(toX(targetShopX), toY(targetShopZ));
      ctx.stroke();

      // Destination pulsating ring
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(toX(targetShopX), toY(targetShopZ), 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Named landmarks
      ctx.font = '600 11px "IBM Plex Sans Arabic", sans-serif';
      ctx.textAlign = 'center';
      for (const lm of CITY_LANDMARKS) {
        const lx = toX(lm.x);
        const ly = toY(lm.z);
        ctx.fillStyle = lm.color;
        ctx.beginPath();
        ctx.arc(lx, ly, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(20, 17, 14, 0.85)';
        ctx.fillRect(lx - 44, ly + 6, 88, 16);
        ctx.fillStyle = '#faf6ee';
        ctx.fillText(lm.labelAr, lx, ly + 18);
      }

      // Player pulse halo & heading arrow
      const px = toX(snap.playerX);
      const py = toY(snap.playerZ);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.beginPath();
      ctx.arc(px, py, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-snap.playerYaw);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#14110e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(-7, -7);
      ctx.lineTo(0, -3.5);
      ctx.lineTo(7, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    drawFullMap();
    timer = window.setInterval(drawFullMap, 120);
    return () => window.clearInterval(timer);
  }, [engine]);

  const snap = engine?.getMinimapSnapshot();

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[94dvh] rounded-2xl bg-[#16120e] border border-[#c88a36]/55 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 border-b border-white/10 bg-[#1c1611]">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#d69f4c]" />
            <h2 className="font-display text-sm sm:text-base font-bold text-[#faf6ee]">
              خريطة الخرطوم التفاعلية
            </h2>
            {snap && (
              <span className="hidden sm:inline font-mono-num text-[11px] text-[#b8ae9e]">
                ({Math.round(snap.playerX)}, {Math.round(snap.playerZ)})
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#c88a36] hover:bg-[#b57a29] text-[#14110e] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span>إغلاق</span>
          </button>
        </div>

        <div className="relative flex-1 min-h-[240px] bg-[#14110e] flex items-center justify-center p-2">
          <canvas
            ref={canvasRef}
            width={760}
            height={520}
            className="w-full h-full max-h-[72dvh] object-contain rounded-xl border border-white/10"
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 px-3.5 py-2 border-t border-white/10 bg-[#1a1510] text-[11px] text-[#cbbda4]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#facc15] inline-block" />
            موقعك الحالي
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#38bdf8] inline-block" />
            المركبات
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#34d399] inline-block" />
            المشاة
          </span>
        </div>
      </div>
    </div>
  );
}
