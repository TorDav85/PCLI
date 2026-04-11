/**
 * douanes.ts — Taux de droits de douane EU indicatifs par chapitre HS
 *
 * Source : Tarif douanier commun EU (TDC / TARIC) — taux MFN moyens indicatifs.
 * ⚠️  Ces taux sont INDICATIFS. Consultez TARIC (https://ec.europa.eu/taxation_customs/dds2/taric/)
 *     ou un agent en douane pour les taux officiels applicables à votre produit.
 *
 * Note : Des droits anti-dumping additionnels peuvent s'appliquer aux produits chinois.
 */

// ── Table des 97 chapitres HS ─────────────────────────────────────────────

interface ChapitreHS {
  description: string;
  taux_mfn: number; // taux MFN moyen en %
}

const HS_CHAPITRES: Record<number, ChapitreHS> = {
  // ── Section I : Animaux vivants et produits du règne animal ──────────────
  1:  { description: 'Animaux vivants', taux_mfn: 0 },
  2:  { description: 'Viandes et abats comestibles', taux_mfn: 12.8 },
  3:  { description: 'Poissons, crustacés, mollusques', taux_mfn: 8.0 },
  4:  { description: 'Produits laitiers, œufs, miel', taux_mfn: 11.5 },
  5:  { description: 'Autres produits d\'origine animale', taux_mfn: 2.5 },

  // ── Section II : Produits du règne végétal ───────────────────────────────
  6:  { description: 'Plantes vivantes, floriculture', taux_mfn: 5.1 },
  7:  { description: 'Légumes, plantes, racines', taux_mfn: 8.8 },
  8:  { description: 'Fruits comestibles', taux_mfn: 5.6 },
  9:  { description: 'Café, thé, maté, épices', taux_mfn: 0.0 },
  10: { description: 'Céréales', taux_mfn: 6.0 },
  11: { description: 'Produits de la minoterie, amidons', taux_mfn: 6.0 },
  12: { description: 'Graines, semences oléagineuses', taux_mfn: 0.0 },
  13: { description: 'Gommes, résines végétales', taux_mfn: 0.0 },
  14: { description: 'Matières à tresser végétales', taux_mfn: 0.0 },

  // ── Section III : Graisses et huiles ─────────────────────────────────────
  15: { description: 'Graisses et huiles animales/végétales', taux_mfn: 4.8 },

  // ── Section IV : Produits alimentaires ───────────────────────────────────
  16: { description: 'Préparations de viandes, poissons', taux_mfn: 18.0 },
  17: { description: 'Sucres et sucreries', taux_mfn: 31.4 },
  18: { description: 'Cacao et préparations', taux_mfn: 5.1 },
  19: { description: 'Préparations à base de céréales', taux_mfn: 6.7 },
  20: { description: 'Conserves légumes, fruits, jus', taux_mfn: 14.4 },
  21: { description: 'Préparations alimentaires diverses', taux_mfn: 5.7 },
  22: { description: 'Boissons, liquides alcooliques, vinaigres', taux_mfn: 4.2 },
  23: { description: 'Résidus, déchets industries alimentaires', taux_mfn: 0.0 },
  24: { description: 'Tabacs et succédanés', taux_mfn: 18.4 },

  // ── Section V : Produits minéraux ────────────────────────────────────────
  25: { description: 'Sel, soufre, pierres, plâtres, ciments', taux_mfn: 0.0 },
  26: { description: 'Minerais, scories et cendres', taux_mfn: 0.0 },
  27: { description: 'Combustibles minéraux, huiles minérales', taux_mfn: 1.5 },

  // ── Section VI : Produits chimiques ─────────────────────────────────────
  28: { description: 'Produits chimiques inorganiques', taux_mfn: 2.5 },
  29: { description: 'Produits chimiques organiques', taux_mfn: 2.5 },
  30: { description: 'Produits pharmaceutiques', taux_mfn: 0.0 },
  31: { description: 'Engrais', taux_mfn: 3.2 },
  32: { description: 'Extraits tannants, colorants, peintures', taux_mfn: 3.0 },
  33: { description: 'Huiles essentielles, parfums, cosmétiques', taux_mfn: 3.1 },
  34: { description: 'Savons, agents de surface, détergents', taux_mfn: 2.7 },
  35: { description: 'Substances albuminoïdes, colles, enzymes', taux_mfn: 2.8 },
  36: { description: 'Poudres, explosifs, allumettes', taux_mfn: 1.7 },
  37: { description: 'Produits photographiques', taux_mfn: 2.0 },
  38: { description: 'Produits chimiques divers', taux_mfn: 3.0 },

  // ── Section VII : Matières plastiques et caoutchouc ─────────────────────
  39: { description: 'Matières plastiques et ouvrages', taux_mfn: 4.3 },
  40: { description: 'Caoutchouc et ouvrages en caoutchouc', taux_mfn: 2.8 },

  // ── Section VIII : Peaux, cuirs, pelleteries ─────────────────────────────
  41: { description: 'Peaux et cuirs', taux_mfn: 2.4 },
  42: { description: 'Ouvrages en cuir, maroquinerie, sacs', taux_mfn: 3.7 },
  43: { description: 'Pelleteries et fourrures', taux_mfn: 2.3 },

  // ── Section IX : Bois, papier, liège ─────────────────────────────────────
  44: { description: 'Bois, charbon de bois, ouvrages en bois', taux_mfn: 2.7 },
  45: { description: 'Liège et ouvrages en liège', taux_mfn: 0.0 },
  46: { description: 'Ouvrages de sparterie, vannerie', taux_mfn: 2.7 },
  47: { description: 'Pâtes de bois, papiers récupérés', taux_mfn: 0.0 },
  48: { description: 'Papiers, cartons, ouvrages', taux_mfn: 0.0 },
  49: { description: 'Livres, journaux, imprimés', taux_mfn: 0.0 },

  // ── Section X : Matières textiles ────────────────────────────────────────
  50: { description: 'Soie', taux_mfn: 3.6 },
  51: { description: 'Laine et poils fins', taux_mfn: 3.6 },
  52: { description: 'Coton', taux_mfn: 8.0 },
  53: { description: 'Autres fibres textiles végétales, papier', taux_mfn: 3.0 },
  54: { description: 'Filaments synthétiques ou artificiels', taux_mfn: 4.2 },
  55: { description: 'Fibres synthétiques ou artificielles discontinues', taux_mfn: 4.5 },
  56: { description: 'Ouates, feutres, non-tissés, cordages', taux_mfn: 5.0 },
  57: { description: 'Tapis et revêtements de sol textiles', taux_mfn: 4.7 },
  58: { description: 'Tissus spéciaux, broderies', taux_mfn: 8.0 },
  59: { description: 'Textiles imprégnés, stratifiés, complexés', taux_mfn: 3.8 },
  60: { description: 'Étoffes de bonneterie', taux_mfn: 7.8 },
  61: { description: 'Vêtements en bonneterie', taux_mfn: 12.0 },
  62: { description: 'Vêtements et accessoires en tissu', taux_mfn: 12.0 },
  63: { description: 'Articles textiles confectionnés, friperie', taux_mfn: 9.8 },

  // ── Section XI : Chaussures, coiffures ───────────────────────────────────
  64: { description: 'Chaussures, guêtres', taux_mfn: 8.1 },
  65: { description: 'Coiffures et parties', taux_mfn: 2.5 },
  66: { description: 'Parapluies, cannes, fouets', taux_mfn: 3.7 },
  67: { description: 'Plumes apprêtées, fleurs artificielles', taux_mfn: 3.5 },

  // ── Section XII : Pierre, plâtre, ciment, céramique, verre ──────────────
  68: { description: 'Ouvrages en pierres, plâtre, ciment', taux_mfn: 2.0 },
  69: { description: 'Produits céramiques', taux_mfn: 3.5 },
  70: { description: 'Verre et ouvrages en verre', taux_mfn: 3.2 },

  // ── Section XIII : Perles, pierres précieuses, bijoux ────────────────────
  71: { description: 'Perles, pierres précieuses, métaux précieux, bijoux', taux_mfn: 3.5 },

  // ── Section XIV : Métaux communs ─────────────────────────────────────────
  72: { description: 'Fonte, fer et acier', taux_mfn: 2.7 },
  73: { description: 'Ouvrages en fonte, fer ou acier', taux_mfn: 2.6 },
  74: { description: 'Cuivre et ouvrages en cuivre', taux_mfn: 2.7 },
  75: { description: 'Nickel et ouvrages en nickel', taux_mfn: 0.0 },
  76: { description: 'Aluminium et ouvrages en aluminium', taux_mfn: 3.5 },
  78: { description: 'Plomb et ouvrages en plomb', taux_mfn: 0.0 },
  79: { description: 'Zinc et ouvrages en zinc', taux_mfn: 2.5 },
  80: { description: 'Étain et ouvrages en étain', taux_mfn: 0.0 },
  81: { description: 'Autres métaux communs', taux_mfn: 0.0 },
  82: { description: 'Outils, coutellerie, couverts en métaux', taux_mfn: 2.6 },
  83: { description: 'Ouvrages divers en métaux communs', taux_mfn: 2.9 },

  // ── Section XV : Machines et appareils ───────────────────────────────────
  84: { description: 'Machines, réacteurs nucléaires, chaudières', taux_mfn: 1.7 },
  85: { description: 'Machines et appareils électriques, électronique', taux_mfn: 1.8 },

  // ── Section XVI : Matériel de transport ──────────────────────────────────
  86: { description: 'Véhicules ferroviaires', taux_mfn: 1.7 },
  87: { description: 'Voitures, tracteurs, cycles, motocycles', taux_mfn: 3.4 },
  88: { description: 'Navigation aérienne, spatiale', taux_mfn: 0.0 },
  89: { description: 'Navigation maritime et fluviale', taux_mfn: 0.5 },

  // ── Section XVII : Instruments et appareils ───────────────────────────────
  90: { description: 'Instruments d\'optique, de précision, médicaux', taux_mfn: 2.0 },
  91: { description: 'Horlogerie', taux_mfn: 3.5 },
  92: { description: 'Instruments de musique', taux_mfn: 2.7 },

  // ── Section XVIII : Armes et munitions ────────────────────────────────────
  93: { description: 'Armes et munitions', taux_mfn: 2.9 },

  // ── Section XIX : Marchandises diverses ───────────────────────────────────
  94: { description: 'Meubles, literie, appareils d\'éclairage', taux_mfn: 2.7 },
  95: { description: 'Jouets, jeux, articles de sport', taux_mfn: 4.7 },
  96: { description: 'Ouvrages et articles divers', taux_mfn: 2.3 },

  // ── Section XX : Œuvres d'art ─────────────────────────────────────────────
  97: { description: 'Objets d\'art, de collection, antiquités', taux_mfn: 0.0 },
};

