import { describe, expect, it } from 'vitest';
import { calculateFreightPricing } from './freight-pricing';
import type { MultiCargoItem } from './multi-cargo';

const item: MultiCargoItem = { id: 'a', label: 'Carton', lengthCm: 100, widthCm: 50, heightCm: 40,
  grossKg: 20, quantity: 2, color: '#ffffff' };

describe('calculateFreightPricing', () => {
  it('calcule les poids et volumes totaux avant le maximum taxable', () => {
    const result = calculateFreightPricing([item, { ...item, id: 'b', grossKg: 200, quantity: 1 }], 3, 1);
    expect(result.volumeM3).toBeCloseTo(0.6);
    expect(result.actualKg).toBe(240);
    expect(result.air.volumetricKg).toBeCloseTo(100);
    expect(result.air.taxableKg).toBe(240);
    expect(result.air.cost).toBe(720);
    expect(result.cargo.volumetricKg).toBeCloseTo(600);
    expect(result.cargo.cost).toBe(600);
    expect(result.cargo.effectiveRate).toBe(2.5);
  });
  it('arrondit vers le haut selon le mode et laisse un tarif absent vide', () => {
    const result = calculateFreightPricing([{ ...item, quantity: 1, grossKg: 33.4 }], 2, null);
    expect(result.air.taxableKg).toBeCloseTo(33.4);
    expect(result.air.billedKg).toBe(33.5);
    expect(result.air.cost).toBe(67);
    expect(result.cargo.billedKg).toBe(200);
    expect(result.cargo.cost).toBeNull();
    expect(result.cargo.effectiveRate).toBeNull();
  });
  it('calcule le poids aérien volumétrique et ne facture pas les valeurs nulles par défaut', () => {
    const result = calculateFreightPricing([item], null, null);
    expect(result.air.volumetricKg).toBeCloseTo(400000 / 6000);
    expect(result.air.billedKg).toBe(67);
    expect(result.air.cost).toBeNull();
    expect(calculateFreightPricing([], 0, 0).air.cost).toBe(0);
  });
  it('refuse les tarifs et quantités invalides', () => {
    expect(() => calculateFreightPricing([item], -1, null)).toThrow(RangeError);
    expect(() => calculateFreightPricing([{ ...item, quantity: 1.5 }], null, null)).toThrow(RangeError);
  });
});
