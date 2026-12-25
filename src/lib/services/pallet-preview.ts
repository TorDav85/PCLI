export interface PalletSpec {
  lengthMm: number;
  widthMm: number;
  woodHeightMm: number;
  tareKg: number;
  capacityKg?: number | null;
}

export interface ContainerSpec {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  payloadKg: number;
  doorHeightMm?: number;
}

export interface PalletPreset {
  label: string;
  lengthMm: number;
  widthMm: number;
  woodHeightMm: number;
  tareKg: number | null;
  capacityKg: number | null;
}

/** Valeurs de planification. Les cotes et masses inconnues sont à confirmer. */
export const PALLET_PRESETS: Record<string, PalletPreset> = {
  EUR1: { label: 'EUR1 / EPAL 1', lengthMm: 1200, widthMm: 800, woodHeightMm: 144, tareKg: 25, capacityKg: 1500 },
  EUR2: { label: 'EUR2 / industriel', lengthMm: 1200, widthMm: 1000, woodHeightMm: 144, tareKg: 28, capacityKg: 1500 },
  CN_T12: { label: 'CN T12', lengthMm: 1200, widthMm: 1000, woodHeightMm: 144, tareKg: null, capacityKg: null },
  CN_T11: { label: 'CN T11', lengthMm: 1100, widthMm: 1100, woodHeightMm: 147, tareKg: null, capacityKg: 1000 },
  GMA: { label: 'GMA / USA', lengthMm: 1219, widthMm: 1016, woodHeightMm: 145, tareKg: 20, capacityKg: 1270 },
  AU: { label: 'AU', lengthMm: 1165, widthMm: 1165, woodHeightMm: 144, tareKg: null, capacityKg: null },
  ISO42: { label: 'ISO 42 × 42', lengthMm: 1067, widthMm: 1067, woodHeightMm: 144, tareKg: null, capacityKg: null },
  ISO1140: { label: 'ISO 1140', lengthMm: 1140, widthMm: 1140, woodHeightMm: 144, tareKg: null, capacityKg: null },
  EUR6: { label: 'Demi-palette EUR6', lengthMm: 800, widthMm: 600, woodHeightMm: 144, tareKg: 10, capacityKg: null },
};

export const CONTAINER_PRESETS: Record<string, ContainerSpec & { label: string }> = {
  '20DV': { label: '20′ DV', lengthMm: 5898, widthMm: 2352, heightMm: 2393, doorHeightMm: 2280, payloadKg: 28000 },
  '40DV': { label: '40′ DV', lengthMm: 12032, widthMm: 2352, heightMm: 2393, doorHeightMm: 2280, payloadKg: 26000 },
  '40HC': { label: '40′ HC', lengthMm: 12032, widthMm: 2352, heightMm: 2698, doorHeightMm: 2580, payloadKg: 26000 },
  '40PW': { label: '40′ HC pallet-wide', lengthMm: 12030, widthMm: 2440, heightMm: 2690, payloadKg: 30000 },
};

export interface PalletPosition {
  /** Centre de l'encombrement depuis le coin avant gauche du conteneur. */
  xMm: number;
  yMm: number;
  zMm: number;
  lengthMm: number;
  widthMm: number;
  rotation: 0 | 90;
}

export interface PalletPreviewOptions {
  container: ContainerSpec;
  pallet: PalletSpec;
  cargoHeightMm: number;
  cargoKg: number;
  gapMm?: number;
  /** Débord de chaque côté de la palette. */
  overhangMm?: number;
  /** Jeu vertical réservé, par défaut 50 mm. */
  clearanceMm?: number;
  stackable?: boolean;
}

export interface PalletPreview {
  floorCount: number;
  layers: number;
  weightLimitedCount: number;
  maxCount: number;
  volumePerPalletM3: number;
  totalM3: number;
  totalWeightKg: number;
  positions: PalletPosition[];
}

interface FloorPosition {
  xMm: number;
  zMm: number;
  lengthMm: number;
  widthMm: number;
  rotation: 0 | 90;
}

/**
 * Explore les bandes de palettes dans les deux axes et les deux orientations.
 * La recherche donne un placement réalisable, sans garantir l'optimum global.
 */
