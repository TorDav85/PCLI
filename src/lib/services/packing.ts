/**
 * Service de placement 3D — algorithme gravity heightmap + mode pack intelligent
 *
 * Six modes :
 *  - "optimal"  : gravité heightmap + LVF (Largest Volume First) + support 80%
 *  - "colonnes" : gravité heightmap "column-first" + support 60% + empilage vertical
 *  - "couches"  : gravité heightmap + support 50% + tri hauteur asc + orientations plates
 *  - "strates"  : gravité heightmap + tri tiers ±10 cm → strates visuelles nettes
 *  - "pack"     : blocs rectangulaires par produit, Z→X→Y, tri poids/volume
 *  - "manual"   : gravité heightmap, ordre d'entrée respecté (fragile toujours en dernier)
 */

import type { Produit } from "../stores/produits.store";
import type { CoG, BalanceReport, LoadReport } from "./packingTypes";

export type BoxShape = "box" | "cylinder" | "sphere";

export interface BoxToPlace {
  id: string;
  label: string;
  /** Largeur en m (axe Z dans le conteneur) */
  width: number;
  /** Hauteur en m (axe Y) */
  height: number;
  /** Profondeur en m (axe X, sens de la longueur du conteneur) */
  depth: number;
  color: string;
  /** Forme 3D — null = utiliser la forme globale par défaut */
  shape: BoxShape | null;
  /** CBM déclaré du carton (pour les stats) */
  cbmCarton?: number;
  /** Poids brut en kg (pour les stats) */
  poidsKg?: number;
  /** Carton fragile → placé en dernier (sur le dessus) */
  fragile?: boolean;
  /** Peut être empilé — false interdit tout carton au-dessus (défaut : true) */
  stackable?: boolean;
  /** Poids max supportable au-dessus de cet article en kg. null = illimité */
  maxStackWeightKg?: number;
  /** Peut être couché horizontalement (axe libre) — true pour les cylindres/manches */
  updown?: boolean;
}

export interface PlacedBox extends BoxToPlace {
  /** Centre X dans le conteneur (0 = extrémité arrière) */
  x: number;
  /** Centre Y (0 = sol) */
  y: number;
  /** Centre Z (0 = paroi gauche) */
  z: number;
  placed: boolean;
}

export interface ContainerDims {
  /** Longueur intérieure en m (axe X) */
  length: number;
  /** Largeur intérieure en m (axe Z) */
  width: number;
  /** Hauteur intérieure en m (axe Y) */
  height: number;
}

/** Résolution de la grille heightmap (5 cm — bon équilibre précision/performance) */
const GRID = 0.05;

/** Tolérance de support pour bridging et isDirectSupporter (1 cm) */
const SUPPORT_TOL = 0.01;

export type PackingMode = "optimal" | "pack" | "manual" | "colonnes" | "couches" | "strates";
/** @deprecated Utiliser PackingMode */
export type PackMode = PackingMode;

export interface PackOptions {
  /** Mode de placement : "optimal" (défaut), "pack", "manual", "colonnes", "couches", "strates" */
  mode?: PackingMode;
  /** Trier du plus grand au plus petit (LVF) — ignoré si mode !== "optimal". Défaut : true */
  largestFirst?: boolean;
  /** Ratio minimum de base supportée [0–1] pour le mode gravity. Défaut : 0.80 */
  supportThreshold?: number;
  /** Gap visuel entre blocs produits en X (mode pack). Défaut : 0.02 m */
  packGapX?: number;
}

/**
 * Génère les 6 orientations uniques d'un carton (3 faces × 2 rotations).
 */
