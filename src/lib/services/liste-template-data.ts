/**
 * Données de configuration par template de liste.
 * Centralisées ici pour alléger Listes.svelte.
 */
import type { ListeTemplate } from '$lib/stores/produits.store';

// ---------------------------------------------------------------------------
// Template Boissons
// ---------------------------------------------------------------------------

export const PACK_FORMAT_GROUPS: { label: string; formats: string[] }[] = [
  { label: 'Canettes',          formats: ['Canette 250ml', 'Canette 330ml', 'Canette 500ml'] },
  { label: 'Trays canettes',    formats: ['Tray 24 × 250ml', 'Tray 24 × 330ml', 'Tray 24 × 500ml'] },
  { label: 'Bouteilles PET',    formats: ['Bouteille PET 330ml', 'Bouteille PET 500ml', 'Bouteille PET 1L', 'Bouteille PET 1.5L', 'Bouteille PET 2L'] },
  { label: 'Bouteilles verre',  formats: ['Bouteille verre 330ml', 'Bouteille verre 500ml', 'Bouteille verre 750ml'] },
  { label: 'Briques & poches',  formats: ['Brique 200ml', 'Brique 250ml', 'Brique 1L'] },
  { label: 'Grands contenants', formats: ['Bag-in-box 3L', 'Bag-in-box 5L', 'Bidon 5L', 'Gallon 3.78L', 'Gallon 5L', 'Jerrycan 10L', 'Jerrycan 20L'] },
];

export const PACK_FORMATS: string[] = PACK_FORMAT_GROUPS.flatMap((g) => g.formats);

/** Dimensions connues par format (cm + CBM m³ + qte/ctn) */
export const PACK_DIMS: Record<string, {
  l: number; l2: number; h: number;
  cbm: number; qte: number;
  shape: 'box' | 'cylinder' | null;
}> = {
  // Trays canettes — CBM empirique (chargements réels 20GP=25,4m³)
  // 250ml : dims réelles 326×216×136mm · 2970/20GP → CBM = 25,4÷2970
  'Tray 24 × 250ml': { l: 32.6, l2: 21.6, h: 13.6, cbm: Math.round((25.4 / 2970) * 1e6) / 1e6, qte: 24, shape: 'box' },
  // 330ml : dims réelles 353×235×148mm · 2375/20GP → CBM = 25,4÷2375
  'Tray 24 × 330ml': { l: 35.3, l2: 23.5, h: 14.8, cbm: Math.round((25.4 / 2375) * 1e6) / 1e6, qte: 24, shape: 'box' },
  // Jerrycan 20L — 1342 unités = 1 × 40GP (33,7 m³) → CBM = 33,7÷1342
  'Jerrycan 20L':     { l: 38.0, l2: 19.5, h: 34.0, cbm: Math.round((33.7 / 1342) * 1e6) / 1e6, qte: 1,  shape: 'box' },
};

// ---------------------------------------------------------------------------
// Template Vêtements / Chaussures
// ---------------------------------------------------------------------------

export const TAILLES_VETEMENTS: string[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'Unique'];
export const POINTURES: string[] = Array.from({ length: 13 }, (_, i) => String(35 + i)); // 35–47

// ---------------------------------------------------------------------------
// Icônes par template
// ---------------------------------------------------------------------------

export const TEMPLATE_ICONS: Partial<Record<ListeTemplate, string>> = {
  standard:            '📦',
  boissons:            '🥤',
  vetements:           '👕',
  chaussures:          '👟',
  bijoux_montres:      '⌚',
  sacs_bagagerie:      '👜',
  electronique:        '📱',
  informatique:        '💻',
  audio:               '🎧',
  photo_video:         '📷',
  gaming:              '🎮',
  maison_deco:         '🏠',
  ameublement:         '🛋️',
  eclairage:           '💡',
  cuisine:             '🍳',
  literie:             '🛏️',
  beaute_cosmetiques:  '💄',
  sante_parapharmacie: '💊',
  sport_fitness:       '🏋️',
  camping_outdoor:     '⛺',
  jouets:              '🧸',
  bebe:                '👶',
  animaux:             '🐾',
  auto_moto:           '🚗',
  jardinage:           '🌿',
  bricolage_outils:    '🔧',
  papeterie_bureau:    '✏️',
  livres:              '📚',
};

