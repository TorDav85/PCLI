import { describe, it, expect } from 'vitest';
import { computeLandedCost } from './landed-cost';
import type { EstimateResponse } from './freight';
import type { Produit } from '../stores/produits.store';

// ── Fixtures ────────────────────────────────────────────────────────────────

const taux = { CNY: 7.24, USD: 1.08 };

const freight: EstimateResponse = {
  pol: 'CNSHA', pod: 'NLRTM',
  container_type: '40HC',
  departure_date: '2026-04-01',
  min_rate: 1100, max_rate: 2000, base_rate: 1500,
  surcharges: { BAF: 330, THC: 130, ECA: 80 },
  total: 2040,          // USD
  transit_days: 30,
  currency: 'USD',
  data_source: 'snapshot',
  proxy_route: null,
};

function makeProduit(overrides: Partial<Produit>): Produit {
  return {
    id: 'p1', ordre: 1, ref: 'REF1', description: 'Produit test',
    devise: 'CNY', pa_devise: 10, marge: null,
    qte_carton: 10, qte_unite_ctn: null, cbm_carton: 1.0, poids_brut_kg: 50,
    dim_l_cm: null, dim_l2_cm: null, dim_h_cm: null,
    shape: null, gout: null, taille: null, moq: null, notes: '',
    hs_code: null, fragile: false,
    ...overrides,
  };
}

// ── Tests ───────────────────────────────────────────────────────────────────

describe('computeLandedCost', () => {
  it('calcul de base avec 2 produits CNY', () => {
    const produits = [
      makeProduit({ id: 'p1', cbm_carton: 1.0, qte_carton: 10, pa_devise: 10, devise: 'CNY' }),
      makeProduit({ id: 'p2', cbm_carton: 2.0, qte_carton: 5,  pa_devise: 20, devise: 'CNY' }),
    ];
    const r = computeLandedCost(produits, freight, taux);

    expect(r.lines).toHaveLength(2);
    expect(r.skipped).toHaveLength(0);

    // PA total p1 : (10/7.24) × 10 ≈ 13.81 EUR
    // PA total p2 : (20/7.24) × 5  ≈ 13.81 EUR
    expect(r.lines[0].pa_eur_total).toBeGreaterThan(0);
    expect(r.lines[1].pa_eur_total).toBeGreaterThan(0);
  });

  it('invariant : sum(fret_alloué) ≈ freight_eur (±0.10 tolérance arrondi)', () => {
    const produits = [
      makeProduit({ id: 'p1', cbm_carton: 1.0, qte_carton: 10 }),
      makeProduit({ id: 'p2', cbm_carton: 2.0, qte_carton: 5  }),
    ];
    const r = computeLandedCost(produits, freight, taux);
    const sumFret = r.lines.reduce((s, l) => s + l.fret_alloue_eur, 0);
    expect(sumFret).toBeCloseTo(r.freight_eur, 1);
  });

  it('produit sans cbm_carton → dans skipped', () => {
    const produits = [
      makeProduit({ id: 'p1', cbm_carton: 1.0, qte_carton: 10 }),
      makeProduit({ id: 'p2', cbm_carton: null }),
    ];
    const r = computeLandedCost(produits, freight, taux);
    expect(r.lines).toHaveLength(1);
    expect(r.skipped).toHaveLength(1);
    expect(r.skipped[0].id).toBe('p2');
  });

  it('produit sans qte_carton → dans skipped', () => {
    const produits = [
      makeProduit({ id: 'p1', cbm_carton: 1.0, qte_carton: 10 }),
      makeProduit({ id: 'p2', qte_carton: null }),
    ];
    const r = computeLandedCost(produits, freight, taux);
    expect(r.lines).toHaveLength(1);
    expect(r.skipped).toHaveLength(1);
  });

  it('cbm_total = 0 → fret_alloue = 0 pour tous', () => {
    const produits = [
      makeProduit({ id: 'p1', cbm_carton: 0, qte_carton: 10 }),
    ];
    const r = computeLandedCost(produits, freight, taux);
    expect(r.lines[0].fret_alloue_eur).toBe(0);
  });

  it('pct_fret_global = freight_eur / total_debarque × 100', () => {
    const produits = [makeProduit({ cbm_carton: 1.0, qte_carton: 10 })];
    const r = computeLandedCost(produits, freight, taux);
    const expected = (r.freight_eur / r.total_debarque_eur) * 100;
    expect(r.pct_fret_global).toBeCloseTo(expected, 1);
  });

  it('devise USD correctement convertie', () => {
    const produits = [makeProduit({ pa_devise: 100, devise: 'USD', cbm_carton: 1.0, qte_carton: 1 })];
    const r = computeLandedCost(produits, freight, taux);
    // 100 USD / 1.08 ≈ 92.59 EUR
    expect(r.lines[0].pa_eur).toBeCloseTo(100 / 1.08, 1);
  });

  it('freight_eur = freight.total / taux.USD', () => {
    const produits = [makeProduit({ cbm_carton: 1.0, qte_carton: 5 })];
    const r = computeLandedCost(produits, freight, taux);
    expect(r.freight_eur).toBeCloseTo(freight.total / taux.USD, 1);
  });

  it('tauxOverrides : override MFN par produit id', () => {
    const produits = [
      makeProduit({ id: 'p1', cbm_carton: 1.0, qte_carton: 10, hs_code: '9403' }), // Ch.94 = 2.7%
      makeProduit({ id: 'p2', cbm_carton: 1.0, qte_carton: 10, hs_code: '9403' }),
    ];
    const base = computeLandedCost(produits, freight, taux);
    const overridden = computeLandedCost(produits, freight, taux, { p1: 15 });

    // p1 doit avoir 15% au lieu de 2.7%
    expect(overridden.lines[0].droits_taux).toBe(15);
    // p2 reste à 2.7%
    expect(overridden.lines[1].droits_taux).toBe(base.lines[1].droits_taux);
    // le total droits doit être plus élevé avec l'override 15%
    expect(overridden.droits_total_eur).toBeGreaterThan(base.droits_total_eur);
  });

  it('tauxOverrides = 0 : force droits à 0 même si hs_code présent', () => {
    const produits = [makeProduit({ id: 'p1', cbm_carton: 1.0, qte_carton: 10, hs_code: '6101' })]; // Ch.61 = 12%
    const base = computeLandedCost(produits, freight, taux);
    const overridden = computeLandedCost(produits, freight, taux, { p1: 0 });

    expect(base.lines[0].droits_taux).toBe(12);
    expect(overridden.lines[0].droits_taux).toBe(0);
    expect(overridden.droits_total_eur).toBe(0);
  });

  it('résultat déterministe — même input = même output', () => {
    const produits = [
      makeProduit({ id: 'p1', cbm_carton: 1.5, qte_carton: 8  }),
      makeProduit({ id: 'p2', cbm_carton: 0.8, qte_carton: 12 }),
    ];
    const r1 = computeLandedCost(produits, freight, taux);
    const r2 = computeLandedCost(produits, freight, taux);
    expect(r1.total_debarque_eur).toBe(r2.total_debarque_eur);
    expect(r1.freight_eur).toBe(r2.freight_eur);
    expect(r1.lines[0].cout_par_carton_eur).toBe(r2.lines[0].cout_par_carton_eur);
  });
});
