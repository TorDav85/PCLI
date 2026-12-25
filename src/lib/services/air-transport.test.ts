import { describe, expect, it } from 'vitest';
import { AIRCRAFT_PRESETS, planAirCargo } from './air-transport';
import type { MultiCargoItem } from './multi-cargo';

const item: MultiCargoItem = {
  id: 'a', label: 'Carton', lengthCm: 100, widthCm: 80, heightCm: 70,
  grossKg: 20, quantity: 2, color: '#b97338',
};

describe('fret aérien', () => {
  it('place les colis compatibles avec la porte', () => {
    const plan = planAirCargo([item]);
    expect(plan.placedCount).toBe(2);
    expect(plan.unplacedCount).toBe(0);
    expect(AIRCRAFT_PRESETS.b777f.doorWidthMm).toBe(3720);
  });
  it('conserve les colis trop grands dans les non placés', () => {
    const plan = planAirCargo([{ ...item, heightCm: 306 }]);
    expect(plan.requestedCount).toBe(2);
    expect(plan.placedCount).toBe(0);
    expect(plan.unplacedCount).toBe(2);
  });
  it('rejette une quantité invalide même si le colis ne passe pas la porte', () => {
    expect(() => planAirCargo([{ ...item, quantity: -1, heightCm: 500 }])).toThrow();
  });
  it('écarte les colis dépassant la charge surfacique indicative', () => {
    const plan = planAirCargo([{ ...item, grossKg: 2000 }]);
    expect(plan.placedCount).toBe(0);
    expect(plan.unplacedCount).toBe(2);
  });
});
