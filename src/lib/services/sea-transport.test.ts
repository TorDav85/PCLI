import { describe, expect, it } from 'vitest';
import { CONTAINER_MODELS, planSeaCargo } from './sea-transport';
import type { MultiCargoItem } from './multi-cargo';

const item = (overrides: Partial<MultiCargoItem> = {}): MultiCargoItem => ({
  id: 'a', label: 'Carton', lengthCm: 100, widthCm: 80, heightCm: 100,
  grossKg: 20, quantity: 2, color: '#b78a52', ...overrides,
});

describe('transport maritime', () => {
  it('expose les dimensions, ouvertures et charges des trois modèles', () => {
    expect(CONTAINER_MODELS['20DV']).toMatchObject({
      lengthMm: 5898, widthMm: 2352, heightMm: 2393,
      doorWidthMm: 2340, doorHeightMm: 2280, payloadKg: 28300,
    });
    expect(CONTAINER_MODELS['40DV']).toMatchObject({ lengthMm: 12032, payloadKg: 28870 });
    expect(CONTAINER_MODELS['40HC']).toMatchObject({ heightMm: 2698, doorHeightMm: 2585, payloadKg: 28690 });
    expect(CONTAINER_MODELS['40HC'].sourceUrl).toContain('maersk.com');
  });

  it('exclut les cartons trop hauts pour la porte même si le volume intérieur suffit', () => {
    const items = [item({ heightCm: 230 })];
    expect(planSeaCargo(items, '20DV')).toMatchObject({ requestedCount: 2, placedCount: 0, unplacedCount: 2 });
    expect(planSeaCargo(items, '40HC').placedCount).toBe(2);
  });

  it('accepte une largeur passant après rotation et compte les exclusions', () => {
    const result = planSeaCargo([
      item({ lengthCm: 250, widthCm: 100, quantity: 1 }),
      item({ id: 'b', lengthCm: 235, widthCm: 235, quantity: 3 }),
    ], '20DV');
    expect(result).toMatchObject({ requestedCount: 4, placedCount: 1, unplacedCount: 3 });
  });

  it('refuse les données invalides même pour les cartons exclus par la porte', () => {
    expect(() => planSeaCargo([item({ heightCm: 300, quantity: -1 })], '20DV')).toThrow(RangeError);
    expect(() => planSeaCargo([item(), item({ heightCm: 300 })], '20DV')).toThrow(RangeError);
  });
});
