export interface MultiCargoItem {
  id: string;
  label: string;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  grossKg: number;
  quantity: number;
  color: string;
}

export interface MultiCargoPlacement {
  id: string;
  itemId: string;
  label: string;
  xMm: number;
  yMm: number;
  zMm: number;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  color: string;
  grossKg: number;
}

export interface MultiCargoContainer {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  payloadKg: number;
}

export interface MultiCargoPlan {
  placements: MultiCargoPlacement[];
  placedCount: number;
  requestedCount: number;
  volumeM3: number;
  weightKg: number;
  unplacedCount: number;
}

interface Point { x: number; y: number; z: number }
interface Box extends Point { l: number; h: number; w: number }

const EPS = 1e-7;
const MAX_PLACEMENTS = 500;
const MAX_CHECKS = 5_000_000;

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.l - EPS && a.x + a.l > b.x + EPS &&
    a.y < b.y + b.h - EPS && a.y + a.h > b.y + EPS &&
    a.z < b.z + b.w - EPS && a.z + a.w > b.z + EPS;
}

/** Placement heuristique, cartons debout, rotation horizontale et appui intégral sur un carton. */
export function planMultiCargo(items: MultiCargoItem[], container: MultiCargoContainer): MultiCargoPlan {
  if ([container.lengthMm, container.widthMm, container.heightMm, container.payloadKg]
    .some(n => !Number.isFinite(n) || n <= 0)) throw new RangeError('Dimensions ou charge utiles invalides.');
  const ids = new Set<string>();
  let requestedCount = 0;
  for (const item of items) {
    if (ids.has(item.id) || !item.id || !Number.isSafeInteger(item.quantity) || item.quantity < 0 ||
      [item.lengthCm, item.widthCm, item.heightCm].some(n => !Number.isFinite(n) || n <= 0) ||
      !Number.isFinite(item.grossKg) || item.grossKg < 0) throw new RangeError('Marchandise invalide.');
    ids.add(item.id);
    requestedCount += item.quantity;
    if (!Number.isSafeInteger(requestedCount)) throw new RangeError('Quantité totale invalide.');
  }
  const volume = (i: MultiCargoItem) => i.lengthCm * i.widthCm * i.heightCm;
  const sorted = [...items].sort((a, b) => volume(b) - volume(a) || b.grossKg - a.grossKg);
  const placements: MultiCargoPlacement[] = [];
  const boxes: Box[] = [];
  const points = new Map<string, Point>([['0,0,0', { x: 0, y: 0, z: 0 }]]);
  let weightKg = 0;
  let volumeM3 = 0;
  let checks = 0;
  outer: for (const item of sorted) {
    const length = item.lengthCm * 10;
    const width = item.widthCm * 10;
    const height = item.heightCm * 10;
    for (let index = 0; index < item.quantity; index++) {
      if (placements.length >= MAX_PLACEMENTS || checks >= MAX_CHECKS) break outer;
      if (weightKg + item.grossKg > container.payloadKg + EPS) break;
      let found: Box | null = null;
      const candidates = [...points.values()].sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z);
      candidate: for (const pt of candidates) {
        orientation: for (const [l, w] of length === width ? [[length, width]] : [[length, width], [width, length]]) {
          if (pt.x + l > container.lengthMm + EPS || pt.z + w > container.widthMm + EPS ||
            pt.y + height > container.heightMm + EPS) continue;
          const box: Box = { ...pt, l, w, h: height };
          let supported = pt.y < EPS;
          for (const other of boxes) {
            if (++checks > MAX_CHECKS) break outer;
            if (overlaps(box, other)) continue orientation;
            if (Math.abs(other.y + other.h - pt.y) < EPS && other.x <= pt.x + EPS &&
              other.z <= pt.z + EPS && other.x + other.l >= pt.x + l - EPS &&
              other.z + other.w >= pt.z + w - EPS) supported = true;
          }
          if (!supported) continue;
          found = box;
          break candidate;
        }
      }
      if (!found) break;
      const b = found;
      placements.push({ id: `${item.id}:${index}`, itemId: item.id, label: item.label,
        xMm: b.x + b.l / 2, yMm: b.y + b.h / 2, zMm: b.z + b.w / 2,
        lengthMm: b.l, widthMm: b.w, heightMm: b.h, color: item.color, grossKg: item.grossKg });
      boxes.push(b);
      weightKg += item.grossKg;
      volumeM3 += b.l * b.w * b.h / 1e9;
      points.delete(`${b.x},${b.y},${b.z}`);
      for (const x of [b.x, b.x + b.l]) for (const y of [b.y, b.y + b.h])
        for (const z of [b.z, b.z + b.w]) {
          if (x < container.lengthMm && y < container.heightMm && z < container.widthMm)
            points.set(`${x},${y},${z}`, { x, y, z });
        }
    }
  }
  return { placements, placedCount: placements.length, requestedCount, volumeM3, weightKg,
    unplacedCount: requestedCount - placements.length };
}
