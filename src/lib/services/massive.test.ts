import { describe, it, expect } from 'vitest';
import { mapMassivePoints, computeForexLatest } from './massive';

describe('mapMassivePoints', () => {
  it('convertit timestamp ms en YYYY-MM-DD et trie chronologiquement', () => {
    const results = [
      { t: 1704067200000, c: 7.85 }, // 2024-01-01
      { t: 1701388800000, c: 7.9 },  // 2023-12-01
    ];
    const points = mapMassivePoints(results);
    expect(points[0].date).toBe('2023-12-01');
    expect(points[0].value).toBe(7.9);
    expect(points[1].date).toBe('2024-01-01');
    expect(points[1].value).toBe(7.85);
  });

  it('filtre les valeurs NaN et Infinity', () => {
    const results = [
      { t: 1704067200000, c: NaN },
      { t: 1701388800000, c: Infinity },
      { t: 1698710400000, c: 7.9 },
    ];
    const points = mapMassivePoints(results);
    expect(points).toHaveLength(1);
    expect(points[0].value).toBe(7.9);
  });

  it('filtre les entrées sans timestamp', () => {
    const results = [
      { t: 0, c: 7.9 },
      { t: 1704067200000, c: 7.85 },
    ];
    const points = mapMassivePoints(results);
    expect(points).toHaveLength(1);
  });

  it('retourne tableau vide sur entrée vide', () => {
    expect(mapMassivePoints([])).toEqual([]);
  });
});

describe('computeForexLatest', () => {
  it('calcule la dernière valeur et la variation % sur la période', () => {
    const points = [
      { date: '2024-01-01', value: 7.8 },
      { date: '2024-06-01', value: 7.956 },
    ];
    const r = computeForexLatest(points);
    expect(r.latestValue).toBe(7.956);
    expect(r.latestDate).toBe('2024-06-01');
    expect(r.variation).toBeCloseTo(2.0, 0);
    expect(r.variationAbs).toBeCloseTo(0.156, 2);
  });

  it('retourne null si tableau vide', () => {
    const r = computeForexLatest([]);
    expect(r.latestValue).toBeNull();
    expect(r.variation).toBeNull();
    expect(r.variationAbs).toBeNull();
  });

  it('variation null si seul un point', () => {
    const r = computeForexLatest([{ date: '2024-01-01', value: 7.85 }]);
    expect(r.latestValue).toBe(7.85);
    expect(r.variation).toBeNull();
    expect(r.variationAbs).toBeNull();
  });

  it('variation négative quand le cours baisse', () => {
    const points = [
      { date: '2024-01-01', value: 8.0 },
      { date: '2024-12-01', value: 7.6 },
    ];
    const r = computeForexLatest(points);
    expect(r.variation).toBeLessThan(0);
    expect(r.variationAbs).toBeLessThan(0);
  });
});
