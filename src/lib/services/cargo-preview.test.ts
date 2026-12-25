import { describe, expect, it } from 'vitest';
import { calculateCargoPreview, cartonsPerLayer, looseCargoLayout, volumeScale } from './cargo-preview';

const dimensions = { lengthCm: 60, widthCm: 35, heightCm: 50 };

describe('calculateCargoPreview', () => {
  it('limite les cartons libres au volume et à la charge utile', () => {
    const result = looseCargoLayout(
      { lengthMm: 1200, widthMm: 800, heightMm: 1000, payloadKg: 100 },
      { lengthMm: 600, widthMm: 350, heightMm: 500, grossKg: 44 }, 10,
    );
    expect(result.capacity).toBe(2);
    expect(result.positions).toHaveLength(2);
    expect(result.positions[0].yMm).toBe(250);
  });
  it('compare les deux orientations des cartons sur la palette', () => {
    expect(cartonsPerLayer(1200, 800, 600, 350)).toBe(4);
    expect(cartonsPerLayer(1200, 800, 800, 600)).toBe(2);
    expect(cartonsPerLayer(1200, 800, 1300, 900, 50)).toBe(1);
    expect(cartonsPerLayer(1200, 800, 0, 350)).toBe(0);
  });
  it('calcule les poids de l’exemple en aérien et cargo', () => {
    const result = calculateCargoPreview(dimensions, 44, 1, 0);
    expect(result?.volumeM3).toBeCloseTo(0.105);
    expect(result?.airKg).toBe(17.5);
    expect(result?.cargoKg).toBe(105);
    expect(result?.airChargeableKg).toBe(44);
    expect(result?.cargoChargeableKg).toBe(105);
  });

  it('applique la majoration au volume et conserve le poids réel', () => {
    const result = calculateCargoPreview(dimensions, 44, 2, 20);
    expect(result?.adjustedVolumeM3).toBeCloseTo(0.126);
    expect(result?.totalVolumeM3).toBeCloseTo(0.252);
    expect(result?.totalGrossKg).toBe(88);
    expect(result?.totalCargoChargeableKg).toBeCloseTo(252);
    expect(volumeScale(20) ** 3).toBeCloseTo(1.2);
  });

  it('refuse les valeurs invalides', () => {
    expect(calculateCargoPreview({ ...dimensions, lengthCm: 0 }, 44, 1, 0)).toBeNull();
    expect(calculateCargoPreview(dimensions, 44, 0, 0)).toBeNull();
    expect(calculateCargoPreview(dimensions, 44, 1, -5)).toBeNull();
  });
});
