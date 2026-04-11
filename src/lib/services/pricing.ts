/**
 * Service pricing — fonctions pures testables (Vitest)
 * Convention marge : sur prix de vente (marge PV) sauf mention contraire
 * Arrondi : 2 décimales (Math.round * 100 / 100)
 */

export type DeviseCode = "CNY" | "USD" | "EUR" | string;

export interface TauxChange {
  /** Map devise → EUR (ex: CNY: 7.24 signifie 1 EUR = 7.24 CNY) */
  [devise: string]: number;
}

/**
 * Arrondi à 2 décimales (banker-safe pour affichage)
 */
export function arrondi2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * Convertit un prix dans une devise vers EUR
 * @param prix - montant dans la devise source
 * @param devise - code devise source (ex: "CNY")
 * @param taux - table des taux (1 EUR = X devise)
 */
export function convertirEnEur(
  prix: number,
  devise: DeviseCode,
  taux: TauxChange
): number {
  if (devise === "EUR") return prix;
  const tauxDevise = taux[devise];
  if (!tauxDevise || tauxDevise <= 0) {
    throw new Error(
      `Taux invalide pour ${devise}: ${tauxDevise}. Vérifiez vos paramètres.`
    );
  }
  return arrondi2(prix / tauxDevise);
}

/**
 * Prix cible (prix de vente) depuis marge sur prix de vente
 * PA / (1 - marge%)
 */
export function prixCibleDepuisMargeVente(
  prixAchat: number,
  margePct: number
): number {
  if (margePct >= 100) throw new Error("Marge PV ne peut pas être ≥ 100%");
  if (margePct < 0) throw new Error("Marge ne peut pas être négative");
  return arrondi2(prixAchat / (1 - margePct / 100));
}

/**
 * Prix cible depuis marge sur prix d'achat
 * PA × (1 + marge%)
 */
export function prixCibleDepuisMargeAchat(
  prixAchat: number,
  margePct: number
): number {
  if (margePct < 0) throw new Error("Marge ne peut pas être négative");
  return arrondi2(prixAchat * (1 + margePct / 100));
}

/**
 * Calcule la marge sur prix de vente (%)
 * (PV - PA) / PV × 100
 */
export function margeSurVente(prixAchat: number, prixVente: number): number {
  if (prixVente <= 0) throw new Error("Prix de vente doit être > 0");
  return arrondi2(((prixVente - prixAchat) / prixVente) * 100);
}

/**
 * Calcule la marge sur prix d'achat (%)
 * (PV - PA) / PA × 100
 */
export function margeSurAchat(prixAchat: number, prixVente: number): number {
  if (prixAchat <= 0) throw new Error("Prix d'achat doit être > 0");
  return arrondi2(((prixVente - prixAchat) / prixAchat) * 100);
}

/**
 * Applique une marge globale à un prix d'achat en EUR
 * Retourne le prix cible en EUR arrondi à 2 décimales
 */
export function appliquerMargeGlobale(
  prixAchatDevise: number,
  devise: DeviseCode,
  taux: TauxChange,
  margePct: number,
  baseCalcMarge: "vente" | "achat" = "vente"
): number {
  const prixEur = convertirEnEur(prixAchatDevise, devise, taux);
  return baseCalcMarge === "vente"
    ? prixCibleDepuisMargeVente(prixEur, margePct)
    : prixCibleDepuisMargeAchat(prixEur, margePct);
}

/**
 * Âge d'un taux en heures depuis son horodatage ISO
 */
export function ageTrauxHeures(horodatage: string): number {
  const ts = new Date(horodatage).getTime();
  if (isNaN(ts)) throw new Error(`Horodatage invalide: ${horodatage}`);
  return (Date.now() - ts) / 3_600_000;
}

/**
 * Vérifie si un taux est périmé (> seuil_heures)
 */
export function tauxPerime(horodatage: string, seuilHeures = 48): boolean {
  return ageTrauxHeures(horodatage) > seuilHeures;
}