// ── Fonctions publiques ────────────────────────────────────────────────────

/** Retourne le chapitre HS (2 premiers chiffres) pour un code HS donné. */
export function getChapitreHS(hs_code: string | null | undefined): number | null {
  if (!hs_code || hs_code.trim().length < 2) return null;
  const num = parseInt(hs_code.trim().slice(0, 2), 10);
  return isNaN(num) ? null : num;
}

/** Retourne les infos du chapitre HS pour un code donné, ou null si inconnu. */
export function getChapitreInfo(hs_code: string | null | undefined): (ChapitreHS & { chapitre: number }) | null {
  const ch = getChapitreHS(hs_code);
  if (ch === null) return null;
  const info = HS_CHAPITRES[ch];
  return info ? { ...info, chapitre: ch } : null;
}

/**
 * Retourne le taux de droit MFN EU (%) pour un code HS donné.
 * Retourne 0 si le code est absent ou non reconnu (pas de droits par défaut).
 */
export function getTauxDouane(hs_code: string | null | undefined): number {
  const info = getChapitreInfo(hs_code);
  return info?.taux_mfn ?? 0;
}

/**
 * Calcule les droits de douane EU sur la valeur CIF.
 * Base de calcul = valeur_cif_eur × taux_mfn / 100
 */
export function calculerDroits(valeur_cif_eur: number, hs_code: string | null | undefined): number {
  const taux = getTauxDouane(hs_code);
  if (taux === 0 || valeur_cif_eur <= 0) return 0;
  return Math.round(valeur_cif_eur * taux) / 100;
}

/** Liste tous les chapitres pour l'autocomplete UI. */
export function listeChapitres(): { chapitre: number; description: string; taux_mfn: number }[] {
  return Object.entries(HS_CHAPITRES).map(([k, v]) => ({
    chapitre: parseInt(k, 10),
    ...v,
  }));
}
