import { describe, expect, it } from 'vitest';
import { planMultiCargo, type MultiCargoItem } from './multi-cargo';

const item: MultiCargoItem = { id: 'a', label: 'Carton', lengthCm: 100, widthCm: 50,
  heightCm: 50, grossKg: 10, quantity: 4, color: '#abcdef' };
const container = { lengthMm: 1000, widthMm: 1000, heightMm: 2000, payloadKg: 100 };

describe('planMultiCargo', () => {
  it('place et mesure plusieurs produits avec des centres en millimètres', () => {
    const result = planMultiCargo([item, { ...item, id: 'b', quantity: 2 }], container);
    expect(result.placedCount).toBe(6);
    expect(result.unplacedCount).toBe(0);
    expect(result.weightKg).toBe(60);
    expect(result.volumeM3).toBeCloseTo(1.5);
    expect(result.placements[0].xMm).toBe(500);
    expect(result.placements[0].yMm).toBe(250);
    expect(new Set(result.placements.map(p => p.id)).size).toBe(6);
    for (const p of result.placements) {
      expect(p.xMm - p.lengthMm / 2).toBeGreaterThanOrEqual(0);
      expect(p.xMm + p.lengthMm / 2).toBeLessThanOrEqual(container.lengthMm);
      expect(p.yMm + p.heightMm / 2).toBeLessThanOrEqual(container.heightMm);
      expect(p.zMm + p.widthMm / 2).toBeLessThanOrEqual(container.widthMm);
      for (const q of result.placements.filter(q => q.id !== p.id)) {
        expect(Math.abs(p.xMm - q.xMm) >= (p.lengthMm + q.lengthMm) / 2 ||
          Math.abs(p.yMm - q.yMm) >= (p.heightMm + q.heightMm) / 2 ||
          Math.abs(p.zMm - q.zMm) >= (p.widthMm + q.widthMm) / 2).toBe(true);
      }
    }
  });
  it('essaie la rotation horizontale et conserve la hauteur', () => {
    const result = planMultiCargo([{ ...item, quantity: 1 }],
      { lengthMm: 500, widthMm: 1000, heightMm: 500, payloadKg: 10 });
    expect(result.placedCount).toBe(1);
    expect(result.placements[0]).toMatchObject({ lengthMm: 500, widthMm: 1000, heightMm: 500 });
  });
  it('respecte la charge utile et compte les cartons restants', () => {
    const result = planMultiCargo([item, { ...item, id: 'b', grossKg: 1 }], { ...container, payloadKg: 21 });
    expect(result.weightKg).toBeLessThanOrEqual(21);
    expect(result.requestedCount).toBe(8);
    expect(result.unplacedCount).toBe(8 - result.placedCount);
  });
  it('laisse les cartons trop grands non placés', () => {
    const result = planMultiCargo([{ ...item, lengthCm: 200 }], container);
    expect(result.placedCount).toBe(0);
    expect(result.unplacedCount).toBe(4);
  });
  it('borne la génération et refuse les entrées invalides', () => {
    const result = planMultiCargo([{ ...item, quantity: 1000000 }],
      { lengthMm: 100000, widthMm: 100000, heightMm: 100000, payloadKg: 10000000 });
    expect(result.placedCount).toBeLessThanOrEqual(500);
    expect(result.unplacedCount).toBeGreaterThan(0);
    expect(() => planMultiCargo([{ ...item, quantity: -1 }], container)).toThrow(RangeError);
    expect(() => planMultiCargo([item, item], container)).toThrow(RangeError);
  });
});
