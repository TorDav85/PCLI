import { describe, expect, it } from 'vitest';
import { cataloguePrice, catalogueToProduit, searchCatalogue, type CatalogueItem } from './catalogue';

const item: CatalogueItem = {
  id: 'a', source: 'source.xlsx', sheet: 'Feuil1', row: 2, image: '/image.webp',
  description: 'Café', description_fr: null, reference: 'ABC', hs_code: null, supplier: null,
  quantity: 50, pieces_per_carton: null, cartons: 5, unit_price: null,
  unit_price_rmb: 20, unit_price_eur: 3, unit_price_usd: null,
  total_price: null, total_price_rmb: null, total_price_eur: null, total_price_usd: null,
  currency: null, volume_m3: null, length_cm: 60, width_cm: 35, height_cm: 50,
  gross_weight_kg: 44, net_weight_kg: null, volume_carton_calc_m3: 0.105, volume_total_calc_m3: null,
};

describe('catalogue', () => {
  it('recherche sans accents et applique les filtres', () => {
    expect(searchCatalogue([item], 'cafe abc', true, 'EUR')).toEqual([item]);
    expect(searchCatalogue([item], '', false, 'USD')).toEqual([]);
    expect(searchCatalogue([{ ...item, image: null }], '', true, '')).toEqual([]);
  });
  it('ne convertit pas un prix dans une autre devise', () => {
    expect(cataloguePrice(item, 'CNY')).toBe(20);
    expect(cataloguePrice(item, 'USD')).toBeNull();
    expect(() => catalogueToProduit(item, 'USD', true)).toThrow();
  });
  it('importe les dimensions uniquement après confirmation des unités', () => {
    expect(catalogueToProduit(item, 'EUR', false).cbm_carton).toBeNull();
    const produit = catalogueToProduit(item, 'EUR', true);
    expect(produit.cbm_carton).toBeCloseTo(0.105);
    expect(produit.poids_brut_kg).toBeNull();
    expect(produit.qte_carton).toBeNull();
    expect(produit.pa_devise).toBe(3);
  });
});
