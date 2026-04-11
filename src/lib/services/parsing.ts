/**
 * Service parsing — import Excel/CSV tolérant
 * Détection colonnes par mots-clés, mode tolérant, rapport d'import
 */

export interface ColonneMapping {
  ref?: number;
  description?: number;
  qty?: number;
  prix?: number;
  devise?: number;
  cbm?: number;
  poids?: number;
  dim_l?: number;
  dim_l2?: number;
  dim_h?: number;
  moq?: number;
}

export interface LigneIgnoree {
  index: number;
  raison: string;
  contenu: string;
}

export interface RapportImport {
  nb_lignes_total: number;
  nb_lignes_importees: number;
  nb_lignes_ignorees: number;
  lignes_ignorees: LigneIgnoree[];
  mapping_utilise: ColonneMapping;
  confiance_pct: number;
}

// Mots-clés pour détection colonnes (insensible casse + accents)
const KEYWORDS: Record<keyof ColonneMapping, string[]> = {
  ref: ["ref", "référence", "reference", "code", "art", "article", "sku", "nb.", "no."],
  description: ["description", "desc", "désignation", "designation", "produit", "libellé", "libelle", "item"],
  qty: ["qty", "qté", "qte", "quantity", "quantité", "quantite", "pcs/ctn", "pcs"],
  prix: ["price", "prix", "pa", "unit price", "prix unit", "cout", "coût"],
  devise: ["devise", "currency", "cur", "monnaie"],
  cbm: ["cbm", "m3", "volume"],
  poids: ["kg", "poids", "weight", "gross", "net"],
  dim_l: ["l (cm)", "longueur", "length"],
  dim_l2: ["l (cm)", "largeur", "width"],
  dim_h: ["h (cm)", "hauteur", "height"],
  moq: ["moq", "min", "minimum", "min order", "min qty", "minimum order", "moq/ctn", "moq/set", "min. order"],
};

// Anti-keywords: column names containing these tokens are penalized for the given field
const ANTI_KEYWORDS: Partial<Record<keyof ColonneMapping, string[]>> = {
  qty: ["total", "amount", "tt qty"],   // "TT QTY" = cumulative total, not pcs/carton
  prix: ["total", "pack"],              // "TOTAL AMOUNT" and "X CAN PACK" are not unit prices
};

function normaliser(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function scoreColonne(header: string, keywords: string[]): number {
  const norm = normaliser(header);
  const words = norm.split(/[\s/\-_,()|]+/).filter(Boolean);
  for (const kw of keywords) {
    const normKw = normaliser(kw);
    if (norm === normKw) return 100;
    // Exact word match (handles short keywords like "pa", "kg", "moq")
    if (words.some((w) => w === normKw)) return 90;
    // Substring match only for keywords > 3 chars to avoid false positives
    if (normKw.length > 3 && norm.includes(normKw)) return 60;
  }
  return 0;
}

/**
 * Détecte le mapping colonnes depuis une ligne d'en-tête
 */
export function detecterMapping(headers: string[]): {
  mapping: ColonneMapping;
  confiance_pct: number;
} {
  const mapping: ColonneMapping = {};
  let totalScore = 0;
  let nb = 0;

  const antiKw = ANTI_KEYWORDS;

  for (const [col, keywords] of Object.entries(KEYWORDS) as [keyof ColonneMapping, string[]][]) {
    const antiList = antiKw[col as keyof ColonneMapping] ?? [];
    let bestScore = 0;
    let bestIdx = -1;
    headers.forEach((h, i) => {
      let score = scoreColonne(h, keywords);
      if (score >= 60 && antiList.length > 0) {
        const normH = normaliser(h);
        if (antiList.some((ak) => normH.includes(normaliser(ak)))) score = 0;
      }
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    });
    if (bestIdx >= 0 && bestScore >= 60) {
      mapping[col] = bestIdx;
      totalScore += bestScore;
      nb++;
    }
  }

  const confiance_pct = nb > 0 ? Math.round(totalScore / (nb * 100) * 100) : 0;
  return { mapping, confiance_pct };
}

const SOUS_TOTAUX = /^(total|sous.?total|subtotal|somme|sum)/i;

/**
 * Parse des lignes brutes (tableau de tableaux) depuis un en-tête détecté
 */
export function parserLignes(
  rows: (string | number | null)[][],
  mapping: ColonneMapping
): {
  produits: Record<string, string | number | null>[];
  ignorees: LigneIgnoree[];
} {
  const produits: Record<string, string | number | null>[] = [];
  const ignorees: LigneIgnoree[] = [];

  rows.forEach((row, i) => {
    const desc = mapping.description !== undefined ? String(row[mapping.description] ?? "") : "";
    const contenu = row.filter(Boolean).join(" | ");

    // Ignorer lignes vides
    if (row.every((c) => c === null || c === "")) {
      ignorees.push({ index: i + 1, raison: "Ligne vide", contenu });
      return;
    }

    // Ignorer sous-totaux
    if (SOUS_TOTAUX.test(desc)) {
      ignorees.push({ index: i + 1, raison: "Sous-total détecté", contenu });
      return;
    }

    // Ignorer si description vide (requis)
    if (!desc.trim()) {
      ignorees.push({ index: i + 1, raison: "Description manquante", contenu });
      return;
    }

    const produit: Record<string, string | number | null> = {};
    for (const [col, idx] of Object.entries(mapping) as [keyof ColonneMapping, number][]) {
      produit[col] = idx < row.length ? row[idx] : null;
    }
    produits.push(produit);
  });

  return { produits, ignorees };
}

/**
 * Parse complet avec rapport
 */
export function importerFichier(
  headers: string[],
  rows: (string | number | null)[][]
): {
  produits: Record<string, string | number | null>[];
  rapport: RapportImport;
} {
  const { mapping, confiance_pct } = detecterMapping(headers);
  const { produits, ignorees } = parserLignes(rows, mapping);

  const rapport: RapportImport = {
    nb_lignes_total: rows.length,
    nb_lignes_importees: produits.length,
    nb_lignes_ignorees: ignorees.length,
    lignes_ignorees: ignorees,
    mapping_utilise: mapping,
    confiance_pct,
  };

  return { produits, rapport };
}
