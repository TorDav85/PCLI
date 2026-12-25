import type { Produit } from '../stores/produits.store';
import type { EstimateResponse } from '../services/freight';
import { convertirEnEur, arrondi2, type TauxChange } from '../services/pricing';
import { getTauxDouane } from '../services/douanes';

// ── Types ──────────────────────────────────────────────────────────────────

export interface LandedCostLine {
  produit: Produit;
  pa_eur: number;              // PA unitaire converti en EUR
  pa_eur_total: number;        // pa_eur × qte_carton
  cbm_produit: number;         // cbm_carton × qte_carton
  fret_alloue_eur: number;     // quote-part fret proportionnelle au CBM
  cout_debarque_eur: number;   // pa_eur_total + fret_alloue_eur (valeur CIF approx.)
  cout_par_carton_eur: number; // cout_debarque_eur / qte_carton
  pct_fret: number;            // fret_alloue / cout_debarque × 100
  // ── Ph13 : Droits de douane EU ──────────────────────────────────────────
  droits_taux: number;          // taux de droit MFN EU (%) — 0 si pas de hs_code
  droits_eur: number;           // montant droits de douane EUR (sur valeur CIF)
  antidumping_taux: number;     // taux additionnel saisi par produit (%)
  antidumping_eur: number;      // montant additionnel sur la valeur CIF
  cout_total_eur: number;       // cout_debarque_eur + droits_eur
  cout_total_par_carton: number; // cout_total_eur / qte_carton
}

export interface LandedCostResult {
  lines: LandedCostLine[];
  skipped: Produit[];          // produits exclus (cbm ou qté manquants)
  freight_usd: number;
  freight_eur: number;
  cbm_total: number;
  pa_total_eur: number;
  total_debarque_eur: number;
  pct_fret_global: number;
  // ── Ph13 ────────────────────────────────────────────────────────────────
  droits_total_eur: number;    // somme de tous les droits de douane
  antidumping_total_eur: number;
  total_final_eur: number;     // total_debarque_eur + droits_total_eur
  has_droits: boolean;         // true si au moins un produit a un hs_code renseigné
}

// ── Calcul principal ────────────────────────────────────────────────────────

/**
 * Calcule le coût total d'importation (landed cost) en répartissant le fret
 * proportionnellement au volume CBM de chaque produit, et en intégrant les
 * droits de douane EU via les codes HS (Ph13).
 *
 * Formule :
 *   fret_alloué      = (cbm_produit / cbm_total) × freight_eur
 *   coût_débarqué    = pa_eur_total + fret_alloué          ← valeur CIF approx.
 *   droits_douane    = coût_débarqué × taux_HS / 100
 *   coût_total       = coût_débarqué + droits_douane
 *
 * @param tauxOverrides — taux de droit manuels par produit id (%)
 *   Overrides le taux MFN issu du code HS. Clé = produit.id.
 */
export function computeLandedCost(
  produits: Produit[],
  freight: EstimateResponse,
  taux: TauxChange,
  tauxOverrides: Record<string, number> = {},
  antidumpingTaux: Record<string, number> = {},
): LandedCostResult {
  const freight_eur = convertirEnEur(freight.total, 'USD', taux);

  const isValid = (p: Produit) => p.cbm_carton !== null && Number.isFinite(p.cbm_carton) && p.cbm_carton >= 0
    && p.qte_carton !== null && Number.isFinite(p.qte_carton) && p.qte_carton > 0
    && Number.isFinite(p.pa_devise) && p.pa_devise > 0;
  const valid   = produits.filter(isValid);
  const skipped = produits.filter(p => !isValid(p));

  const cbm_total = valid.reduce((s, p) => s + p.cbm_carton! * p.qte_carton!, 0);

  const lines: LandedCostLine[] = valid.map(p => {
    const pa_eur        = convertirEnEur(p.pa_devise, p.devise, taux);
    const pa_eur_total  = arrondi2(pa_eur * p.qte_carton!);
    const cbm_produit   = arrondi2(p.cbm_carton! * p.qte_carton!);
    const fret_alloue_eur = cbm_total > 0
      ? arrondi2((cbm_produit / cbm_total) * freight_eur)
      : 0;
    const cout_debarque_eur   = arrondi2(pa_eur_total + fret_alloue_eur);
    const cout_par_carton_eur = arrondi2(cout_debarque_eur / p.qte_carton!);
    const pct_fret = cout_debarque_eur > 0
      ? arrondi2((fret_alloue_eur / cout_debarque_eur) * 100)
      : 0;

    // ── Droits de douane EU (Ph13) ────────────────────────────────────────
    // Priorité : override manuel > taux MFN du code HS
    const droits_taux             = tauxOverrides[p.id] !== undefined
      ? tauxOverrides[p.id]
      : getTauxDouane(p.hs_code);
    const droits_eur              = arrondi2(cout_debarque_eur * droits_taux / 100);
    const tauxAdditionnel = antidumpingTaux[p.id];
    const antidumping_taux = Number.isFinite(tauxAdditionnel) && tauxAdditionnel > 0 ? tauxAdditionnel : 0;
    const antidumping_eur = arrondi2(cout_debarque_eur * antidumping_taux / 100);
    const cout_total_eur          = arrondi2(cout_debarque_eur + droits_eur + antidumping_eur);
    const cout_total_par_carton   = arrondi2(cout_total_eur / p.qte_carton!);

    return {
      produit: p, pa_eur, pa_eur_total, cbm_produit, fret_alloue_eur,
      cout_debarque_eur, cout_par_carton_eur, pct_fret,
      droits_taux, droits_eur, antidumping_taux, antidumping_eur, cout_total_eur, cout_total_par_carton,
    };
  });

  const pa_total_eur       = arrondi2(lines.reduce((s, l) => s + l.pa_eur_total, 0));
  const total_debarque_eur = arrondi2(lines.reduce((s, l) => s + l.cout_debarque_eur, 0));
  const droits_total_eur   = arrondi2(lines.reduce((s, l) => s + l.droits_eur, 0));
  const antidumping_total_eur = arrondi2(lines.reduce((s, l) => s + l.antidumping_eur, 0));
  const total_final_eur    = arrondi2(total_debarque_eur + droits_total_eur + antidumping_total_eur);
  const pct_fret_global    = total_debarque_eur > 0
    ? arrondi2((freight_eur / total_debarque_eur) * 100)
    : 0;
  const has_droits = lines.some(l => l.droits_taux > 0);

  return {
    lines,
    skipped,
    freight_usd:      freight.total,
    freight_eur,
    cbm_total:        arrondi2(cbm_total),
    pa_total_eur,
    total_debarque_eur,
    pct_fret_global,
    droits_total_eur,
    antidumping_total_eur,
    total_final_eur,
    has_droits,
  };
}