function sixOrientations(d: number, w: number, h: number) {
  const raw = [
    { depth: d, width: w, height: h },
    { depth: w, width: d, height: h },
    { depth: h, width: w, height: d },
    { depth: w, width: h, height: d },
    { depth: d, width: h, height: w },
    { depth: h, width: d, height: w },
  ];
  const seen = new Set<string>();
  return raw.filter((o) => {
    const k = `${o.depth.toFixed(4)}|${o.width.toFixed(4)}|${o.height.toFixed(4)}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// MODE PACK — orientation + placement par blocs produits
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Choisit la meilleure orientation pour un bloc de `count` cartons identiques.
 *
 * Critères (ordre décroissant de priorité) :
 *  1. Minimise usedHeight  (moins de couches Y = cartons plus proches du sol)
 *  2. Minimise usedLength  (moins de mètres en X = conteneur moins encombré)
 *  3. Maximise usedWidth   (plus large en Z  = empreinte sol maximale)
 *  4. Maximise volumeDensity (densité volumique du bloc)
 */
function chooseBestPackOrientation(
  ref: BoxToPlace,
  count: number,
  c: ContainerDims
): { od: number; ow: number; oh: number; nZ: number; nX: number; nY: number } | null {
  type Candidate = {
    od: number; ow: number; oh: number;
    nZ: number; nX: number; nY: number;
    usedHeight: number; usedLength: number; usedWidth: number; volumeDensity: number;
  };
  let best: Candidate | null = null;

  for (const { depth: od, width: ow, height: oh } of sixOrientations(ref.depth, ref.width, ref.height)) {
    const nZ    = Math.floor((c.width  + 1e-9) / ow);
    const nYmax = Math.floor((c.height + 1e-9) / oh);
    if (nZ <= 0 || nYmax <= 0) continue;

    const nX          = Math.ceil(count / (nZ * nYmax));
    const nY          = Math.ceil(count / (nZ * nX));
    const usedHeight  = nY * oh;
    const usedLength  = nX * od;
    const usedWidth   = nZ * ow;

    if (usedHeight > c.height + 1e-9) continue;

    const boxVol        = count * ref.depth * ref.width * ref.height;
    const blockVol      = usedWidth * usedLength * usedHeight;
    const volumeDensity = blockVol > 0 ? boxVol / blockVol : 0;

    const candidate: Candidate = { od, ow, oh, nZ, nX, nY, usedHeight, usedLength, usedWidth, volumeDensity };
    const better =
      !best ||
      candidate.usedHeight < best.usedHeight - 1e-9 ||
      (Math.abs(candidate.usedHeight - best.usedHeight) <= 1e-9 &&
        candidate.usedLength < best.usedLength - 1e-9) ||
      (Math.abs(candidate.usedHeight - best.usedHeight) <= 1e-9 &&
        Math.abs(candidate.usedLength - best.usedLength) <= 1e-9 &&
        candidate.usedWidth > best.usedWidth + 1e-9) ||
      (Math.abs(candidate.usedHeight - best.usedHeight) <= 1e-9 &&
        Math.abs(candidate.usedLength - best.usedLength) <= 1e-9 &&
        Math.abs(candidate.usedWidth - best.usedWidth) <= 1e-9 &&
        candidate.volumeDensity > best.volumeDensity + 1e-9);

    if (better) best = candidate;
  }
  return best;
}

/**
 * Mode pack — chargement intelligent, 3 passes :
 *
 * 1. Orientation : chooseBestPackOrientation — minimise hauteur, puis longueur,
 *    puis maximise largeur / densité volumique.
 *
 * 2. Tri des groupes :
 *    a) fragile en dernier
 *    b) poids total décroissant → les plus lourds au fond du conteneur en premier
 *    c) volume unitaire décroissant → les plus grands d'abord (si pas de poids)
 *
 * 3. Placement Z→X→Y : Z (gauche→droite), X (profondeur), Y (hauteur en dernier).
 *    Split automatique si le bloc dépasse la longueur disponible.
 */
function packBoxesByProduct(boxes: BoxToPlace[], c: ContainerDims, packGapX: number): PlacedBox[] {
  if (boxes.length === 0) return [];

  // — Grouper par produit de base (supprimer le suffixe -k final) —
  const groupMap   = new Map<string, BoxToPlace[]>();
  const groupOrder: string[] = [];
  for (const box of boxes) {
    const baseId = box.id.replace(/-\d+$/, "");
    if (!groupMap.has(baseId)) { groupMap.set(baseId, []); groupOrder.push(baseId); }
    groupMap.get(baseId)!.push(box);
  }

  // — Passe 1 : calculer la meilleure orientation pour chaque groupe —
  type GroupOri = ReturnType<typeof chooseBestPackOrientation> & object;
  const bestOri = new Map<string, GroupOri | null>();
  for (const baseId of groupOrder) {
    const group = groupMap.get(baseId)!;
    bestOri.set(baseId, chooseBestPackOrientation(group[0], group.length, c));
  }

  // — Passe 2 : tri des groupes (lourd/volumineux d'abord, fragile en dernier) —
  const sortedGroupOrder = [...groupOrder].sort((a, b) => {
    const aFrag = groupMap.get(a)![0].fragile ? 1 : 0;
    const bFrag = groupMap.get(b)![0].fragile ? 1 : 0;
    if (aFrag !== bFrag) return aFrag - bFrag;

    const aGroup = groupMap.get(a)!;
    const bGroup = groupMap.get(b)!;

    // poids total décroissant
    const aPoids = (aGroup[0].poidsKg ?? 0) * aGroup.length;
    const bPoids = (bGroup[0].poidsKg ?? 0) * bGroup.length;
    if (Math.abs(aPoids - bPoids) > 1e-6) return bPoids - aPoids;

    // volume unitaire décroissant
    const aVol = aGroup[0].depth * aGroup[0].width * aGroup[0].height;
    const bVol = bGroup[0].depth * bGroup[0].width * bGroup[0].height;
    return bVol - aVol;
  });

  // — Passe 3 : placement Z→X→Y avec split si dépassement —
  let curX = 0;
  const placedMap = new Map<string, PlacedBox>();

  for (const baseId of sortedGroupOrder) {
    const group = groupMap.get(baseId)!;
    if (!group.length) continue;

    const ori = bestOri.get(baseId) ?? null;
    if (!ori) {
      for (const box of group) placedMap.set(box.id, { ...box, x: 0, y: 0, z: 0, placed: false });
      continue;
    }

    const { od, ow, oh, nZ, nX, nY } = ori;

    // Split : si le bloc complet dépasse la longueur disponible
    const availableLength = c.length - curX - packGapX;
    let nX_fit = nX;
    if (nX * od > availableLength + 1e-9) {
      nX_fit = Math.max(1, Math.floor(availableLength / od));
    }

    // stackable=false → une seule couche en Y (pas d'empilement vertical)
    const effectiveNY = group[0].stackable === false ? 1 : nY;
    const nFit     = nX_fit * nZ * effectiveNY;
    const groupFit = group.slice(0, nFit);
    const groupRest = group.slice(nFit);

    // Placer groupFit avec Z→X→Y
    for (let i = 0; i < groupFit.length; i++) {
      const z_idx = i % nZ;
      const x_idx = Math.floor(i / nZ) % nX_fit;
      const y_idx = Math.floor(i / (nZ * nX_fit));
      const x = curX + x_idx * od + od / 2;
      const z = z_idx * ow + ow / 2;
      const y = y_idx * oh + oh / 2;

      if (x + od / 2 > c.length + 1e-9) {
        placedMap.set(groupFit[i].id, { ...groupFit[i], depth: od, width: ow, height: oh, x: 0, y: 0, z: 0, placed: false });
      } else {
        placedMap.set(groupFit[i].id, { ...groupFit[i], depth: od, width: ow, height: oh, x, y, z, placed: true });
      }
    }

    for (const box of groupRest) {
      placedMap.set(box.id, { ...box, depth: od, width: ow, height: oh, x: 0, y: 0, z: 0, placed: false });
    }

    curX += nX_fit * od + packGapX;
  }

  return boxes.map((b) => placedMap.get(b.id) ?? { ...b, x: 0, y: 0, z: 0, placed: false });
}

// ─────────────────────────────────────────────────────────────────────────────
// FAGOTAGE DES CYLINDRES — groupage en parallélépipèdes pour le placement
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Métadonnées d'un fagot de cylindres identiques (interne — non exporté).
 */
interface CylinderBundle {
  /** ID de base du produit (sans suffixe -k) */
  baseId:    string;
  /** Cylindres individuels appartenant au fagot */
  items:     BoxToPlace[];
  /** Parallélépipède englobant utilisé par l'algorithme de placement */
  bundleBox: BoxToPlace;
  /** Diamètre estimé d'un cylindre individuel (m) */
  diameter:  number;
  /** Nombre de colonnes dans la grille du fagot (axe Z) */
  nCols:     number;
  /** Nombre de rangées dans la grille du fagot (axe Y) */
  nRows:     number;
}

/**
 * Regroupe les cylindres de même produit (baseId) en fagots rectangulaires.
 *
 *  - 1 seul cylindre du produit → laissé tel quel (pas de fagotage).
 *  - N ≥ 2 cylindres → un fagot nCols × nRows.
 *
 * Géométrie du fagot :
 *   depth  = longueur du cylindre (axe X)
 *   width  = nCols × D              (axe Z)
 *   height = nRows × D              (axe Y)
 *   où D = diamètre (plus petite dimension du cylindre référence).
 */
function groupCylindersIntoBundles(boxes: BoxToPlace[]): {
  processable: BoxToPlace[];
  bundles:     CylinderBundle[];
} {
  const cylinderGroups = new Map<string, BoxToPlace[]>();
  const nonCylinders: BoxToPlace[] = [];

  for (const box of boxes) {
    if (box.shape === "cylinder") {
      const baseId = box.id.replace(/-\d+$/, "");
      if (!cylinderGroups.has(baseId)) cylinderGroups.set(baseId, []);
      cylinderGroups.get(baseId)!.push(box);
    } else {
      nonCylinders.push(box);
    }
  }

  const bundles: CylinderBundle[] = [];

  for (const [baseId, items] of cylinderGroups) {
    // Cylindre solitaire → pas de fagot, garantit updown=true (axe long horizontal)
    if (items.length < 2) {
      nonCylinders.push(...items.map((it) => ({ ...it, updown: true })));
      continue;
    }

    const ref = items[0];
    const N   = items.length;

    // Diamètre = plus petite dimension, longueur = plus grande
    const dimsSorted = [ref.depth, ref.width, ref.height].sort((a, b) => a - b);
    const D = dimsSorted[0];
    const L = dimsSorted[dimsSorted.length - 1];

    const nCols = Math.ceil(Math.sqrt(N));
    const nRows = Math.ceil(N / nCols);

    const bundleBox: BoxToPlace = {
      id:        `bundle-${baseId}`,
      label:     `${ref.label} ×${N}`,
      depth:     L,             // longueur cylindre = profondeur du fagot
      width:     nCols * D,     // emprise en Z
      height:    nRows * D,     // emprise en Y
      color:     ref.color,
      shape:     "box",         // traité comme parallélépipède pour le placement
      cbmCarton: items.reduce((s, b) => s + (b.cbmCarton ?? 0), 0),
      poidsKg:   items.reduce((s, b) => s + (b.poidsKg ?? 0), 0),
      fragile:   items.some((b) => b.fragile ?? false),
      updown:    true, // fagot de cylindres : axe long (L) doit rester horizontal
    };

    bundles.push({ baseId, items, bundleBox, diameter: D, nCols, nRows });
  }

  return {
    processable: [...nonCylinders, ...bundles.map((b) => b.bundleBox)],
    bundles,
  };
}

/**
 * Distribue les cylindres individuels dans la grille du fagot placé.
 *
 * Chaque cylindre reçoit sa position réelle dans le plan Y-Z du fagot :
 *   x = centre X du fagot (même profondeur pour tous — cylindres parallèles)
 *   y = bas du fagot  + (rangée + 0.5) × D
 *   z = gauche du fagot + (colonne + 0.5) × D
 *
 * Le résultat est retourné dans l'ordre d'origine de `boxes`.
 */
function expandBundles(
  packed:        PlacedBox[],
  bundles:       CylinderBundle[],
  originalOrder: BoxToPlace[]
): PlacedBox[] {
  const packedMap  = new Map<string, PlacedBox>(packed.map((b) => [b.id, b]));
  const expandedMap = new Map<string, PlacedBox>();

  for (const bundle of bundles) {
    const result = packedMap.get(`bundle-${bundle.baseId}`);

    bundle.items.forEach((item, i) => {
      if (!result?.placed) {
        expandedMap.set(item.id, { ...item, x: 0, y: 0, z: 0, placed: false });
        return;
      }

      const col = i % bundle.nCols;
      const row = Math.floor(i / bundle.nCols);
      const D   = bundle.diameter;

      // Centre de chaque cylindre individuel dans la grille du fagot
      const cy = result.y - (bundle.nRows * D) / 2 + D / 2 + row * D;
      const cz = result.z - (bundle.nCols * D) / 2 + D / 2 + col * D;

      expandedMap.set(item.id, {
        ...item,       // conserve les dimensions originales du cylindre
        x:      result.x,
        y:      cy,
        z:      cz,
        placed: true,
      });
    });
  }

  // Reconstruit dans l'ordre d'origine
  // Note : les cylindres solitaires (qty=1, non bundlés) sont dans packedMap, pas expandedMap
  return originalOrder.map((b) => {
    if (b.shape === "cylinder") {
      return expandedMap.get(b.id) ?? packedMap.get(b.id) ?? { ...b, x: 0, y: 0, z: 0, placed: false };
    }
    return packedMap.get(b.id) ?? { ...b, x: 0, y: 0, z: 0, placed: false };
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// MODE STRATES — tri par strates de hauteur (inspiré Wadaboa Layer approach)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Groupe et trie les items par strates de hauteur similaire.
 *
 * Inspiré de la décomposition en couches de Wadaboa/3d-bpp :
 *  - Items groupés par hauteur plate (min dimension) ± TOLERANCE (2×GRID = 10 cm)
 *  - Tiers triés par hauteur croissante : items plats en base, items hauts au sommet
 *  - Dans chaque tier : tri par empreinte sol décroissante (largeur × profondeur)
 *    → les items les plus "larges" remplissent leur couche avant les petits
 *  - Items fragiles toujours à la fin (indépendamment des tiers)
 *
 * @returns items réordonnés tier1, tier2, ... fragiles
 */
function tierSortBoxes(boxes: BoxToPlace[]): BoxToPlace[] {
  if (boxes.length === 0) return [];
  const TIER_EPS = GRID * 2;  // ±10 cm de tolérance entre items du même tier

  const fragile = boxes.filter((b) => b.fragile);
  const rest    = boxes.filter((b) => !b.fragile);

  if (rest.length === 0) return [...fragile];

  // Hauteur "plate" = dimension minimale (l'item se pose sur sa plus grande face)
  const flatH = (b: BoxToPlace) => Math.min(b.depth, b.width, b.height);

  // Tri global par hauteur plate asc pour le regroupement
  const sorted = [...rest].sort((a, b) => flatH(a) - flatH(b));

  // Constituer les tiers
  const tiers: BoxToPlace[][] = [];
  let current: BoxToPlace[] = [sorted[0]];
  let refH = flatH(sorted[0]);

  for (let i = 1; i < sorted.length; i++) {
    const h = flatH(sorted[i]);
    if (Math.abs(h - refH) <= TIER_EPS) {
      current.push(sorted[i]);
    } else {
      // Tri intra-tier : empreinte sol (depth×width) décroissante
      current.sort((a, b) => (b.depth * b.width) - (a.depth * a.width));
      tiers.push(current);
      current = [sorted[i]];
      refH = h;
    }
  }
  current.sort((a, b) => (b.depth * b.width) - (a.depth * a.width));
  tiers.push(current);

  // Tiers déjà triés par hauteur asc → plats en premier (base du conteneur)
  return [...tiers.flat(), ...fragile];
}

// ─────────────────────────────────────────────────────────────────────────────
// NOYAU GRAVITY — partagé par optimal / manual / colonnes / couches / strates
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Préférence d'orientation lors du tri des 6 rotations :
 *  - "volume" : pas de tri — gravité pure, choisit par sy le plus bas (optimal/manual)
 *  - "area"   : empreinte sol max d'abord → base large, colonnes stables
 *  - "flat"   : hauteur minimale d'abord → couches horizontales (boîtes plates)
 */
type OrientPref = "volume" | "area" | "flat";

/**
 * Stratégie de remplissage pour `findBest` :
 *  - "bottom" : sy minimal (gravité normale — remplit depuis le sol) — défaut
 *  - "column" : sy maximal (empile d'abord sur les colonnes existantes avant de commencer
 *               un nouvel emplacement au sol) → colonnes verticales stables
 */
type FillMode = "bottom" | "column";

/**
 * Noyau gravity heightmap — utilisé par optimal, manual, colonnes, couches, strates.
 * @param sorted          Boîtes déjà triées par l'appelant
 * @param c               Dimensions intérieures du conteneur
 * @param supportThreshold Fraction de base supportée requise [0..1]
 * @param orientPref      Préférence de tri des orientations
 * @param fillMode        Stratégie de remplissage : "bottom" (défaut) ou "column"
 */
function packGravity(
  sorted: BoxToPlace[],
  c: ContainerDims,
  supportThreshold: number,
  orientPref: OrientPref,
  fillMode: FillMode = "bottom"
): { packed: PlacedBox[]; weightAboveMap: Map<string, number> } {
  const Lc = Math.ceil(c.length / GRID);
  const Wc = Math.ceil(c.width  / GRID);
  const hm = new Float32Array(Lc * Wc);

  function support(xi0: number, zi0: number, xi1: number, zi1: number): number {
    let max = 0;
    const x1 = Math.min(xi1, Lc);
    const z1 = Math.min(zi1, Wc);
    for (let xi = xi0; xi < x1; xi++)
      for (let zi = zi0; zi < z1; zi++) { const h = hm[xi * Wc + zi]; if (h > max) max = h; }
    return max;
  }

  function supportStats(xi0: number, zi0: number, xi1: number, zi1: number, sy: number): number {
    if (sy <= 1e-9) return 1;
    let supported = 0, total = 0;
    const x1 = Math.min(xi1, Lc);
    const z1 = Math.min(zi1, Wc);
    for (let xi = xi0; xi < x1; xi++)
      for (let zi = zi0; zi < z1; zi++) {
        total++;
        if (Math.abs(hm[xi * Wc + zi] - sy) <= SUPPORT_TOL + 1e-6) supported++;
      }
    return total > 0 ? supported / total : 0;
  }

  function stamp(xi0: number, zi0: number, xi1: number, zi1: number, h: number) {
    const x1 = Math.min(xi1, Lc);
    const z1 = Math.min(zi1, Wc);
    for (let xi = xi0; xi < x1; xi++)
      for (let zi = zi0; zi < z1; zi++) hm[xi * Wc + zi] = h;
  }

  interface BestPos { xi: number; zi: number; sy: number }

  function findBest(depth: number, width: number, height: number): BestPos | null {
    const maxXi = Math.floor((c.length - depth) / GRID + 1e-9);
    const maxZi = Math.floor((c.width  - width ) / GRID + 1e-9);
    if (maxXi < 0 || maxZi < 0) return null;

    const dc = Math.ceil(depth / GRID);
    const wc = Math.ceil(width / GRID);
    // "column" : préfère sy maximal (empile d'abord) ; "bottom" : préfère sy minimal (sol d'abord)
    let bxi = -1, bzi = -1, bsy: number = fillMode === "column" ? -Infinity : Infinity;

    for (let xi = 0; xi <= maxXi; xi++) {
      for (let zi = 0; zi <= maxZi; zi++) {
        const sy = support(xi, zi, xi + dc, zi + wc);
        if (sy + height > c.height + 1e-9) continue;
        if (supportStats(xi, zi, xi + dc, zi + wc, sy) < supportThreshold) continue;
        const isBetter = fillMode === "column"
          ? (sy > bsy || (sy === bsy && zi < bzi) || (sy === bsy && zi === bzi && xi < bxi))
          : (sy < bsy || (sy === bsy && zi < bzi) || (sy === bsy && zi === bzi && xi < bxi));
        if (isBetter) { bsy = sy; bxi = xi; bzi = zi; }
      }
    }
    return bxi >= 0 ? { xi: bxi, zi: bzi, sy: bsy } : null;
  }

  const placedMap = new Map<string, PlacedBox>();
  // Suivi pour contraintes d'empilement (stackable + maxStackWeightKg)
  const placedList: PlacedBox[] = [];
  const weightAboveMap = new Map<string, number>();

  sorted.forEach((box): void => {
    let orientations = sixOrientations(box.depth, box.width, box.height);

    // 🥉 updown : cylindres couchés — l'axe long ne doit pas être vertical
    if (box.updown) {
      const maxDim = Math.max(box.depth, box.width, box.height);
      const filtered = orientations.filter((o) => o.height < maxDim - 1e-9);
      if (filtered.length > 0) orientations = filtered;
    }

    // Tri des orientations selon la préférence du mode
    if (orientPref === "flat") {
      // Couches : orientation la plus plate en premier (minimise height)
      orientations = [...orientations].sort((a, b) => a.height - b.height);
    } else if (orientPref === "area") {
      // Colonnes : plus grande empreinte sol en premier (maximise depth × width)
      orientations = [...orientations].sort((a, b) => (b.depth * b.width) - (a.depth * a.width));
    }
    // "volume" : ordre natif — le choix se fait par sy minimum (gravité pure)

    let best: (BestPos & { depth: number; width: number; height: number }) | null = null;

    for (const ori of orientations) {
      const pos = findBest(ori.depth, ori.width, ori.height);
      if (!pos) continue;
      if (
        !best ||
        pos.sy < best.sy ||
        (pos.sy === best.sy && pos.zi < best.zi) ||
        (pos.sy === best.sy && pos.zi === best.zi && pos.xi < best.xi)
      ) {
        best = { ...pos, depth: ori.depth, width: ori.width, height: ori.height };
      }
    }

    if (!best) { placedMap.set(box.id, { ...box, x: 0, y: 0, z: 0, placed: false }); return; }

    // ── maxStackWeightKg : vérifie que le poids ne dépasse pas la limite du supporteur ──
    if (best.sy > 1e-6) {
      const newWeight = box.poidsKg ?? 0;
      if (newWeight > 0) {
        const cbx = best.xi * GRID;
        const cbz = best.zi * GRID;
        for (const p of placedList) {
          if (p.maxStackWeightKg == null) continue;
          if (!isDirectSupporter(cbx, best.sy, cbz, best.depth, best.width, p)) continue;
          if ((weightAboveMap.get(p.id) ?? 0) + newWeight > p.maxStackWeightKg) {
            placedMap.set(box.id, { ...box, x: 0, y: 0, z: 0, placed: false });
            return;
          }
        }
      }
    }

    const dc = Math.ceil(best.depth / GRID);
    const wc = Math.ceil(best.width  / GRID);
    // stackable=false → bloquer tout placement au-dessus (hauteur fictive = plafond)
    const stampH = box.stackable === false ? c.height : best.sy + best.height;
    stamp(best.xi, best.zi, best.xi + dc, best.zi + wc, stampH);

    const pb: PlacedBox = {
      ...box,
      depth:  best.depth,
      width:  best.width,
      height: best.height,
      x: best.xi * GRID + best.depth  / 2,
      y: best.sy        + best.height / 2,
      z: best.zi * GRID + best.width  / 2,
      placed: true,
    };
    placedMap.set(box.id, pb);
    propagateWeightDown(pb, placedList, weightAboveMap);
    placedList.push(pb);
  });

  return {
    packed: sorted.map((b) => placedMap.get(b.id) ?? { ...b, x: 0, y: 0, z: 0, placed: false }),
    weightAboveMap,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// GAP FILLING — comblement des vides après placement principal
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tente de placer les cartons restants dans les vides d'un conteneur déjà partiellement rempli.
 *
 * Reconstruit le heightmap à partir des cartons placés, puis essaie — sans contrainte
 * de support (threshold = 0) — de poser chaque item restant dans les espaces disponibles.
 * Les items sont triés par volume décroissant (LVF) pour remplir les grands vides en premier.
 *
 * @param alreadyPlaced Cartons déjà positionnés (placed === true).
 * @param remaining     Cartons non placés, à tenter de caser.
 * @param c             Dimensions intérieures du conteneur.
 * @returns Liste des cartons de `remaining` avec leur résultat (placed=true si casé).
 */
export function fillGaps(
  alreadyPlaced: PlacedBox[],
  remaining: BoxToPlace[],
  c: ContainerDims,
  weightAboveMap?: Map<string, number>,
  minFloorY?: number,
): PlacedBox[] {
  if (remaining.length === 0) return [];

  const Lc = Math.ceil(c.length / GRID);
  const Wc = Math.ceil(c.width  / GRID);
  const hm = new Float32Array(Lc * Wc);

  // ── Reconstruire le heightmap depuis les cartons déjà placés ────────────────
  for (const b of alreadyPlaced) {
    const xi0 = Math.round((b.x - b.depth / 2) / GRID);
    const zi0 = Math.round((b.z - b.width  / 2) / GRID);
    const xi1 = Math.min(Lc, xi0 + Math.ceil(b.depth / GRID));
    const zi1 = Math.min(Wc, zi0 + Math.ceil(b.width  / GRID));
    // stackable=false → bloque tout placement au-dessus (hauteur fictive = plafond)
    const top  = b.stackable === false ? c.height : b.y + b.height / 2;
    for (let xi = Math.max(0, xi0); xi < xi1; xi++)
      for (let zi = Math.max(0, zi0); zi < zi1; zi++)
        if (top > hm[xi * Wc + zi]) hm[xi * Wc + zi] = top;
  }

  // ── Helpers locaux ───────────────────────────────────────────────────────────
  function gapSupport(xi0: number, zi0: number, xi1: number, zi1: number): number {
    let max = 0;
    const x1 = Math.min(xi1, Lc);
    const z1 = Math.min(zi1, Wc);
    for (let xi = xi0; xi < x1; xi++)
      for (let zi = zi0; zi < z1; zi++) { const h = hm[xi * Wc + zi]; if (h > max) max = h; }
    return max;
  }

  function gapStamp(xi0: number, zi0: number, xi1: number, zi1: number, h: number) {
    const x1 = Math.min(xi1, Lc);
    const z1 = Math.min(zi1, Wc);
    for (let xi = xi0; xi < x1; xi++)
      for (let zi = zi0; zi < z1; zi++) hm[xi * Wc + zi] = h;
  }

  // ── Tri LVF des restants ──────────────────────────────────────────────────
  const sorted = [...remaining].sort(
    (a, b) => b.depth * b.width * b.height - a.depth * a.width * a.height
  );

  const resultMap = new Map<string, PlacedBox>();
  // 🥉 Liste étendue des items placés (alreadyPlaced + ceux posés ici) pour le BFS loadbear
  const currentlyPlaced: PlacedBox[] = [...alreadyPlaced];

  for (const gbox of sorted) {
    let orientations = sixOrientations(gbox.depth, gbox.width, gbox.height);
    if (gbox.updown) {
      const maxDim = Math.max(gbox.depth, gbox.width, gbox.height);
      const filtered = orientations.filter((o) => o.height < maxDim - 1e-9);
      if (filtered.length > 0) orientations = filtered;
    }
    let best: { xi: number; zi: number; sy: number; depth: number; width: number; height: number } | null = null;

    for (const ori of orientations) {
      const maxXi = Math.floor((c.length - ori.depth) / GRID + 1e-9);
      const maxZi = Math.floor((c.width  - ori.width ) / GRID + 1e-9);
      if (maxXi < 0 || maxZi < 0) continue;

      const dc = Math.ceil(ori.depth / GRID);
      const wc = Math.ceil(ori.width  / GRID);

      for (let xi = 0; xi <= maxXi; xi++) {
        for (let zi = 0; zi <= maxZi; zi++) {
          const sy = gapSupport(xi, zi, xi + dc, zi + wc);
          if (sy + ori.height > c.height + 1e-9) continue;
          if (minFloorY !== undefined && sy < minFloorY - 1e-9) continue;
          // Pas de contrainte de support — on accepte tout espace libre
          if (
            !best ||
            sy < best.sy ||
            (sy === best.sy && zi < best.zi) ||
            (sy === best.sy && zi === best.zi && xi < best.xi)
          ) {
            best = { xi, zi, sy, depth: ori.depth, width: ori.width, height: ori.height };
          }
        }
      }
    }

    if (!best) {
      resultMap.set(gbox.id, { ...gbox, x: 0, y: 0, z: 0, placed: false });
      continue;
    }

    // Construire la PlacedBox candidate avant de la valider
    const candidate: PlacedBox = {
      ...gbox,
      depth:  best.depth,
      width:  best.width,
      height: best.height,
      x: best.xi * GRID + best.depth  / 2,
      y: best.sy        + best.height / 2,
      z: best.zi * GRID + best.width  / 2,
      placed: true,
    };

    // 🥉 Vérification loadbear (seulement si weightAboveMap fourni et item non au sol)
    if (weightAboveMap && best.sy > 1e-6) {
      const newWeight = gbox.poidsKg ?? 0;
      if (newWeight > 0) {
        const cbx = candidate.x - candidate.depth / 2;
        const cby = candidate.y - candidate.height / 2;
        const cbz = candidate.z - candidate.width  / 2;
        type LBFrame = { bx: number; by: number; bz: number; depth: number; width: number };
        const lbQueue: LBFrame[] = [{ bx: cbx, by: cby, bz: cbz, depth: candidate.depth, width: candidate.width }];
        const lbVisited = new Set<string>();
        let violation = false;
        outer: while (lbQueue.length > 0) {
          const frame = lbQueue.shift()!;
          for (const p of currentlyPlaced) {
            if (lbVisited.has(p.id)) continue;
            if (!isDirectSupporter(frame.bx, frame.by, frame.bz, frame.depth, frame.width, p)) continue;
            lbVisited.add(p.id);
            if (p.maxStackWeightKg != null) {
              const alreadyAbove = weightAboveMap.get(p.id) ?? 0;
              if (alreadyAbove + newWeight > p.maxStackWeightKg) { violation = true; break outer; }
            }
            lbQueue.push({
              bx: p.x - p.depth / 2, by: p.y - p.height / 2, bz: p.z - p.width / 2,
              depth: p.depth, width: p.width,
            });
          }
        }
        if (violation) {
          resultMap.set(gbox.id, { ...gbox, x: 0, y: 0, z: 0, placed: false });
          continue;
        }
      }
    }

    const dc = Math.ceil(best.depth / GRID);
    const wc = Math.ceil(best.width  / GRID);
    gapStamp(best.xi, best.zi, best.xi + dc, best.zi + wc, best.sy + best.height);

    // 🥉 Propagation loadbear + suivi des items placés
    if (weightAboveMap) propagateWeightDown(candidate, currentlyPlaced, weightAboveMap);
    currentlyPlaced.push(candidate);
    resultMap.set(gbox.id, candidate);
  }

  // Retourner dans l'ordre d'origine de `remaining`
  return remaining.map((b) => resultMap.get(b.id) ?? { ...b, x: 0, y: 0, z: 0, placed: false });
}

/**
 * Vérifie si l'item placé `p` supporte directement le point (bx, by, bz, depth, width).
 * "Support direct" = dessus de p ≈ base du point proposé, avec chevauchement en x-z.
 */
function isDirectSupporter(
  bx: number, by: number, bz: number, depth: number, width: number,
  p: PlacedBox,
): boolean {
  const tol = SUPPORT_TOL + 1e-5;
  if (Math.abs((p.y + p.height / 2) - by) > tol) return false;
  const px0 = p.x - p.depth / 2, px1 = p.x + p.depth / 2;
  const pz0 = p.z - p.width  / 2, pz1 = p.z + p.width  / 2;
  return bx < px1 - 1e-9 && bx + depth > px0 + 1e-9 &&
         bz < pz1 - 1e-9 && bz + width  > pz0 + 1e-9;
}

/**
 * Propage le poids d'un item nouvellement placé vers tous les items qui le supportent
 * (directement ou indirectement) en descendant la chaîne de support.
 * Met à jour `weightAboveMap` : pour chaque supporter, ajoute le poids de `newItem`.
 */
function propagateWeightDown(
  newItem: PlacedBox,
  allPlaced: PlacedBox[],
  weightAboveMap: Map<string, number>,
): void {
  const newWeight = newItem.poidsKg ?? 0;
  if (newWeight <= 0) return;

  type PFrame = { bx: number; by: number; bz: number; depth: number; width: number };
  const queue: PFrame[] = [{
    bx: newItem.x - newItem.depth  / 2,
    by: newItem.y - newItem.height / 2,
    bz: newItem.z - newItem.width  / 2,
    depth: newItem.depth,
    width: newItem.width,
  }];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const frame = queue.shift()!;
    for (const p of allPlaced) {
      if (p.id === newItem.id || visited.has(p.id)) continue;
      if (!isDirectSupporter(frame.bx, frame.by, frame.bz, frame.depth, frame.width, p)) continue;
      visited.add(p.id);
      weightAboveMap.set(p.id, (weightAboveMap.get(p.id) ?? 0) + newWeight);
      queue.push({
        bx: p.x - p.depth  / 2,
        by: p.y - p.height / 2,
        bz: p.z - p.width  / 2,
        depth: p.depth,
        width: p.width,
      });
    }
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// POINT D'ENTRÉE PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Place les cartons dans le conteneur selon le mode choisi.
 *
 * Les cylindres de même produit (≥ 2 unités) sont automatiquement fagotés en un
 * parallélépipède englobant avant le placement, puis redistribués individuellement
 * dans la grille du fagot après placement (transparent pour l'appelant).
 *
 * - "optimal"  : LVF + gravité heightmap + support 80% — densité globale
 * - "colonnes" : densité poids desc + fill "column" (sy max) + support 60% → colonnes verticales
 * - "couches"  : hauteur min asc + gravité + support 50% + orientation plate → étalement horizontal
 * - "strates"  : tiers ±10 cm + gravité heightmap + support 80% → strates visuelles nettes
 * - "pack"     : blocs rectangulaires par produit (Z→X→Y)
 * - "manual"   : gravité, ordre d'entrée, fragile en dernier
 */
export function packBoxes(
  boxes: BoxToPlace[],
  c: ContainerDims,
  options: PackOptions = {}
): PlacedBox[] {
  if (boxes.length === 0) return [];

  // ── Fagotage des cylindres (pré-traitement) ───────────────────────────────
  const { processable, bundles } = groupCylindersIntoBundles(boxes);
  const work = processable;

  const { mode = "optimal", largestFirst = true, supportThreshold = 0.80, packGapX = 0.02 } = options;
  let packed: PlacedBox[];
  let epWeightMap: Map<string, number> | undefined;

  // ── Mode pack — blocs par produit ──────────────────────────────────────────
  if (mode === "pack") {
    packed = packBoxesByProduct(work, c, packGapX);
  }
  // ── Mode colonnes — empilage vertical "column-first", support 60% ──────────
  // Fill mode "column" : préfère la position la plus haute (sy max) → empile sur les
  // colonnes existantes avant de commencer un nouvel emplacement au sol.
  // Tri : fragile last → densité poids desc → volume desc.
  // Résultat visuel : colonnes verticales distinctes, lourds en base, légers au sommet.
  else if (mode === "colonnes") {
    const sorted = [...work].sort((a, b) => {
      const af = a.fragile ? 1 : 0, bf = b.fragile ? 1 : 0;
      if (af !== bf) return af - bf;
      const vol = (x: BoxToPlace) => x.depth * x.width * x.height || 1;
      const aD = (a.poidsKg ?? 0) / vol(a);
      const bD = (b.poidsKg ?? 0) / vol(b);
      if (Math.abs(aD - bD) > 1e-9) return bD - aD;
      return vol(b) - vol(a);
    });
    ({ packed, weightAboveMap: epWeightMap } = packGravity(sorted, c, 0.60, "area", "column"));
  }
  // ── Mode couches — étalement horizontal, hauteur asc, support 50% ──────────
  // Tri : fragile last → min-dim asc (items les plus plats d'abord) → empreinte max desc.
  // Les items les plus plats forment la couche de base ; les items hauts complètent les vides.
  // Résultat visuel : strates horizontales distinctes de colonnes (mode "column").
  else if (mode === "couches") {
    const sorted = [...work].sort((a, b) => {
      const af = a.fragile ? 1 : 0, bf = b.fragile ? 1 : 0;
      if (af !== bf) return af - bf;
      const aMin = Math.min(a.depth, a.width, a.height);
      const bMin = Math.min(b.depth, b.width, b.height);
      if (Math.abs(aMin - bMin) > 1e-9) return aMin - bMin;
      // À hauteur plate égale : empreinte sol maximale en premier (forme la couche la plus uniforme)
      const aArea = Math.max(a.depth * a.width, a.depth * a.height, a.width * a.height);
      const bArea = Math.max(b.depth * b.width, b.depth * b.height, b.width * b.height);
      return bArea - aArea;
    });
    ({ packed, weightAboveMap: epWeightMap } = packGravity(sorted, c, 0.50, "flat"));
  }
  // ── Mode strates — tiers ±10 cm, empreinte desc, support 80% ────────────────
  // Inspiré de la décomposition en couches (Wadaboa/3d-bpp LayerPool).
  // Les items sont regroupés en tiers de hauteur similaire (±10 cm) puis triés
  // par empreinte sol décroissante. L'orientation "flat" minimise la hauteur
  // de chaque item → des strates visuellement nettes se forment naturellement.
  else if (mode === "strates") {
    const sorted = tierSortBoxes(work);
    ({ packed, weightAboveMap: epWeightMap } = packGravity(sorted, c, 0.80, "flat"));
  }
  // ── Modes optimal & manual — gravité heightmap ─────────────────────────────
  else {
    const isRound = (s: string | null) => s === "sphere" || s === "cylinder";
    const isCylindrical = (b: BoxToPlace) => isRound(b.shape) || b.updown === true;

    if (mode === "optimal" && largestFirst !== false) {
      // ── Optimal : cartons LVF d'abord, puis cylindres/fagots AU-DESSUS ──────
      const cartons   = work.filter(b => !isCylindrical(b));
      const cylinders = work.filter(b => isCylindrical(b));

      const sortedCartons = [...cartons].sort((a, b) => {
        const af = a.fragile ? 1 : 0, bf = b.fragile ? 1 : 0;
        if (af !== bf) return af - bf;
        const va = a.depth * a.width * a.height;
        const vb = b.depth * b.width * b.height;
        if (Math.abs(va - vb) > 1e-9) return vb - va;
        return Math.max(b.depth, b.width, b.height) - Math.max(a.depth, a.width, a.height);
      });
      ({ packed, weightAboveMap: epWeightMap } = packGravity(sortedCartons, c, supportThreshold, "volume"));

      if (cylinders.length > 0) {
        const placedCartons = packed.filter(b => b.placed);
        const maxCartonTop  = placedCartons.length > 0
          ? Math.max(...placedCartons.map(b => b.y + b.height / 2))
          : 0;
        const sortedCylinders = [...cylinders].sort((a, b) =>
          b.depth * b.width * b.height - a.depth * a.width * a.height
        );
        const cylResults = fillGaps(placedCartons, sortedCylinders, c, epWeightMap, maxCartonTop);
        const cylMap = new Map(cylResults.map(b => [b.id, b]));
        packed = [
          ...packed,
          ...cylinders.map(b => cylMap.get(b.id) ?? { ...b, x: 0, y: 0, z: 0, placed: false }),
        ];
      }
    } else {
      // manual / optimal avec largestFirst=false : fragile en dernier, ordre d'entrée conservé
      const sorted = [...work].sort((a, b) => {
        const af = a.fragile ? 1 : 0, bf = b.fragile ? 1 : 0;
        return af - bf;
      });
      ({ packed, weightAboveMap: epWeightMap } = packGravity(sorted, c, supportThreshold, "volume"));
    }
  }

  // ── Comblement des vides (gap filling) ───────────────────────────────────
  const unplacedForGap = packed.filter((b) => !b.placed);
  if (unplacedForGap.length > 0) {
    const gapResults = fillGaps(packed.filter((b) => b.placed), unplacedForGap, c, epWeightMap);
    const gapMap = new Map(gapResults.map((b) => [b.id, b]));
    packed = packed.map((b) => (b.placed ? b : (gapMap.get(b.id) ?? b)));
  }

  // ── Expansion des fagots (post-traitement) ────────────────────────────────
  if (bundles.length === 0) return packed;
  return expandBundles(packed, bundles, boxes);
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * Place les cartons dans plusieurs conteneurs successifs.
 * Quand le premier est plein, les cartons non placés repartent dans le suivant.
 */
export function packMultiple(
  boxes: BoxToPlace[],
  c: ContainerDims,
  options: PackOptions = {}
): PlacedBox[][] {
  const containers: PlacedBox[][] = [];
  let remaining: BoxToPlace[] = [...boxes];
  const MAX_CONTAINERS = 10;

  while (remaining.length > 0 && containers.length < MAX_CONTAINERS) {
    const result = packBoxes(remaining, c, options);
    containers.push(result);
    const unplaced = result.filter((b) => !b.placed);
    if (unplaced.length === 0) break;
    if (unplaced.length === remaining.length) break;
    remaining = unplaced;
  }

  return containers;
}

/** Palette de 10 couleurs cycliques pour les produits */
export const PALETTE = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#84cc16",
  "#f97316",
  "#6366f1",
];

/**
 * Convertit un produit en BoxToPlace.
 * - Si les 3 dimensions sont renseignées → dimensions réelles
 * - Sinon si cbm_carton > 0 → cube équivalent (∛cbm)
 * - Sinon → null (produit ignoré dans la visualisation)
 */
export function produitToBox(
  p: Partial<Produit>,
  color: string
): BoxToPlace | null {
  const hasDims =
    p.dim_l_cm  != null && p.dim_l_cm  > 0 &&
    p.dim_l2_cm != null && p.dim_l2_cm > 0 &&
    p.dim_h_cm  != null && p.dim_h_cm  > 0;

  const shape   = p.shape   ?? null;
  const fragile = p.fragile ?? false;

  if (hasDims) {
    return {
      id:      p.id ?? crypto.randomUUID(),
      label:   p.description ?? p.ref ?? "",
      depth:   p.dim_l_cm!  / 100,
      width:   p.dim_l2_cm! / 100,
      height:  p.dim_h_cm!  / 100,
      color,
      shape,
      fragile,
      updown:  shape === "cylinder",
    };
  }

  if (p.cbm_carton != null && p.cbm_carton > 0) {
    const side = Math.cbrt(p.cbm_carton);
    return {
      id:      p.id ?? crypto.randomUUID(),
      label:   p.description ?? p.ref ?? "",
      depth:   side,
      width:   side,
      height:  side,
      color,
      shape,
      fragile,
      updown:  shape === "cylinder",
    };
  }

  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// UTILITAIRES LOGISTIQUE MARITIME
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Calcule le centre de gravité pondéré d'un chargement.
 *
 * @param boxes Uniquement les cartons placés (placed === true).
 *              Si un carton n'a pas de poidsKg, il contribue pour 1 kg (neutre).
 * @returns CoG en mètres dans le repère conteneur. {0,0,0} si aucun carton.
 */
export function computeCoG(boxes: PlacedBox[]): CoG {
  let totalW = 0, sumX = 0, sumY = 0, sumZ = 0;
  for (const b of boxes) {
    const w = b.poidsKg ?? 1;
    totalW += w;
    sumX += b.x * w;
    sumY += b.y * w;
    sumZ += b.z * w;
  }
  if (totalW === 0) return { x: 0, y: 0, z: 0 };
  return { x: sumX / totalW, y: sumY / totalW, z: sumZ / totalW };
}

/**
 * Calcule le score d'équilibre par quadrants horizontaux.
 *
 * Le conteneur est découpé en 4 quadrants égaux (X et Z coupés à leur mi-valeur).
 * Chaque quadrant ne doit pas dépasser 30 % du poids total (règle SOLAS).
 *
 * Score 100 = 25 % par quadrant (équilibre parfait).
 * Score 0   = 100 % du poids concentré dans un seul quadrant.
 *
 * @param boxes Uniquement les cartons placés.
 * @param c     Dimensions intérieures du conteneur.
 */
export function computeBalanceScore(boxes: PlacedBox[], c: ContainerDims): BalanceReport {
  const midX = c.length / 2;
  const midZ = c.width  / 2;
  let total = 0;
  const q = { frontLeft: 0, frontRight: 0, rearLeft: 0, rearRight: 0 };

  for (const b of boxes) {
    const w = b.poidsKg ?? 0;
    if (w <= 0) continue;
    total += w;
    // x < midX → arrière (fond), x ≥ midX → avant (côté porte)
    if (b.x >= midX) {
      if (b.z < midZ) q.frontLeft  += w;
      else            q.frontRight += w;
    } else {
      if (b.z < midZ) q.rearLeft   += w;
      else            q.rearRight  += w;
    }
  }

  const pct = (v: number) => total > 0 ? v / total : 0.25;
  const quadrants: BalanceReport["quadrants"] = {
    frontLeft:  pct(q.frontLeft),
    frontRight: pct(q.frontRight),
    rearLeft:   pct(q.rearLeft),
    rearRight:  pct(q.rearRight),
  };

  const maxPct   = Math.max(...Object.values(quadrants));
  // Déviation cumulée des 4 quadrants par rapport à l'idéal 0.25
  const deviation = Object.values(quadrants).reduce((s, v) => s + Math.abs(v - 0.25), 0);
  const score    = Math.round(Math.max(0, 100 - deviation * 200));

  return { score, quadrants, ok: maxPct <= 0.30 };
}

/**
 * Génère un rapport complet de chargement maritime.
 *
 * @param boxes           Résultat de packBoxes() — tous cartons (placed + unplaced).
 * @param c               Dimensions intérieures du conteneur.
 * @param mode            Mode d'empilement utilisé.
 * @param containerVolume Volume intérieur en m³ (ex: 33.1 pour 20GP).
 * @param containerMaxKg  Payload max en kg (ex: 26 000 pour 20GP).
 */
export function generateLoadReport(
  boxes:           PlacedBox[],
  c:               ContainerDims,
  mode:            PackingMode,
  containerVolume: number,
  containerMaxKg:  number
): LoadReport {
  const placed  = boxes.filter((b) => b.placed);
  const cog     = computeCoG(placed);
  const balance = computeBalanceScore(placed, c);

  const geoCenterX = c.length / 2;
  const geoCenterY = c.height / 2;
  const geoCenterZ = c.width  / 2;

  const cogOffsetPct = {
    x: c.length > 0 ? (cog.x - geoCenterX) / c.length : 0,
    y: c.height > 0 ? (cog.y - geoCenterY) / c.height : 0,
    z: c.width  > 0 ? (cog.z - geoCenterZ) / c.width  : 0,
  };

  const totalCbm = placed.reduce((s, b) => s + (b.cbmCarton ?? b.depth * b.width * b.height), 0);
  const totalKg  = placed.reduce((s, b) => s + (b.poidsKg ?? 0), 0);

  return {
    mode,
    cog,
    cogOffsetPct,
    cogAlert:       Math.abs(cogOffsetPct.x) > 0.20 || Math.abs(cogOffsetPct.z) > 0.20,
    balance,
    fillRateVolume: containerVolume > 0 ? Math.min(1, totalCbm / containerVolume) : 0,
    fillRateWeight: containerMaxKg  > 0 ? Math.min(1, totalKg  / containerMaxKg)  : 0,
    overloadRisk:   containerMaxKg  > 0 && totalKg > containerMaxKg * 0.95,
    placedCount:    placed.length,
    totalCount:     boxes.length,
  };
}
