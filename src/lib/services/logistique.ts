/**
 * Service logistique — fonctions pures testables (Vitest)
 * Unités : dimensions en cm, poids en kg, CBM en m³
 */

export interface DimensionsCarton {
  /** Longueur en cm */
  L: number;
  /** Largeur en cm */
  l: number;
  /** Hauteur en cm */
  H: number;
}

export interface Conteneur {
  code: string;
  label: string;
  volume_m3: number;
  charge_max_kg: number;
  longueur_int_m: number;
  largeur_int_m: number;
  hauteur_int_m: number;
}

export const CONTENEURS: Record<string, Conteneur> = {
  "20GP": {
    code: "20GP",
    label: "20' Standard",
    volume_m3: 33.1,        // 5.90 × 2.35 × 2.39 m (volume géométrique interne)
    charge_max_kg: 26_000,  // ISO rating ≈ 28 270 kg
    longueur_int_m: 5.9,
    largeur_int_m: 2.35,
    hauteur_int_m: 2.39,
  },
  "40GP": {
    code: "40GP",
    label: "40' Standard",
    volume_m3: 67.5,        // 12.03 × 2.35 × 2.39 m
    charge_max_kg: 26_700,  // ISO standard (tare ~3 780 kg, MGW 30 480 kg)
    longueur_int_m: 12.03,
    largeur_int_m: 2.35,
    hauteur_int_m: 2.39,
  },
  "40HC": {
    code: "40HC",
    label: "40' High Cube",
    volume_m3: 76.0,        // 12.03 × 2.35 × 2.69 m
    charge_max_kg: 26_460,  // ISO standard (tare ~4 020 kg, MGW 30 480 kg)
    longueur_int_m: 12.03,
    largeur_int_m: 2.35,
    hauteur_int_m: 2.69,
  },
  "45HC": {
    code: "45HC",
    label: "45' High Cube",
    volume_m3: 86.0,        // 13.55 × 2.35 × 2.69 m ≈ 85.7 m³
    charge_max_kg: 27_600,  // ISO standard (tare ~4 900 kg, MGW 32 500 kg)
    longueur_int_m: 13.55,
    largeur_int_m: 2.35,
    hauteur_int_m: 2.69,
  },
};

/**
 * CBM d'un carton (m³) depuis dimensions en cm
 */
export function cbmCarton(dims: DimensionsCarton): number {
  if (dims.L <= 0 || dims.l <= 0 || dims.H <= 0) {
    throw new Error("Les dimensions du carton doivent être > 0");
  }
  return (dims.L / 100) * (dims.l / 100) * (dims.H / 100);
}

/**
 * CBM total pour une quantité de cartons
 */
export function cbmTotal(cbmUnite: number, qteCartons: number): number {
  if (qteCartons < 0) throw new Error("La quantité de cartons ne peut pas être négative");
  return Math.round(cbmUnite * qteCartons * 1_000_000) / 1_000_000;
}

/**
 * Nombre de cartons depuis une quantité d'articles et pièces par carton
 * Arrondi au plafond (on ne peut pas avoir un demi-carton)
 */
export function nbCartons(qteArticles: number, pcsCtn: number): number {
  if (pcsCtn <= 0) throw new Error("Le nombre de pièces par carton doit être > 0");
  return Math.ceil(qteArticles / pcsCtn);
}

/**
 * Poids total (kg) = poids par carton × nombre de cartons
 */
export function poidsTotal(poidsCartonKg: number, qteCartons: number): number {
  return Math.round(poidsCartonKg * qteCartons * 100) / 100;
}

/**
 * Poids volumétrique aérien : CBM × 167 kg/m³
 */
export function poidsVolumetrique(cbm: number): number {
  return Math.round(cbm * 167 * 100) / 100;
}

/**
 * Taux de remplissage d'un conteneur (0–100%)
 * @returns pourcentage arrondi à 1 décimale
 */
export function tauxRemplissage(cbmTotal: number, codeConteneur: string): number {
  const ctn = CONTENEURS[codeConteneur];
  if (!ctn) throw new Error(`Conteneur inconnu: ${codeConteneur}`);
  return Math.round((cbmTotal / ctn.volume_m3) * 1000) / 10;
}

/**
 * Couleur sémantique du taux de remplissage
 * vert < 80%, orange 80–95%, rouge > 95%
 */
export function couleurRemplissage(pct: number): "vert" | "orange" | "rouge" {
  if (pct < 80) return "vert";
  if (pct <= 95) return "orange";
  return "rouge";
}

/**
 * Nombre de conteneurs nécessaires (arrondi au plafond)
 */
export function nbConteneurs(cbmTotal: number, codeConteneur: string): number {
  const ctn = CONTENEURS[codeConteneur];
  if (!ctn) throw new Error(`Conteneur inconnu: ${codeConteneur}`);
  return Math.ceil(cbmTotal / ctn.volume_m3);
}

export interface ResultatConteneur {
  /** null si volume dépasse 45HC */
  conteneur: Conteneur | null;
  /** true si le meilleur conteneur volume dépasse charge_max */
  contraintePoids: boolean;
  /** 0 si ok, positif si dépassement */
  depassementKg: number;
}

/**
 * Sélectionne le conteneur optimal en tenant compte du volume ET du poids.
 * Ordre de priorité : volume d'abord, puis poids si contrainte détectée.
 */
export function conteneurOptimal(cbmTotal: number, poidsTotalKg: number): ResultatConteneur {
  const conteneurs = Object.values(CONTENEURS); // 20GP → 40GP → 40HC → 45HC
  const parVolume = conteneurs.find((c) => c.volume_m3 >= cbmTotal);

  if (!parVolume) {
    return { conteneur: null, contraintePoids: false, depassementKg: 0 };
  }

  const depassementKg = Math.max(0, poidsTotalKg - parVolume.charge_max_kg);

  if (depassementKg > 0) {
    // Chercher le plus petit conteneur satisfaisant VOLUME et POIDS
    const mieux = conteneurs.find(
      (c) => c.volume_m3 >= cbmTotal && c.charge_max_kg >= poidsTotalKg
    );
    return {
      conteneur: mieux ?? parVolume,
      contraintePoids: true,
      depassementKg,
    };
  }

  return { conteneur: parVolume, contraintePoids: false, depassementKg: 0 };
}

export interface RecapLogistique {
  cbm_total: number;
  poids_total_kg: number;
  nb_cartons: number;
  taux_remplissage_pct: number;
  couleur: "vert" | "orange" | "rouge";
  nb_conteneurs: number;
}

/**
 * Récapitulatif logistique complet
 */
export function recapLogistique(
  dims: DimensionsCarton,
  qteArticles: number,
  pcsCtn: number,
  poidsCartonKg: number,
  codeConteneur: string
): RecapLogistique {
  const cartons = nbCartons(qteArticles, pcsCtn);
  const cbmUnit = cbmCarton(dims);
  const cbm = cbmTotal(cbmUnit, cartons);
  const poids = poidsTotal(poidsCartonKg, cartons);
  const pct = tauxRemplissage(cbm, codeConteneur);

  return {
    cbm_total: cbm,
    poids_total_kg: poids,
    nb_cartons: cartons,
    taux_remplissage_pct: pct,
    couleur: couleurRemplissage(pct),
    nb_conteneurs: nbConteneurs(cbm, codeConteneur),
  };
}
