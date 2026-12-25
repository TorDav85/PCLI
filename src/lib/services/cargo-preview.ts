export interface CargoDimensions {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
}

export const AIR_CM3_PER_KG = 6000;
export const CARGO_CM3_PER_KG = 1000;

/** Majoration du volume, répartie également sur les trois dimensions. */
export function volumeScale(percentage: number): number {
  const safe = Number.isFinite(percentage) ? Math.max(0, percentage) : 0;
  return Math.cbrt(1 + safe / 100);
}

/** Nombre de cartons par couche sur une empreinte, avec rotation à 90°. */
export function cartonsPerLayer(lengthMm: number, widthMm: number, cartonLengthMm: number, cartonWidthMm: number, overhangMm = 0): number {
  if (![lengthMm, widthMm, cartonLengthMm, cartonWidthMm].every(n => Number.isFinite(n) && n > 0)
    || !Number.isFinite(overhangMm) || overhangMm < 0) return 0;
  const l = lengthMm + 2 * overhangMm;
  const w = widthMm + 2 * overhangMm;
  return Math.max(
    Math.floor(l / cartonLengthMm + 1e-9) * Math.floor(w / cartonWidthMm + 1e-9),
    Math.floor(l / cartonWidthMm + 1e-9) * Math.floor(w / cartonLengthMm + 1e-9),
  );
}

/** Placement régulier de cartons libres, en millimètres, limité pour le rendu. */
export function looseCargoLayout(
  container: { lengthMm: number; widthMm: number; heightMm: number; payloadKg: number; doorHeightMm?: number },
  carton: { lengthMm: number; widthMm: number; heightMm: number; grossKg: number },
  quantity: number,
) {
  const { lengthMm: l, widthMm: w, heightMm: h, grossKg } = carton;
  const empty = { capacity: 0, positions: [] as { xMm: number; yMm: number; zMm: number; lengthMm: number; widthMm: number; rotation: 0 | 90 }[] };
  if (![l, w, h, container.lengthMm, container.widthMm, container.heightMm, container.payloadKg].every(n => Number.isFinite(n) && n > 0)
    || !Number.isFinite(grossKg) || grossKg < 0 || !Number.isInteger(quantity) || quantity < 1) return empty;
  const count = (space: number, size: number) => Math.floor(space / size + 1e-9);
  const normal = count(container.lengthMm, l) * count(container.widthMm, w);
  const rotated = count(container.lengthMm, w) * count(container.widthMm, l);
  const rotation = rotated > normal ? 90 : 0;
  const lengthMm = rotation === 0 ? l : w;
  const widthMm = rotation === 0 ? w : l;
  const nx = count(container.lengthMm, lengthMm);
  const nz = count(container.widthMm, widthMm);
  const ny = count(Math.min(container.heightMm, container.doorHeightMm ?? container.heightMm) - 50, h);
  const capacity = Math.max(0, Math.min(nx * nz * ny, grossKg > 0 ? Math.floor(container.payloadKg / grossKg) : Infinity));
  const positions: typeof empty.positions = [];
  for (let y = 0; y < ny && positions.length < Math.min(quantity, capacity, 1000); y++) {
    for (let x = 0; x < nx && positions.length < Math.min(quantity, capacity, 1000); x++) {
      for (let z = 0; z < nz && positions.length < Math.min(quantity, capacity, 1000); z++) {
        positions.push({ xMm: (x + 0.5) * lengthMm, yMm: (y + 0.5) * h, zMm: (z + 0.5) * widthMm, lengthMm, widthMm, rotation });
      }
    }
  }
  return { capacity, positions };
}

export function calculateCargoPreview(dimensions: CargoDimensions, grossKg: number, quantity: number, percentage: number) {
  const { lengthCm, widthCm, heightCm } = dimensions;
  if (![lengthCm, widthCm, heightCm].every(n => Number.isFinite(n) && n > 0)
    || !Number.isFinite(grossKg) || grossKg < 0 || !Number.isInteger(quantity) || quantity < 1
    || !Number.isFinite(percentage) || percentage < 0) return null;

  const cm3 = lengthCm * widthCm * heightCm;
  const adjustedCm3 = cm3 * (1 + percentage / 100);
  const scale = volumeScale(percentage);
  return {
    volumeM3: cm3 / 1_000_000,
    adjustedVolumeM3: adjustedCm3 / 1_000_000,
    adjustedDimensions: { lengthCm: lengthCm * scale, widthCm: widthCm * scale, heightCm: heightCm * scale },
    airKg: cm3 / AIR_CM3_PER_KG,
    cargoKg: cm3 / CARGO_CM3_PER_KG,
    adjustedAirKg: adjustedCm3 / AIR_CM3_PER_KG,
    adjustedCargoKg: adjustedCm3 / CARGO_CM3_PER_KG,
    airChargeableKg: Math.max(grossKg, adjustedCm3 / AIR_CM3_PER_KG),
    cargoChargeableKg: Math.max(grossKg, adjustedCm3 / CARGO_CM3_PER_KG),
    totalVolumeM3: adjustedCm3 / 1_000_000 * quantity,
    totalGrossKg: grossKg * quantity,
    totalAirChargeableKg: Math.max(grossKg, adjustedCm3 / AIR_CM3_PER_KG) * quantity,
    totalCargoChargeableKg: Math.max(grossKg, adjustedCm3 / CARGO_CM3_PER_KG) * quantity,
  };
}
