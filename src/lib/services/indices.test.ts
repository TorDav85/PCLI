import { describe, it, expect } from 'vitest';
import { mapWorldBankPoints, computeLatest } from './indices';

describe('mapWorldBankPoints', () => {
  it('convertit et trie les années en dates YYYY-01-01', () => {
    const raw = [
      { date: '2022', value: 3.5 },
      { date: '2020', value: 2.1 },
    ];
    const result = mapWorldBankPoints(raw);
    expect(result[0]).toEqual({ date: '2020-01-01', value: 2.1 });
    expect(result[1]).toEqual({ date: '2022-01-01', value: 3.5 });
  });

  it('conserve les valeurs nulles', () => {
    const raw = [{ date: '2022', value: null }];
    const result = mapWorldBankPoints(raw);
    expect(result[0].value).toBeNull();
  });

  it('filtre les dates non-annuelles', () => {
    const raw = [
      { date: '2022Q1', value: 1 },
      { date: '2022', value: 2 },
      { date: '', value: 3 },
      { date: 'N/A', value: 4 },
    ];
    const result = mapWorldBankPoints(raw);
    expect(result).toHaveLength(1);
    expect(result[0].value).toBe(2);
  });

  it('retourne tableau vide sur entrée vide', () => {
    expect(mapWorldBankPoints([])).toEqual([]);
  });
});

describe('computeLatest', () => {
  it('calcule la dernière valeur et la variation', () => {
    const points = [
      { date: '2021-01-01', value: 2.0 },
      { date: '2022-01-01', value: 3.5 },
      { date: '2023-01-01', value: 3.0 },
    ];
    const r = computeLatest(points);
    expect(r.latestValue).toBe(3.0);
    expect(r.latestDate).toBe('2023-01-01');
    expect(r.variation1Y).toBe(-0.5);
  });

  it('variation positive arrondie à 2 décimales', () => {
    const points = [
      { date: '2022-01-01', value: 1.0 },
      { date: '2023-01-01', value: 2.333 },
    ];
    const r = computeLatest(points);
    expect(r.variation1Y).toBe(1.33);
  });

  it('retourne null si aucune valeur non-nulle', () => {
    const r = computeLatest([{ date: '2023-01-01', value: null }]);
    expect(r.latestValue).toBeNull();
    expect(r.latestDate).toBeNull();
    expect(r.variation1Y).toBeNull();
  });

  it('variation null si un seul point valide', () => {
    const r = computeLatest([{ date: '2023-01-01', value: 5.0 }]);
    expect(r.latestValue).toBe(5.0);
    expect(r.variation1Y).toBeNull();
  });

  it('ignore les valeurs nulles pour trouver la dernière réelle', () => {
    const points = [
      { date: '2021-01-01', value: 2.0 },
      { date: '2022-01-01', value: 3.5 },
      { date: '2023-01-01', value: null },
    ];
    const r = computeLatest(points);
    expect(r.latestValue).toBe(3.5);
    expect(r.latestDate).toBe('2022-01-01');
    expect(r.variation1Y).toBeCloseTo(1.5);
  });
});
