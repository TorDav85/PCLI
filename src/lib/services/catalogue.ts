import type { Produit } from '../stores/produits.store';

export interface CatalogueItem {
  id: string; source: string; sheet: string; row: number; image: string | null;
  description: string | null; description_fr: string | null; reference: string | null;
  hs_code: string | null; supplier: string | null; quantity: number | null;
  pieces_per_carton: number | null; cartons: number | null;
  unit_price: number | null; unit_price_rmb: number | null; unit_price_eur: number | null; unit_price_usd: number | null;
  total_price: number | null; total_price_rmb: number | null; total_price_eur: number | null; total_price_usd: number | null;
  currency: string | null; volume_m3: number | string | null;
  length_cm: number | null; width_cm: number | null; height_cm: number | null;
  gross_weight_kg: number | null; net_weight_kg: number | null;
  volume_carton_calc_m3: number | null; volume_total_calc_m3: number | null;
}

export type CatalogueCurrency = 'EUR' | 'USD' | 'CNY';

export function searchCatalogue(items: CatalogueItem[], query: string, withImage: boolean, currency: CatalogueCurrency | ''): CatalogueItem[] {
  const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  return items.filter(item => {
    if (withImage && !item.image || currency && cataloguePrice(item, currency) === null) return false;
    const text = normalize([item.description, item.description_fr, item.reference, item.supplier, item.source].join(' '));
    return terms.every(term => text.includes(term));
  });
}

export function cataloguePrice(item: CatalogueItem, currency: CatalogueCurrency): number | null {
  const direct = currency === 'EUR' ? item.unit_price_eur : currency === 'USD' ? item.unit_price_usd : item.unit_price_rmb;
  const value = direct ?? (item.currency?.toUpperCase() === currency || currency === 'CNY' && item.currency?.toUpperCase() === 'RMB' ? item.unit_price : null);
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** Les quantités et poids sources restent dans les notes jusqu’à confirmation de leur unité. */
export function catalogueToProduit(item: CatalogueItem, currency: CatalogueCurrency, confirmCartonDimensions: boolean): Omit<Produit, 'id' | 'ordre'> {
  const price = cataloguePrice(item, currency);
  if (price === null) throw new RangeError('Prix unitaire absent dans la devise choisie.');
  const positive = (n: number | null) => typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;
  const l = confirmCartonDimensions ? positive(item.length_cm) : null;
  const w = confirmCartonDimensions ? positive(item.width_cm) : null;
  const h = confirmCartonDimensions ? positive(item.height_cm) : null;
  const hs = String(item.hs_code ?? '').replace(/\D/g, '');
  return {
    ref: item.reference || '', description: item.description_fr || item.description || 'Produit',
    devise: currency, pa_devise: price, marge: null, qte_carton: null, qte_unite_ctn: null,
    cbm_carton: l && w && h ? l * w * h / 1_000_000 : null, poids_brut_kg: null,
    dim_l_cm: l, dim_l2_cm: w, dim_h_cm: h, moq: null, shape: null, gout: null, taille: null,
    hs_code: hs.length >= 4 && hs.length <= 8 ? hs : null, fragile: false,
    notes: `Source : ${item.source} · ${item.sheet} · ligne ${item.row}\nQuantité source : ${item.quantity ?? 'inconnue'} · cartons : ${item.cartons ?? 'inconnus'} · poids brut source : ${item.gross_weight_kg ?? 'inconnu'} kg. Vérifier les unités et le prix avant usage.`,
  };
}
