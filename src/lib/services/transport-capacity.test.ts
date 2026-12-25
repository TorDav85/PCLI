import { describe, expect, it } from 'vitest';
import { estimateTransportCapacity, type CapacitySpace } from './transport-capacity';

const space: CapacitySpace = { lengthMm: 4000, widthMm: 2000, heightMm: 2000, payloadKg: 1000 };
const cargo = { lengthCm: 100, widthCm: 80, heightCm: 100, grossKg: 10 };

describe('estimateTransportCapacity', () => {
  it('calcule la grille et les totaux', () => {
    const result = estimateTransportCapacity(cargo, space);
    expect(result).toEqual({ count: 20, volumeM3: 16, weightKg: 200, limit: 'space', orientation: 'rotated' });
  });
  it('compare les deux orientations horizontales', () => {
    const result = estimateTransportCapacity({ ...cargo, lengthCm: 150, widthCm: 100 }, {
      ...space, lengthMm: 3000, widthMm: 3000, heightMm: 1000,
    });
    expect(result.count).toBe(6);
    const rotated = estimateTransportCapacity({ ...cargo, lengthCm: 150, widthCm: 100 }, {
      ...space, lengthMm: 3000, widthMm: 1500, heightMm: 1000,
    });
    expect(rotated).toMatchObject({ count: 3, orientation: 'rotated' });
  });
  it('limite la quantité par la charge utile', () => {
    expect(estimateTransportCapacity({ ...cargo, grossKg: 300 }, space))
      .toMatchObject({ count: 3, weightKg: 900, limit: 'weight' });
  });
  it('vérifie porte et charge surfacique individuelle', () => {
    expect(estimateTransportCapacity(cargo, { ...space, doorWidthMm: 700 }).limit).toBe('door');
    expect(estimateTransportCapacity({ ...cargo, grossKg: 2000 }, { ...space, floorLimitKgM2: 1000 }).limit).toBe('floor');
  });
  it('rejette les dimensions invalides', () => {
    expect(() => estimateTransportCapacity({ ...cargo, lengthCm: 0 }, space)).toThrow(RangeError);
  });
});
