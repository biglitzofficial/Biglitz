import { useEffect, useRef, useState } from "react";

const TILE = 256;
const zoomFor = (hasPin: boolean) => (hasPin ? 17 : 13);

function project(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const n = 2 ** zoom;
  const x = ((lng + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
  return { x, y };
}

function unproject(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const n = 2 ** zoom;
  const lng = (x / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  return { lat, lng };
}

/** The map is always available. Location is still saved as latitude and longitude. */
export const mapsEnabled = true;

/** Click the map or drag the pin to set the unit location; the circle shows the punch-in radius. */
export function MapPicker({ lat, lng, radius, onPick }: { lat: number | null; lng: number | null; radius: number; onPick: (lat: number, lng: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; lat: number; lng: number; moved: boolean; pin: boolean } | null>(null);
  const [size, setSize] = useState({ w: 640, h: 288 });
  const [view, setView] = useState({ lat: lat ?? 11.1085, lng: lng ?? 77.3411 });
  const zoom = zoomFor(lat !== null && lng !== null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth || 640, h: el.clientHeight || 288 });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (lat === null || lng === null) return;
    setView({ lat, lng });
  }, [lat, lng]);

  const world = project(view.lat, view.lng, zoom);
  const n = 2 ** zoom;
  const x0 = Math.floor(world.x - size.w / 2 / TILE) - 1;
  const x1 = Math.ceil(world.x + size.w / 2 / TILE) + 1;
  const y0 = Math.max(0, Math.floor(world.y - size.h / 2 / TILE) - 1);
  const y1 = Math.min(n - 1, Math.ceil(world.y + size.h / 2 / TILE) + 1);
  const tiles: Array<{ key: string; src: string; left: number; top: number }> = [];
  for (let tx = x0; tx <= x1; tx++) {
    const wrapped = ((tx % n) + n) % n;
    for (let ty = y0; ty <= y1; ty++) {
      tiles.push({
        key: `${zoom}-${tx}-${ty}`,
        src: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${ty}.png`,
        left: (tx - world.x) * TILE + size.w / 2,
        top: (ty - world.y) * TILE + size.h / 2,
      });
    }
  }

  const pin =
    lat !== null && lng !== null
      ? {
          left: (project(lat, lng, zoom).x - world.x) * TILE + size.w / 2,
          top: (project(lat, lng, zoom).y - world.y) * TILE + size.h / 2,
        }
      : null;
  const metersPerPixel = (156543.03392 * Math.cos(((pin ? lat! : view.lat) * Math.PI) / 180)) / 2 ** zoom;
  const circlePx = Math.max(8, radius / metersPerPixel);

  const pointAt = (clientX: number, clientY: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return null;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const p = unproject(world.x + (px - size.w / 2) / TILE, world.y + (py - size.h / 2) / TILE, zoom);
    return { lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)) };
  };

  return (
    <div
      ref={box}
      className="relative h-72 w-full cursor-grab touch-none overflow-hidden rounded-xl bg-[#e7e2d4] ring-1 ring-line active:cursor-grabbing"
      onPointerDown={(e) => {
        const pinHit = (e.target as HTMLElement).dataset.pin === "1";
        drag.current = { x: e.clientX, y: e.clientY, lat: view.lat, lng: view.lng, moved: false, pin: pinHit };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
        if (!d.moved) return;
        if (d.pin && lat !== null && lng !== null) {
          const p = pointAt(e.clientX, e.clientY);
          if (p) onPick(p.lat, p.lng);
          return;
        }
        const start = project(d.lat, d.lng, zoom);
        const next = unproject(start.x - dx / TILE, start.y - dy / TILE, zoom);
        setView(next);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d || d.moved) return;
        const p = pointAt(e.clientX, e.clientY);
        if (p) onPick(p.lat, p.lng);
      }}
    >
      {tiles.map((t) => (
        <img key={t.key} alt="" draggable={false} src={t.src} width={TILE} height={TILE} className="pointer-events-none absolute max-w-none" style={{ left: t.left, top: t.top }} />
      ))}
      {pin && (
        <div className="pointer-events-none absolute" style={{ left: pin.left - circlePx, top: pin.top - circlePx, width: circlePx * 2, height: circlePx * 2 }}>
          <div className="h-full w-full rounded-full border-2 border-brand bg-brand/20" />
        </div>
      )}
      {pin && (
        <button type="button" data-pin="1" aria-label="Drag the pin" className="absolute z-10 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-accent shadow" style={{ left: pin.left, top: pin.top }} />
      )}
      <div className="pointer-events-none absolute bottom-1 right-1 rounded bg-surface/80 px-1 text-[10px] text-ink/60">© OpenStreetMap</div>
    </div>
  );
}