function floorLayout(length: number, width: number, a: number, b: number, gap: number): FloorPosition[] {
  const count = (space: number, size: number) => Math.max(0, Math.floor((space + gap) / (size + gap)));
  let best: FloorPosition[] = [];
  for (const transverse of [false, true]) {
    const across = transverse ? length : width;
    const along = transverse ? width : length;
    for (const firstSize of [a, b]) {
      const secondSize = firstSize === a ? b : a;
      const firstMax = count(across, firstSize);
      for (let first = 0; first <= firstMax; first++) {
        const remaining = across - first * (firstSize + gap);
        const second = count(remaining, secondSize);
        const total = first * count(along, secondSize) + second * count(along, firstSize);
        if (total <= best.length) continue;
        const positions: FloorPosition[] = [];
        let offset = 0;
        for (const [lanes, laneSize, itemSize] of [[first, firstSize, secondSize], [second, secondSize, firstSize]]) {
          for (let lane = 0; lane < lanes; lane++) {
            for (let i = 0; i < count(along, itemSize); i++) {
              const alongCenter = i * (itemSize + gap) + itemSize / 2;
              const acrossCenter = offset + lane * (laneSize + gap) + laneSize / 2;
              const lengthMm = transverse ? laneSize : itemSize;
              const widthMm = transverse ? itemSize : laneSize;
              positions.push({
                xMm: transverse ? acrossCenter : alongCenter,
                zMm: transverse ? alongCenter : acrossCenter,
                lengthMm, widthMm, rotation: lengthMm === a ? 0 : 90,
              });
            }
          }
          offset += lanes * (laneSize + gap);
        }
        best = positions;
      }
    }
  }
  return best;
}

export function calculatePalletPreview(options: PalletPreviewOptions): PalletPreview {
  const { container: c, pallet: p, cargoHeightMm, cargoKg } = options;
  const gap = options.gapMm ?? 0;
  const overhang = options.overhangMm ?? 0;
  const clearance = options.clearanceMm ?? 50;
  const positive = [c.lengthMm, c.widthMm, c.heightMm, c.payloadKg, p.lengthMm, p.widthMm, p.woodHeightMm];
  const nonnegative = [p.tareKg, cargoHeightMm, cargoKg, gap, overhang, clearance];
  if (positive.some(n => !Number.isFinite(n) || n <= 0) ||
      nonnegative.some(n => !Number.isFinite(n) || n < 0) ||
      (c.doorHeightMm !== undefined && (!Number.isFinite(c.doorHeightMm) || c.doorHeightMm <= 0)) ||
      (p.capacityKg != null && (!Number.isFinite(p.capacityKg) || p.capacityKg <= 0))) {
    throw new RangeError('Dimensions et masses invalides.');
  }
  const a = p.lengthMm + 2 * overhang;
  const b = p.widthMm + 2 * overhang;
  const height = p.woodHeightMm + cargoHeightMm;
  // Limite de taille du plan calculé pour les dimensions de transport.
  if ((c.lengthMm / Math.min(a, b)) * (c.widthMm / Math.min(a, b)) > 10000 ||
      c.lengthMm / Math.min(a, b) > 10000 || c.widthMm / Math.min(a, b) > 10000) {
    throw new RangeError('Dimensions trop petites pour générer le plan.');
  }
  const floor = floorLayout(c.lengthMm, c.widthMm, a, b, gap);
  const usableHeight = Math.min(c.heightMm, c.doorHeightMm ?? c.heightMm) - clearance;
  const possibleLayers = Math.max(0, Math.floor(usableHeight / height));
  const layers = options.stackable ? possibleLayers : Math.min(possibleLayers, 1);
  const unitWeight = p.tareKg + cargoKg;
  const weightLimitedCount = unitWeight > 0 ? Math.floor(c.payloadKg / unitWeight) : floor.length * layers;
  const maxCount = p.capacityKg != null && cargoKg > p.capacityKg ? 0
    : Math.min(floor.length * layers, weightLimitedCount);
  if (maxCount > 10000) throw new RangeError('Plan trop grand.');
  const positions: PalletPosition[] = [];
  for (let layer = 0; layer < layers && positions.length < maxCount; layer++) {
    for (const pos of floor) {
      if (positions.length >= maxCount) break;
      positions.push({ ...pos, yMm: layer * height + height / 2 });
    }
  }
  const volumePerPalletM3 = a * b * height / 1e9;
  return { floorCount: floor.length, layers, weightLimitedCount, maxCount, volumePerPalletM3,
    totalM3: maxCount * volumePerPalletM3, totalWeightKg: maxCount * unitWeight, positions };
}
