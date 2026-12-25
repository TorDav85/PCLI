import { describe, expect, it } from 'vitest';
import { calculatePalletPreview, CONTAINER_PRESETS, PALLET_PRESETS, type PalletPreviewOptions } from './pallet-preview';

const options: PalletPreviewOptions = {
  container: CONTAINER_PRESETS['20DV'],
  pallet: { ...PALLET_PRESETS.EUR1, tareKg: 25 },
  cargoHeightMm: 1000,
  cargoKg: 500,
};

describe('calculatePalletPreview', () => {
  it('place 11 EUR au sol en orientations mixtes dans un 20 pieds', () => {
    const result = calculatePalletPreview(options);
    expect(result.floorCount).toBe(11);
    expect(result.maxCount).toBe(11);
    expect(new Set(result.positions.map(p => p.rotation)).size).toBe(2);
    expect(result.volumePerPalletM3).toBeCloseTo(1.09824);
    expect(result.totalWeightKg).toBe(5775);
  });
  it('respecte les limites, le jeu et les encombrements avec débord', () => {
    const result = calculatePalletPreview({ ...options, gapMm: 10, overhangMm: 20 });
    for (const [i, p] of result.positions.entries()) {
      expect(p.xMm - p.lengthMm / 2).toBeGreaterThanOrEqual(0);
      expect(p.zMm - p.widthMm / 2).toBeGreaterThanOrEqual(0);
      expect(p.xMm + p.lengthMm / 2).toBeLessThanOrEqual(options.container.lengthMm);
      expect(p.zMm + p.widthMm / 2).toBeLessThanOrEqual(options.container.widthMm);
      for (const q of result.positions.slice(i + 1)) {
        expect(Math.abs(p.xMm - q.xMm) >= (p.lengthMm + q.lengthMm) / 2 + 10 ||
          Math.abs(p.zMm - q.zMm) >= (p.widthMm + q.widthMm) / 2 + 10).toBe(true);
      }
    }
    expect(result.volumePerPalletM3).toBeCloseTo(1240 * 840 * 1144 / 1e9);
  });
  it('limite par le poids, puis par la capacité individuelle', () => {
    const result = calculatePalletPreview({ ...options, cargoKg: 1500 });
    expect(result.weightLimitedCount).toBe(18);
    expect(result.maxCount).toBe(11);
    const heavy = calculatePalletPreview({ ...options, cargoKg: 1501 });
    expect(heavy.maxCount).toBe(0);
    const limited = calculatePalletPreview({ ...options, container: { ...options.container, payloadKg: 1100 } });
    expect(limited.maxCount).toBe(2);
    expect(limited.positions).toHaveLength(2);
  });
  it('empile uniquement sur demande et respecte la hauteur de porte', () => {
    const short = { ...options, cargoHeightMm: 800 };
    expect(calculatePalletPreview(short).layers).toBe(1);
    const stacked = calculatePalletPreview({ ...short, stackable: true });
    expect(stacked.layers).toBe(2);
    expect(stacked.positions[stacked.floorCount].yMm).toBeCloseTo(1416);
    expect(calculatePalletPreview({ ...options, cargoHeightMm: 2200 }).maxCount).toBe(0);
  });
  it('refuse les dimensions invalides', () => {
    expect(() => calculatePalletPreview({ ...options, gapMm: -1 })).toThrow(RangeError);
    expect(() => calculatePalletPreview({ ...options, cargoKg: NaN })).toThrow(RangeError);
  });
});
