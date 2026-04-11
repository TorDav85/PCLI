/**
 * Types étendus pour la logistique maritime.
 * Utilisés par computeCoG(), computeBalanceScore(), generateLoadReport() dans packing.ts.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Centre de gravité
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Centre de gravité pondéré du chargement (mètres, repère intérieur du conteneur).
 *
 *  X : 0 = paroi du fond (face opposée aux portes) → max = porte de sortie
 *  Y : 0 = sol                                     → max = plafond
 *  Z : 0 = paroi gauche                            → max = paroi droite
 */
export interface CoG {
  x: number;
  y: number;
  z: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Équilibre par quadrants
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Répartition du poids par quadrant horizontal (vue du dessus).
 *
 *  Le conteneur est divisé en 4 zones égales (X et Z coupés à mi-longueur / mi-largeur) :
 *
 *   ┌───────────┬───────────┐  ← porte (x = max)
 *   │  AV-G     │  AV-D     │
 *   │ frontLeft │ frontRight│   (AV = avant, côté portes)
 *   ├───────────┼───────────┤
 *   │  AR-G     │  AR-D     │
 *   │ rearLeft  │ rearRight │   (AR = arrière, fond du conteneur)
 *   └───────────┴───────────┘  ← fond (x = 0)
 *          G (z<W/2)    D (z>W/2)
 */
export interface BalanceReport {
  /** Score global 0–100 : 100 = parfaitement équilibré (25% par quadrant) */
  score: number;
  /** Fraction du poids total [0–1] dans chaque quadrant */
  quadrants: {
    frontLeft:  number;   // x ≥ L/2 && z < W/2
    frontRight: number;   // x ≥ L/2 && z ≥ W/2
    rearLeft:   number;   // x < L/2 && z < W/2
    rearRight:  number;   // x < L/2 && z ≥ W/2
  };
  /** true si aucun quadrant ne dépasse 30 % du poids total */
  ok: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Rapport complet de chargement
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Rapport de chargement généré par generateLoadReport().
 * Compatible JSON — peut être sérialisé et affiché dans l'UI ou exporté.
 */
export interface LoadReport {
  /** Mode d'empilement utilisé */
  mode: string;

  /** Centre de gravité du chargement (m) */
  cog: CoG;

  /**
   * Décalage du CoG par rapport au centre géométrique du conteneur.
   * Valeur en fraction de la dimension correspondante [-0.5 … +0.5].
   * Exemple : cogOffsetPct.x = +0.15 → CoG décalé de 15 % vers la porte.
   */
  cogOffsetPct: { x: number; y: number; z: number };

  /**
   * true si le CoG dépasse ±20 % du centre géométrique sur X ou Z.
   * Seuil recommandé IMO pour la stabilité en transport maritime.
   */
  cogAlert: boolean;

  /** Rapport de répartition du poids par quadrant */
  balance: BalanceReport;

  /** Taux de remplissage volumique [0–1] (CBM déclaré / volume intérieur) */
  fillRateVolume: number;

  /** Taux de remplissage en poids [0–1] (kg total / payload max) */
  fillRateWeight: number;

  /** true si le poids placé dépasse 95 % du payload max */
  overloadRisk: boolean;

  /** Nombre de cartons effectivement placés dans ce conteneur */
  placedCount: number;

  /** Nombre total de cartons soumis au placement */
  totalCount: number;
}
