import { describe, expect, it } from 'vitest';
import { modifiedInPeriod } from './dashboard-period';

describe('modifiedInPeriod', () => {
  const now = Date.parse('2026-03-17T12:00:00Z');
  it('inclut la limite de période', () => {
    expect(modifiedInPeriod('2026-02-15T12:00:00Z', '30', now)).toBe(true);
    expect(modifiedInPeriod('2026-02-15T11:59:59Z', '30', now)).toBe(false);
  });
  it('écarte les dates invalides et futures pour les périodes limitées', () => {
    expect(modifiedInPeriod('invalide', '90', now)).toBe(false);
    expect(modifiedInPeriod('2027-01-01', '90', now)).toBe(false);
    expect(modifiedInPeriod('invalide', 'all', now)).toBe(true);
  });
});
import { volumeByMonth } from './dashboard-period';

it('regroupe les volumes actuels par mois de modification', () => {
  const months = volumeByMonth([
    { updated_at: '2026-03-01T10:00:00Z', produits: [{ cbm_carton: 2, qte_carton: 3 }] },
    { updated_at: 'invalid', produits: [{ cbm_carton: 5, qte_carton: 5 }] },
  ], new Date('2026-03-17T12:00:00Z'));
  expect(months).toHaveLength(6);
  expect(months.at(-1)).toEqual({ month: '2026-03', cbm: 6 });
  expect(months.slice(0, -1).every(month => month.cbm === 0)).toBe(true);
});
