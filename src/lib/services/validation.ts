/**
 * Validations métier pures — fonctions testables (Vitest)
 */
import type { Produit } from "../stores/produits.store";

export type NiveauValidation = "erreur" | "avertissement";

export interface ErreurValidation {
  champ: keyof Produit | "global";
  message: string;
  niveau: NiveauValidation;
}

/**
 * Valide un produit (partiel) selon les règles métier.
 * Champs null/undefined → ignorés silencieusement.
 * Toutes les règles sont indépendantes (pas de short-circuit).
 */
export function validerProduit(p: Partial<Produit>): ErreurValidation[] {
  const errs: ErreurValidation[] = [];

  // pa_devise
  if (p.pa_devise !== undefined && p.pa_devise !== null) {
    if (p.pa_devise < 0) {
      errs.push({ champ: "pa_devise", message: "Prix d'achat négatif", niveau: "erreur" });
    } else if (p.pa_devise === 0) {
      errs.push({ champ: "pa_devise", message: "Prix d'achat à zéro — produit gratuit ?", niveau: "avertissement" });
    }
  }

  // cbm_carton
  if (p.cbm_carton !== undefined && p.cbm_carton !== null) {
    if (p.cbm_carton < 0) {
      errs.push({ champ: "cbm_carton", message: "CBM/carton négatif", niveau: "erreur" });
    } else if (p.cbm_carton === 0) {
      errs.push({ champ: "cbm_carton", message: "CBM/carton à zéro — volume non renseigné", niveau: "avertissement" });
    }
  }

  // poids_brut_kg (0 est ok — pas encore pesé)
  if (p.poids_brut_kg !== undefined && p.poids_brut_kg !== null) {
    if (p.poids_brut_kg < 0) {
      errs.push({ champ: "poids_brut_kg", message: "Poids brut négatif", niveau: "erreur" });
    }
  }

  // qte_carton
  if (p.qte_carton !== undefined && p.qte_carton !== null) {
    if (p.qte_carton === 0) {
      errs.push({ champ: "qte_carton", message: "Quantité par carton à zéro", niveau: "erreur" });
    } else if (p.qte_carton < 0) {
      errs.push({ champ: "qte_carton", message: "Quantité par carton négative", niveau: "erreur" });
    }
  }

  // marge
  if (p.marge !== undefined && p.marge !== null) {
    if (p.marge >= 100) {
      errs.push({ champ: "marge", message: "Marge ≥ 100% (prix de vente impossible)", niveau: "erreur" });
    } else if (p.marge >= 95) {
      errs.push({ champ: "marge", message: "Marge ≥ 95% — vérifiez la saisie", niveau: "avertissement" });
    } else if (p.marge < 0) {
      errs.push({ champ: "marge", message: "Marge négative", niveau: "erreur" });
    }
  }

  return errs;
}
