export interface CapacityCargo {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  grossKg: number;
}

export interface CapacitySpace {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  payloadKg: number;
  doorWidthMm?: number;
  doorHeightMm?: number;
  floorLimitKgM2?: number;
}

export type CapacityLimit = 'space' | 'weight' | 'door' | 'floor';

export interface TransportCapacity {
  count: number;
  volumeM3: number;
  weightKg: number;
  limit: CapacityLimit;
  orientation: 'lengthwise' | 'rotated';
}

/**
 * Estimation par grille homogène, cartons debout et rotation horizontale possible.
 * Le contrôle de porte est dimensionnel et individuel. Le chemin de manutention,
 * les palettes, les charges cumulées au sol et le centrage restent à vérifier.
 * Cette grille ne recherche pas un placement optimal.
 */
export function estimateTransportCapacity(cargo: CapacityCargo, space: CapacitySpace): TransportCapacity {
  const dimensions = [cargo.lengthCm, cargo.widthCm, cargo.heightCm,
    space.lengthMm, space.widthMm, space.heightMm, space.payloadKg];
  const optional = [space.doorWidthMm, space.doorHeightMm, space.floorLimitKgM2];
  if (dimensions.some(n => !Number.isFinite(n) || n <= 0) ||
    !Number.isFinite(cargo.grossKg) || cargo.grossKg < 0 ||
    optional.some(n => n !== undefined && (!Number.isFinite(n) || n <= 0))) {
    throw new RangeError('Dimensions ou limites de transport invalides.');
  }
  const empty = (limit: CapacityLimit): TransportCapacity => ({
    count: 0, volumeM3: 0, weightKg: 0, limit, orientation: 'lengthwise',
  });
  const l = cargo.lengthCm * 10, w = cargo.widthCm * 10, h = cargo.heightCm * 10;
  if ((space.doorWidthMm !== undefined && Math.min(l, w) > space.doorWidthMm) ||
    (space.doorHeightMm !== undefined && h > space.doorHeightMm)) return empty('door');
  const footprintM2 = cargo.lengthCm * cargo.widthCm / 10_000;
  if (space.floorLimitKgM2 !== undefined && cargo.grossKg / footprintM2 > space.floorLimitKgM2) {
    return empty('floor');
  }
  const layers = Math.floor(space.heightMm / h);
  const normal = Math.floor(space.lengthMm / l) * Math.floor(space.widthMm / w) * layers;
  const rotated = Math.floor(space.lengthMm / w) * Math.floor(space.widthMm / l) * layers;
  const orientation = rotated > normal ? 'rotated' : 'lengthwise';
  const spaceCount = Math.max(normal, rotated);
  const weightCount = cargo.grossKg > 0 ? Math.floor(space.payloadKg / cargo.grossKg) : Infinity;
  const count = Math.min(spaceCount, weightCount);
  if (!Number.isSafeInteger(count)) throw new RangeError('Capacité calculée hors limites.');
  return {
    count,
    volumeM3: count * cargo.lengthCm * cargo.widthCm * cargo.heightCm / 1_000_000,
    weightKg: count * cargo.grossKg,
    limit: weightCount < spaceCount ? 'weight' : 'space',
    orientation,
  };
}