export function templateIcon(t: ListeTemplate): string {
  const icon = TEMPLATE_ICONS[t];
  return icon ? icon + ' ' : '';
}

// ---------------------------------------------------------------------------
// Gammes rapides par template
// ---------------------------------------------------------------------------

export type GammeField = 'taille' | 'pack' | 'description';

export interface GammeAction {
  label: string;
  title: string;
  variants: string[];
  field: GammeField;
}

export const GAMME_ACTIONS: Record<ListeTemplate, GammeAction> = {
  // Général
  standard:            { field: 'description', label: 'Gamme conditionnements',  title: 'Ajouter Unité, Pack ×2, ×5, ×10, ×20',              variants: ['Unité', 'Pack × 2', 'Pack × 5', 'Pack × 10', 'Pack × 20'] },
  tapis:               { field: 'description', label: 'Gamme tailles tapis',     title: 'Ajouter les tailles standard (60×90 → 200×300)',     variants: ['60×90 cm', '80×150 cm', '120×170 cm', '160×230 cm', '200×300 cm'] },
  logi:                { field: 'description', label: 'Gamme contenants',        title: 'Ajouter carton, palette, vrac, roll',                variants: ['Carton', 'Palette', 'Vrac', 'Roll'] },
  medical:             { field: 'description', label: 'Gamme conditionnements',  title: 'Ajouter boîte 10, 30, 60, 90, 180 unités',           variants: ['Boîte 10 unités', 'Boîte 30 unités', 'Boîte 60 unités', 'Boîte 90 unités', 'Boîte 180 unités'] },
  // Boissons
  boissons:            { field: 'pack',        label: 'Gamme trays canettes',    title: 'Ajouter Tray 24× en 250 / 330 / 500ml',             variants: ['Tray 24 × 250ml', 'Tray 24 × 330ml', 'Tray 24 × 500ml'] },
  // Mode
  vetements:           { field: 'taille',      label: 'Gamme XS–XXXL',           title: 'Ajouter toutes les tailles (XS–XXXL)',               variants: TAILLES_VETEMENTS },
  chaussures:          { field: 'taille',      label: 'Gamme pointures 35–47',   title: 'Ajouter toutes les pointures (35–47)',               variants: POINTURES },
  bijoux_montres:      { field: 'description', label: 'Gamme catégories',        title: 'Ajouter Bague, Bracelet, Collier, Boucles, Montre',  variants: ['Bague', 'Bracelet', 'Collier', 'Boucles d\'oreilles', 'Montre'] },
  sacs_bagagerie:      { field: 'description', label: 'Gamme types',             title: 'Ajouter Sac à dos, Sac à main, Valise, Banane',     variants: ['Sac à dos', 'Sac à main', 'Valise', 'Banane'] },
  // High-Tech
  electronique:        { field: 'description', label: 'Gamme prises',            title: 'Ajouter une ligne par type de prise (EU/US/UK/AU)',  variants: ['Prise EU', 'Prise US', 'Prise UK', 'Prise AU'] },
  informatique:        { field: 'description', label: 'Gamme RAM',               title: 'Ajouter 8, 16, 32, 64, 128 GB',                     variants: ['8 GB RAM', '16 GB RAM', '32 GB RAM', '64 GB RAM', '128 GB RAM'] },
  audio:               { field: 'description', label: 'Gamme types audio',       title: 'Ajouter Casque, Écouteurs, Enceinte, Micro',         variants: ['Casque', 'Écouteurs', 'Enceinte', 'Micro'] },
  photo_video:         { field: 'description', label: 'Gamme catégories',        title: 'Ajouter Boîtier, Objectif, Trépied, Accessoire',     variants: ['Boîtier', 'Objectif', 'Trépied', 'Accessoire'] },
  gaming:              { field: 'description', label: 'Gamme plateformes',       title: 'Ajouter PC, PS5, Xbox, Switch, Mobile',              variants: ['PC', 'PS5', 'Xbox', 'Switch', 'Mobile'] },
  // Maison
  maison_deco:         { field: 'description', label: 'Gamme coloris',           title: 'Ajouter Blanc, Noir, Beige, Gris, Naturel',          variants: ['Blanc', 'Noir', 'Beige', 'Gris', 'Naturel'] },
  ameublement:         { field: 'description', label: 'Gamme coloris tissu',     title: 'Ajouter Gris, Beige, Bleu, Vert, Anthracite',        variants: ['Gris', 'Beige', 'Bleu', 'Vert', 'Anthracite'] },
  eclairage:           { field: 'description', label: 'Gamme types',             title: 'Ajouter Ampoule, Lampe, Ruban LED, Projecteur',      variants: ['Ampoule', 'Lampe', 'Ruban LED', 'Projecteur'] },
  cuisine:             { field: 'description', label: 'Gamme diamètres',         title: 'Ajouter les tailles 16 → 32 cm',                    variants: ['16 cm', '20 cm', '24 cm', '28 cm', '32 cm'] },
  literie:             { field: 'description', label: 'Gamme tailles lit',       title: 'Ajouter les tailles standard (90 → 180 cm)',         variants: ['90×190 cm', '120×190 cm', '140×190 cm', '160×200 cm', '180×200 cm'] },
  // Beauté & Santé
  beaute_cosmetiques:  { field: 'description', label: 'Gamme types produit',     title: 'Ajouter Fond de teint, Rouge à lèvres, Mascara…',    variants: ['Fond de teint', 'Rouge à lèvres', 'Mascara', 'Blush', 'Correcteur'] },
  sante_parapharmacie: { field: 'description', label: 'Gamme dosages',           title: 'Ajouter 250mg, 500mg, 1000mg, 1500mg',               variants: ['250 mg', '500 mg', '1000 mg', '1500 mg'] },
  // Sport
  sport_fitness:       { field: 'description', label: 'Gamme niveaux',           title: 'Ajouter Débutant, Intermédiaire, Avancé',            variants: ['Débutant', 'Intermédiaire', 'Avancé'] },
  camping_outdoor:     { field: 'description', label: 'Gamme saisons',           title: 'Ajouter 1 → 4 saisons',                             variants: ['1 saison', '2 saisons', '3 saisons', '4 saisons'] },
  // Enfants & Animaux
  jouets:              { field: 'description', label: 'Gamme âges',              title: 'Ajouter les tranches d\'âge (0-3, 3-6, 6-10, 10+)', variants: ['0-3 ans', '3-6 ans', '6-10 ans', '10+ ans'] },
  bebe:                { field: 'description', label: 'Gamme âges bébé',         title: 'Ajouter 0-3 mois → 3 ans',                          variants: ['0-3 mois', '3-6 mois', '6-12 mois', '12-18 mois', '18-24 mois', '2-3 ans'] },
  animaux:             { field: 'description', label: 'Gamme espèces',           title: 'Ajouter Chien, Chat, NAC, Oiseau, Poisson',          variants: ['Chien', 'Chat', 'NAC', 'Oiseau', 'Poisson'] },
  // Divers
  auto_moto:           { field: 'description', label: 'Gamme catégories',        title: 'Ajouter Filtres, Freinage, Éclairage, Carrosserie',  variants: ['Filtres', 'Freinage', 'Éclairage', 'Carrosserie', 'Accessoires'] },
  jardinage:           { field: 'description', label: 'Gamme catégories',        title: 'Ajouter Outils, Semences, Pots, Arrosage, Protection', variants: ['Outils', 'Semences', 'Pots & jardinières', 'Arrosage', 'Protection'] },
  bricolage_outils:    { field: 'description', label: 'Gamme puissances',        title: 'Ajouter 12V, 18V, 36V, 54V, Filaire',               variants: ['12V', '18V', '36V', '54V', 'Filaire'] },
  papeterie_bureau:    { field: 'description', label: 'Gamme formats',           title: 'Ajouter A6, A5, A4, A3',                            variants: ['A6', 'A5', 'A4', 'A3'] },
  livres:              { field: 'description', label: 'Gamme formats',           title: 'Ajouter Poche, Broché, Relié, eBook',                variants: ['Poche', 'Broché', 'Relié', 'eBook'] },
};
