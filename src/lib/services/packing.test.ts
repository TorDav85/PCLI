import { describe, it, expect } from "vitest";
import {
  packBoxes,
  packMultiple,
  produitToBox,
  fillGaps,
  computeCoG,
  computeBalanceScore,
  generateLoadReport,
  type BoxToPlace,
  type PlacedBox,
  type ContainerDims,
} from "./packing";
import type { Produit } from "../stores/produits.store";

// Conteneur standard 40HC (dimensions intérieures)
const CTN: ContainerDims = { length: 12, width: 2.35, height: 2.69 };

function box(id: string, depth: number, width: number, height: number): BoxToPlace {
  return { id, label: id, depth, width, height, color: "#3b82f6", shape: null };
}

// ─── Tests 1–8 : packBoxes (gravity / optimal / manual) ────────────────────

describe("packBoxes — gravity", () => {
  it("retourne tableau vide pour 0 cartons", () => {
    expect(packBoxes([], CTN)).toEqual([]);
  });

  // TEST #1 — carton 38×38×38 cm placé précisément, pas d'arrondi
  it("#1 carton 38×38×38 cm placé précisément sur le sol", () => {
    const result = packBoxes([box("A", 0.38, 0.38, 0.38)], CTN);
    expect(result[0].placed).toBe(true);
    // xi=0, zi=0 → x = 0 + 0.38/2 = 0.19, y = 0 + 0.38/2 = 0.19, z = 0 + 0.38/2 = 0.19
    expect(result[0].x).toBeCloseTo(0.19);
    expect(result[0].y).toBeCloseTo(0.19);
    expect(result[0].z).toBeCloseTo(0.19);
  });

  it("boîte trop grande (toutes orientations > largeur) → placed: false", () => {
    const result = packBoxes([box("A", 3, 3, 3)], CTN);
    expect(result[0].placed).toBe(false);
  });

  it("2 boîtes placées côte à côte (X distinct)", () => {
    const result = packBoxes([box("A", 0.5, 0.4, 0.3), box("B", 0.5, 0.4, 0.3)], CTN);
    expect(result[0].placed).toBe(true);
    expect(result[1].placed).toBe(true);
    expect(result[1].x).toBeGreaterThan(result[0].x);
  });

  it("nouvelle rangée quand X déborde", () => {
    const ctn: ContainerDims = { length: 0.6, width: 2.35, height: 2.69 };
    const result = packBoxes([box("A", 0.5, 0.4, 0.3), box("B", 0.5, 0.4, 0.3)], ctn);
    expect(result[0].placed).toBe(true);
    expect(result[1].placed).toBe(true);
    expect(result[1].z).toBeGreaterThan(result[0].z);
    expect(result[1].x).toBeCloseTo(0.25);
  });

  it("nouvelle couche Y quand Z déborde", () => {
    const ctn: ContainerDims = { length: 0.6, width: 0.5, height: 2.69 };
    const result = packBoxes([box("A", 0.5, 0.4, 0.3), box("B", 0.5, 0.4, 0.3)], ctn);
    expect(result[0].placed).toBe(true);
    expect(result[1].placed).toBe(true);
    expect(result[1].y).toBeGreaterThan(result[0].y);
  });

  it("placed: false quand Y déborde", () => {
    const ctn: ContainerDims = { length: 0.6, width: 0.45, height: 0.31 };
    const result = packBoxes([box("A", 0.5, 0.4, 0.3), box("B", 0.5, 0.4, 0.3)], ctn);
    expect(result[0].placed).toBe(true);
    expect(result[1].placed).toBe(false);
  });

  it("5 petits cartons dans un conteneur standard", () => {
    const boxes = Array.from({ length: 5 }, (_, i) => box(`P${i}`, 0.4, 0.3, 0.3));
    expect(packBoxes(boxes, CTN).every((b) => b.placed)).toBe(true);
  });
});

// TEST #2 — Mode optimal : grand carton en bas, petit dessus (LVF)
describe("packBoxes — mode optimal (LVF)", () => {
  it("#2 optimal: grand carton en bas, petit dessus (LVF)", () => {
    // Container 0.45×0.35 : exactement 1 boîte par couche (empilement forcé)
    // grand vol=0.060, petit vol=0.024 → LVF place grand en premier (sol), petit empilé dessus
    const ctn: ContainerDims = { length: 0.45, width: 0.35, height: 2.0 };
    const grand: BoxToPlace = { id: "G", label: "G", depth: 0.4, width: 0.3, height: 0.5, color: "#f00", shape: null };
    const petit: BoxToPlace = { id: "P", label: "P", depth: 0.4, width: 0.3, height: 0.2, color: "#0f0", shape: null };
    // [petit, grand] en entrée — LVF (vol) doit inverser l'ordre : grand d'abord
    const result = packBoxes([petit, grand], ctn, { mode: "optimal" });
    const rG = result.find((b) => b.id === "G")!;
    const rP = result.find((b) => b.id === "P")!;
    expect(rG.placed).toBe(true);
    expect(rP.placed).toBe(true);
    // Grand placé en premier → au sol (Y plus bas), Petit empilé dessus (Y plus haut)
    expect(rG.y).toBeLessThan(rP.y);
  });
});

// TEST #3 — Mode manual : ordre d'entrée respecté exactement
describe("packBoxes — mode manual", () => {
  it("#3 manual: ordre d'entrée respecté (petit en premier → X plus petit)", () => {
    const ctn: ContainerDims = { length: 2.0, width: 0.5, height: 2.0 };
    const petit: BoxToPlace = { id: "S", label: "S", depth: 0.4, width: 0.3, height: 0.2, color: "#f00", shape: null };
    const grand: BoxToPlace = { id: "B", label: "B", depth: 0.4, width: 0.3, height: 0.5, color: "#0f0", shape: null };
    // Manual avec [petit, grand] → petit placé 1er (X plus bas)
    const manual  = packBoxes([petit, grand], ctn, { mode: "manual" });
    // Optimal avec [petit, grand] → LVF inverse → grand placé 1er (X plus bas)
    const optimal = packBoxes([petit, grand], ctn, { mode: "optimal" });
    expect(manual.find((b) => b.id === "S")!.x)
      .toBeLessThan(manual.find((b) => b.id === "B")!.x);
    expect(optimal.find((b) => b.id === "B")!.x)
      .toBeLessThan(optimal.find((b) => b.id === "S")!.x);
  });
});

// ─── TEST #6 — Fragile toujours en dernier (les 3 modes) ───────────────────

describe("fragile — toujours en dernier (3 modes)", () => {
  const ctn: ContainerDims = { length: 0.5, width: 0.4, height: 2.0 };
  const normal:  BoxToPlace = { id: "N", label: "N", depth: 0.4, width: 0.3, height: 0.3, color: "#00f", shape: null, fragile: false };
  const fragile: BoxToPlace = { id: "F", label: "F", depth: 0.4, width: 0.3, height: 0.3, color: "#ff0", shape: null, fragile: true  };

  it("#6a optimal: fragile au-dessus du non-fragile (Y max)", () => {
    const result = packBoxes([fragile, normal], ctn, { mode: "optimal" });
    const rN = result.find((b) => b.id === "N")!;
    const rF = result.find((b) => b.id === "F")!;
    expect(rN.placed).toBe(true);
    expect(rF.placed).toBe(true);
    expect(rF.y).toBeGreaterThan(rN.y);
  });

  it("#6b manual: fragile au-dessus du non-fragile même si en premier dans l'entrée", () => {
    const result = packBoxes([fragile, normal], ctn, { mode: "manual" });
    const rN = result.find((b) => b.id === "N")!;
    const rF = result.find((b) => b.id === "F")!;
    expect(rN.placed).toBe(true);
    expect(rF.placed).toBe(true);
    expect(rF.y).toBeGreaterThan(rN.y);
  });

  it("#6c pack: groupe fragile placé après les non-fragiles (X plus grand)", () => {
    const boxes: BoxToPlace[] = [
      { ...fragile, id: "F-0" },
      { ...normal,  id: "N-0" },
    ];
    const result = packBoxes(boxes, CTN, { mode: "pack" });
    const rN = result.find((b) => b.id === "N-0")!;
    const rF = result.find((b) => b.id === "F-0")!;
    expect(rN.placed).toBe(true);
    expect(rF.placed).toBe(true);
    expect(rF.x).toBeGreaterThan(rN.x);
  });

  it("fragile=false → produitToBox retourne fragile: false", () => {
    const p: Partial<Produit> = { id: "1", dim_l_cm: 60, dim_l2_cm: 40, dim_h_cm: 30, fragile: false };
    expect(produitToBox(p, "#f00")?.fragile).toBe(false);
  });

  it("fragile=true → produitToBox propage le flag fragile", () => {
    const p: Partial<Produit> = { id: "2", dim_l_cm: 60, dim_l2_cm: 40, dim_h_cm: 30, fragile: true };
    expect(produitToBox(p, "#f00")?.fragile).toBe(true);
  });

  it("fragile absent → produitToBox renvoie false par défaut", () => {
    const p: Partial<Produit> = { id: "3", dim_l_cm: 60, dim_l2_cm: 40, dim_h_cm: 30 };
    expect(produitToBox(p, "#f00")?.fragile).toBe(false);
  });
});

// ─── TESTS #7–8 — supportStats ─────────────────────────────────────────────

describe("supportStats — filtrage du support (indirect)", () => {
  // TEST #7 — ratio sur sol = 1.0 → toujours accepté, même avec threshold=1.0
  it("#7 carton sur le sol toujours placé (supportStats=1.0, threshold=1.0)", () => {
    const result = packBoxes([box("A", 0.5, 0.4, 0.3)], CTN, { supportThreshold: 1.0 });
    expect(result[0].placed).toBe(true);
  });

  // TEST #8 — carton en pont : ratio < 0.80 → refusé par packGravity, récupéré par fillGaps
  it("#8 carton en pont (50% support) refusé par packGravity mais récupéré par fillGaps", () => {
    // Container 0.5m × 1.0m × 0.9m.
    // 1. tall (0.4×0.5×0.5, vol=0.10) placé en premier (LVF).
    //    Occupe z=0..0.5 sur les cellules x=0..7 → heightmap[x=0..7][z=0..9] = 0.51.
    // 2. bridge (0.4×1.0×0.2, vol=0.08) couvre toute la largeur (z=0..1.0).
    //    support() = 0.51 (max des cellules). supportStats = 10/20=50% (moitié couverte).
    //    threshold=0.80 → 50% < 80% → refusé par packGravity.
    //    fillGaps (sans contrainte de support) → place bridge au-dessus de tall.
    const ctn: ContainerDims = { length: 0.5, width: 1.0, height: 0.9 };
    const tall: BoxToPlace = {
      id: "T",  label: "T",  depth: 0.4, width: 0.5, height: 0.5,
      color: "#f00", shape: null,
    };
    const bridge: BoxToPlace = {
      id: "BR", label: "BR", depth: 0.4, width: 1.0, height: 0.2,
      color: "#00f", shape: null,
    };

    // threshold=0 → bridge accepté directement par packGravity
    const r0 = packBoxes([tall, bridge], ctn, { mode: "optimal", supportThreshold: 0 });
    expect(r0.find((b) => b.id === "BR")!.placed).toBe(true);

    // threshold=0.80 → refusé par packGravity (50% < 80%) mais récupéré par fillGaps
    const r80 = packBoxes([tall, bridge], ctn, { mode: "optimal", supportThreshold: 0.80 });
    expect(r80.find((b) => b.id === "BR")!.placed).toBe(true);
  });
});

// ─── MODE PACK ─────────────────────────────────────────────────────────────

describe("packBoxes — mode pack", () => {
  // TEST #4 — blocs distincts, même groupe coloré ensemble
  it("#4 blocs distincts : groupe B (plus volumineux) avant groupe A", () => {
    const boxes: BoxToPlace[] = [
      { ...box("A-0", 0.3, 0.2, 0.2), color: "#f00" },
      { ...box("A-1", 0.3, 0.2, 0.2), color: "#f00" },
      { ...box("B-0", 0.4, 0.3, 0.3), color: "#0f0" },
      { ...box("B-1", 0.4, 0.3, 0.3), color: "#0f0" },
    ];
    const result = packBoxes(boxes, CTN, { mode: "pack" });
    expect(result.every((b) => b.placed)).toBe(true);
    const b0 = result.find((b) => b.id === "B-0")!;
    const b1 = result.find((b) => b.id === "B-1")!;
    const a0 = result.find((b) => b.id === "A-0")!;
    const a1 = result.find((b) => b.id === "A-1")!;
    // B (vol=0.036) > A (vol=0.012) → B placé en premier → X(B) < X(A)
    const bMaxX = Math.max(b0.x + b0.depth / 2, b1.x + b1.depth / 2);
    const aMinX = Math.min(a0.x - a0.depth / 2, a1.x - a1.depth / 2);
    expect(aMinX).toBeGreaterThanOrEqual(bMaxX - 0.01);
  });

  // TEST #5 — bloc qui dépasse la longueur → overflow placed: false
  it("#5 bloc dépassant la longueur → boîtes overflow placed: false", () => {
    // Container court (0.5m). chooseBestPackOrientation → orientation avec nX>1 → nX_fit < nX
    // Box 0.3×0.2×0.2 : orientation gagnante (0.2, 0.1, 0.3) → nX=5 × 0.2 = 1.0 > 0.48 dispo
    const ctn: ContainerDims = { length: 0.5, width: 0.3, height: 0.4 };
    const boxes = Array.from({ length: 5 }, (_, i) => box(`P-${i}`, 0.3, 0.2, 0.2));
    const result = packBoxes(boxes, ctn, { mode: "pack" });
    const placed   = result.filter((b) => b.placed);
    const unplaced = result.filter((b) => !b.placed);
    expect(placed.length).toBeGreaterThan(0);
    expect(unplaced.length).toBeGreaterThan(0);
  });

  it("Z→X→Y : couche sol remplie avant de monter (nZ=2, nX=2, nY=2)", () => {
    // Cube 0.4m, container 1.0×0.9×0.9 — orientation unique (0.4,0.4,0.4)
    // nZ=2, nYmax=2, nX=ceil(6/(2*2))=2, nY=2 → 4 au sol, 2 en niveau 2
    const ctn: ContainerDims = { length: 1.0, width: 0.9, height: 0.9 };
    const boxes = Array.from({ length: 6 }, (_, i) => box(`P-${i}`, 0.4, 0.4, 0.4));
    const result = packBoxes(boxes, ctn, { mode: "pack" });
    expect(result.every((b) => b.placed)).toBe(true);
    const yFloor   = result[0].y;
    const floorCnt = result.filter((b) => Math.abs(b.y - yFloor) < 0.01).length;
    expect(floorCnt).toBe(4);
    const stackCnt = result.filter((b) => b.y > yFloor + 0.01).length;
    expect(stackCnt).toBe(2);
  });

  it("couche unique quand toutes les boîtes tiennent sur le sol (N=6)", () => {
    // Container 2.0×0.6×0.5 — boxes 0.5×0.2×0.3
    // Orientation gagnante : nY=1 → tous les cartons au même Y
    const ctn: ContainerDims = { length: 2.0, width: 0.6, height: 0.5 };
    const boxes = Array.from({ length: 6 }, (_, i) => box(`P-${i}`, 0.5, 0.2, 0.3));
    const result = packBoxes(boxes, ctn, { mode: "pack" });
    expect(result.every((b) => b.placed)).toBe(true);
    const yVals = result.map((b) => b.y);
    expect(yVals.every((y) => Math.abs(y - yVals[0]) < 0.01)).toBe(true);
  });
});

// ─── TESTS — Nouveaux modes colonnes / couches ─────────────────────────────

describe("packBoxes — mode colonnes", () => {
  it("colonnes: cartons simples tous placés", () => {
    const boxes = Array.from({ length: 4 }, (_, i) => box(`C${i}`, 0.4, 0.3, 0.3));
    const result = packBoxes(boxes, CTN, { mode: "colonnes" });
    expect(result.every((b) => b.placed)).toBe(true);
  });

  it("colonnes: carton lourd empilé sous léger (fill column-first, lourd plus dense → au sol)", () => {
    const ctn: ContainerDims = { length: 2.0, width: 0.5, height: 2.0 };
    // Même volume, poids différents → densité différente
    const lourd: BoxToPlace = { id: "L", label: "L", depth: 0.4, width: 0.3, height: 0.3, color: "#f00", shape: null, poidsKg: 20 };
    const leger: BoxToPlace = { id: "l", label: "l", depth: 0.4, width: 0.3, height: 0.3, color: "#0f0", shape: null, poidsKg: 2  };
    // Fill mode "column" : lourd (densité 555) placé en premier (sol), léger empilé dessus.
    // Critère "column" : préfère sy maximal → léger se pose sur lourd, pas à côté.
    const result = packBoxes([leger, lourd], ctn, { mode: "colonnes" });
    expect(result.find((b) => b.id === "L")!.placed).toBe(true);
    expect(result.find((b) => b.id === "l")!.placed).toBe(true);
    // Lourd au sol (y plus bas), léger empilé dessus (y plus haut)
    expect(result.find((b) => b.id === "L")!.y)
      .toBeLessThan(result.find((b) => b.id === "l")!.y);
  });
});

describe("packBoxes — mode couches", () => {
  it("couches: cartons simples tous placés", () => {
    const boxes = Array.from({ length: 4 }, (_, i) => box(`K${i}`, 0.4, 0.3, 0.3));
    const result = packBoxes(boxes, CTN, { mode: "couches" });
    expect(result.every((b) => b.placed)).toBe(true);
  });

  it("couches: boîte plate placée avant boîte haute (min-dim asc)", () => {
    const ctn: ContainerDims = { length: 2.0, width: 0.5, height: 2.0 };
    // Plate : min-dim = 0.1 · Haute : min-dim = 0.3 → plate d'abord (X plus petit)
    const plate: BoxToPlace = { id: "PL", label: "PL", depth: 0.5, width: 0.4, height: 0.1, color: "#f00", shape: null };
    const haute: BoxToPlace = { id: "HA", label: "HA", depth: 0.5, width: 0.4, height: 0.5, color: "#0f0", shape: null };
    const result = packBoxes([haute, plate], ctn, { mode: "couches" });
    expect(result.find((b) => b.id === "PL")!.placed).toBe(true);
    expect(result.find((b) => b.id === "HA")!.placed).toBe(true);
    expect(result.find((b) => b.id === "PL")!.x)
      .toBeLessThanOrEqual(result.find((b) => b.id === "HA")!.x);
  });
});

// ─── TESTS — Fagotage des cylindres ────────────────────────────────────────

describe("fagotage — cylindres groupés en parallélépipède", () => {
  /** Crée un cylindre : longueur=L (axe X), diamètre=D */
  function cyl(id: string, L: number, D: number): BoxToPlace {
    return { id, label: id, depth: L, width: D, height: D, color: "#f97316", shape: "cylinder" };
  }

  it("6 cylindres identiques → tous placés (fagot 3×2)", () => {
    // nCols=ceil(sqrt(6))=3, nRows=ceil(6/3)=2
    // bundle: depth=1.5, width=3×0.04=0.12, height=2×0.04=0.08
    const boxes = Array.from({ length: 6 }, (_, k) => cyl(`manche-${k}`, 1.5, 0.04));
    const result = packBoxes(boxes, CTN, { mode: "optimal" });
    expect(result.every((b) => b.placed)).toBe(true);
    expect(result).toHaveLength(6);
  });

  it("6 cylindres → 3 valeurs distinctes de Z (nCols=3 colonnes)", () => {
    const boxes = Array.from({ length: 6 }, (_, k) => cyl(`manche-${k}`, 1.5, 0.04));
    const result = packBoxes(boxes, CTN, { mode: "optimal" });
    const zVals = result.map((b) => +b.z.toFixed(4));
    expect(new Set(zVals).size).toBe(3); // 3 colonnes dans le fagot
  });

  it("cylindre solitaire (qty=1) → placé normalement, sans fagotage", () => {
    const boxes = [cyl("balai-0", 1.2, 0.05)];
    const result = packBoxes(boxes, CTN, { mode: "optimal" });
    expect(result[0].placed).toBe(true);
    expect(result[0].shape).toBe("cylinder"); // dimensions d'origine conservées
  });

  it("mix cylindres + cartons → tous placés", () => {
    const cylinders = Array.from({ length: 4 }, (_, k) => cyl(`manche-${k}`, 1.5, 0.04));
    const cartons   = Array.from({ length: 3 }, (_, k) => box(`ctn-${k}`, 0.4, 0.3, 0.3));
    const result = packBoxes([...cylinders, ...cartons], CTN, { mode: "optimal" });
    expect(result.every((b) => b.placed)).toBe(true);
  });

  it("fagot + cartons → tous placés, fagot orienté horizontalement (updown)", () => {
    const ctn: ContainerDims = { length: 2.0, width: 0.5, height: 2.0 };
    const cartons  = Array.from({ length: 4 }, (_, k) => box(`ctn-${k}`, 0.4, 0.3, 0.3));
    const cyls     = Array.from({ length: 4 }, (_, k) => cyl(`manche-${k}`, 1.5, 0.04));
    const result   = packBoxes([...cyls, ...cartons], ctn, { mode: "optimal" });
    expect(result.every((b) => b.placed)).toBe(true);
    // Le fagot doit être couché (height = nRows*D = 0.08, pas la longueur 1.5)
    const cylResults = result.filter((b) => b.id.startsWith("manche"));
    expect(Math.max(...cylResults.map((b) => b.height))).toBeLessThan(0.2);
  });

  it("cylindre solitaire (qty=1) → placé, couché horizontalement (updown)", () => {
    const ctn: ContainerDims = { length: 2.0, width: 0.5, height: 2.0 };
    const cartons = Array.from({ length: 3 }, (_, k) => box(`ctn-${k}`, 0.4, 0.3, 0.3));
    const single  = cyl("balai-0", 1.2, 0.05);
    const result  = packBoxes([single, ...cartons], ctn, { mode: "optimal" });
    const rBalai  = result.find((b) => b.id === "balai-0")!;
    expect(rBalai.placed).toBe(true);
    // Couché : height = diamètre (0.05), pas la longueur (1.2)
    expect(rBalai.height).toBeCloseTo(0.05);
  });

  it("mix fagot + cylindre solitaire → les deux placés", () => {
    // Un groupe de 4 cylindres (→ fagot) + 1 cylindre différent (→ singleton)
    const fagot    = Array.from({ length: 4 }, (_, k) => cyl(`manche-${k}`, 1.5, 0.04));
    const single   = cyl("balai-0", 1.2, 0.05);
    const result   = packBoxes([...fagot, single], CTN, { mode: "optimal" });
    expect(result.every((b) => b.placed)).toBe(true);
  });

  it("fagotage fonctionne en mode colonnes", () => {
    const boxes = Array.from({ length: 5 }, (_, k) => ({
      ...cyl(`rkt-${k}`, 1.5, 0.04),
      poidsKg: 3,
    }));
    const result = packBoxes(boxes, CTN, { mode: "colonnes" });
    expect(result.every((b) => b.placed)).toBe(true);
  });
});

// ─── TEST #9 — packMultiple overflow ───────────────────────────────────────

describe("packMultiple", () => {
  it("#9 overflow : boîtes non placées envoyées dans le conteneur n°2", () => {
    // Container trop court (0.5m) pour 4 boîtes de profondeur 0.4m empilées
    const ctn: ContainerDims = { length: 0.5, width: 0.4, height: 0.4 };
    const boxes = Array.from({ length: 4 }, (_, i) => box(`B-${i}`, 0.4, 0.3, 0.3));
    const result = packMultiple(boxes, ctn);
    expect(result.length).toBeGreaterThanOrEqual(2);
    expect(result[0].some((b) => b.placed)).toBe(true);
    expect(result[1].some((b) => b.placed)).toBe(true);
  });
});

// ─── TEST #10 — produitToBox ────────────────────────────────────────────────

describe("produitToBox", () => {
  it("dimensions réelles quand les 3 champs sont renseignés", () => {
    const result = produitToBox(
      { id: "1", description: "Carton A", dim_l_cm: 60, dim_l2_cm: 40, dim_h_cm: 30 },
      "#f00"
    );
    expect(result).not.toBeNull();
    expect(result!.depth).toBeCloseTo(0.6);
    expect(result!.width).toBeCloseTo(0.4);
    expect(result!.height).toBeCloseTo(0.3);
    expect(result!.color).toBe("#f00");
  });

  // TEST #10 — cbm_carton fallback → cube racine cubique
  it("#10 cbm_carton fallback → cube ∛cbm quand pas de dimensions", () => {
    const result = produitToBox({ id: "2", cbm_carton: 0.048 }, "#0f0");
    expect(result).not.toBeNull();
    const side = Math.cbrt(0.048);
    expect(result!.depth).toBeCloseTo(side);
    expect(result!.width).toBeCloseTo(side);
    expect(result!.height).toBeCloseTo(side);
  });

  it("retourne null si ni cbm ni dimensions", () => {
    expect(produitToBox({ id: "3" }, "#00f")).toBeNull();
  });

  it("retourne null si cbm = 0", () => {
    expect(produitToBox({ id: "4", cbm_carton: 0 }, "#00f")).toBeNull();
  });

  it("dimensions réelles prioritaires sur cbm_carton", () => {
    const result = produitToBox(
      { id: "5", dim_l_cm: 50, dim_l2_cm: 50, dim_h_cm: 50, cbm_carton: 0.001 },
      "#fff"
    );
    expect(result!.depth).toBeCloseTo(0.5);
    expect(result!.height).toBeCloseTo(0.5);
  });

  it("cylindre → updown=true", () => {
    const result = produitToBox(
      { id: "6", dim_l_cm: 100, dim_l2_cm: 5, dim_h_cm: 5, shape: "cylinder" },
      "#f97316"
    );
    expect(result?.updown).toBe(true);
  });

  it("box → updown=false", () => {
    const result = produitToBox(
      { id: "7", dim_l_cm: 60, dim_l2_cm: 40, dim_h_cm: 30, shape: "box" },
      "#3b82f6"
    );
    expect(result?.updown).toBe(false);
  });
});

// ─── fillGaps ───────────────────────────────────────────────────────────────

describe("fillGaps", () => {
  it("retourne [] si remaining est vide", () => {
    expect(fillGaps([], [], CTN)).toEqual([]);
  });

  it("place un carton refusé par threshold=0.80 dans l'espace libre restant", () => {
    // Même setup que le test #8 : tall occupe la moitié de la largeur
    const ctn: ContainerDims = { length: 0.5, width: 1.0, height: 0.9 };
    const tall: PlacedBox = {
      id: "T", label: "T", depth: 0.4, width: 0.5, height: 0.5,
      x: 0.20, y: 0.25, z: 0.25, placed: true, color: "#f00", shape: null,
    };
    const bridge: BoxToPlace = {
      id: "BR", label: "BR", depth: 0.4, width: 1.0, height: 0.2,
      color: "#00f", shape: null,
    };
    const result = fillGaps([tall], [bridge], ctn);
    expect(result[0].placed).toBe(true);
    // Le bridge doit être placé au-dessus de tall (y > 0)
    expect(result[0].y).toBeGreaterThan(0);
  });

  it("placed=false si aucune orientation ne rentre (conteneur plein)", () => {
    // Conteneur 0.3m³ entièrement occupé par une boîte cubique
    const ctn: ContainerDims = { length: 0.3, width: 0.3, height: 0.3 };
    const fullBox: PlacedBox = {
      id: "FULL", label: "FULL", depth: 0.3, width: 0.3, height: 0.3,
      x: 0.15, y: 0.15, z: 0.15, placed: true, color: "#888", shape: null,
    };
    const extra: BoxToPlace = {
      id: "EX", label: "EX", depth: 0.1, width: 0.1, height: 0.1,
      color: "#f00", shape: null,
    };
    const result = fillGaps([fullBox], [extra], ctn);
    // fullBox occupe tout → top = 0.15+0.15+0.01 = 0.31 > container height 0.30
    expect(result[0].placed).toBe(false);
  });
});

// ─── computeCoG ─────────────────────────────────────────────────────────────

describe("computeCoG", () => {
  it("retourne {0,0,0} si aucun carton", () => {
    expect(computeCoG([])).toEqual({ x: 0, y: 0, z: 0 });
  });

  it("CoG centré si poids uniformément répartis", () => {
    const boxes: PlacedBox[] = [
      { id: "A", label: "A", x: 1.0, y: 0.5, z: 0.5, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#f00", shape: null, poidsKg: 10 },
      { id: "B", label: "B", x: 3.0, y: 0.5, z: 0.5, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#0f0", shape: null, poidsKg: 10 },
    ];
    const cog = computeCoG(boxes);
    expect(cog.x).toBeCloseTo(2.0);
    expect(cog.y).toBeCloseTo(0.5);
    expect(cog.z).toBeCloseTo(0.5);
  });

  it("CoG décalé si tout le poids d'un côté", () => {
    const boxes: PlacedBox[] = [
      { id: "H", label: "H", x: 0.5, y: 0.5, z: 1.0, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#f00", shape: null, poidsKg: 100 },
      { id: "L", label: "L", x: 9.5, y: 0.5, z: 1.0, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#0f0", shape: null, poidsKg: 1   },
    ];
    const cog = computeCoG(boxes);
    // CoG massivement tiré vers x=0.5
    expect(cog.x).toBeLessThan(1.0);
  });

  it("cartons sans poidsKg contribuent pour 1 kg chacun (neutre)", () => {
    const boxes: PlacedBox[] = [
      { id: "A", label: "A", x: 0.0, y: 0.5, z: 1.0, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#f00", shape: null }, // poidsKg absent → 1 kg
      { id: "B", label: "B", x: 2.0, y: 0.5, z: 1.0, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#0f0", shape: null }, // poidsKg absent → 1 kg
    ];
    const cog = computeCoG(boxes);
    // CoG.x = (0.0*1 + 2.0*1) / 2 = 1.0
    expect(cog.x).toBeCloseTo(1.0);
  });
});

// ─── computeBalanceScore ────────────────────────────────────────────────────

describe("computeBalanceScore", () => {
  const ctn4: ContainerDims = { length: 4, width: 4, height: 4 };

  it("4 quadrants équilibrés → score=100, ok=true", () => {
    const boxes: PlacedBox[] = [
      { id: "FL", label: "FL", x: 3, y: 0.5, z: 1, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#f00", shape: null, poidsKg: 10 },
      { id: "FR", label: "FR", x: 3, y: 0.5, z: 3, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#0f0", shape: null, poidsKg: 10 },
      { id: "RL", label: "RL", x: 1, y: 0.5, z: 1, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#00f", shape: null, poidsKg: 10 },
      { id: "RR", label: "RR", x: 1, y: 0.5, z: 3, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#ff0", shape: null, poidsKg: 10 },
    ];
    const result = computeBalanceScore(boxes, ctn4);
    expect(result.score).toBe(100);
    expect(result.ok).toBe(true);
  });

  it("tout le poids dans 1 quadrant → score=0, ok=false", () => {
    const boxes: PlacedBox[] = [
      { id: "A", label: "A", x: 3, y: 0.5, z: 1, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#f00", shape: null, poidsKg: 100 },
    ];
    const result = computeBalanceScore(boxes, ctn4);
    expect(result.score).toBe(0);
    expect(result.ok).toBe(false);
  });

  it("quadrant à 31% → ok=false (dépasse seuil 30% SOLAS)", () => {
    // 31 + 23 + 23 + 23 = 100 kg total — quadrant FL à 31%
    const boxes: PlacedBox[] = [
      { id: "FL", label: "FL", x: 3, y: 0.5, z: 1, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#f00", shape: null, poidsKg: 31 },
      { id: "FR", label: "FR", x: 3, y: 0.5, z: 3, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#0f0", shape: null, poidsKg: 23 },
      { id: "RL", label: "RL", x: 1, y: 0.5, z: 1, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#00f", shape: null, poidsKg: 23 },
      { id: "RR", label: "RR", x: 1, y: 0.5, z: 3, depth: 0.2, width: 0.2, height: 0.2, placed: true, color: "#ff0", shape: null, poidsKg: 23 },
    ];
    const result = computeBalanceScore(boxes, ctn4);
    expect(result.ok).toBe(false);
    // frontLeft = 31/100 = 0.31 > 0.30
    expect(result.quadrants.frontLeft).toBeCloseTo(0.31);
  });

  it("aucun carton → quadrants à 0.25, ok=true", () => {
    const result = computeBalanceScore([], ctn4);
    expect(result.quadrants.frontLeft).toBeCloseTo(0.25);
    expect(result.quadrants.rearRight).toBeCloseTo(0.25);
    expect(result.ok).toBe(true);
  });
});

// ─── 🥉 updown — orientation filtrée pour cylindres ──────────────────────────

describe("updown — axe long horizontal (cylindres couchés)", () => {
  /** Cylindre : depth = longueur (L), width = height = diamètre (D) */
  function cyl(id: string, L: number, D: number, updown = true): BoxToPlace {
    return { id, label: id, depth: L, width: D, height: D, color: "#f97316", shape: "cylinder", updown };
  }


  it("optimal : updown=true → height = diamètre (pas la longueur)", () => {
    const result = packBoxes([cyl("CYL2", 1.5, 0.04)], CTN, { mode: "optimal" });
    expect(result[0].placed).toBe(true);
    expect(result[0].height).toBeCloseTo(0.04);
  });

});


// ─── 🥉 stabilityScore — score de stabilité par item (EP method) ─────────────


// ─── 4️⃣ Contact-Point Priority Scoring (Wong 2024) ───────────────────────────
// Critère secondaire après la gravité : maximiser la surface de contact
// (parois conteneur + faces items adjacents) pour minimiser le vide résiduel.


// ─── Priorité formes rondes (sphere/cylinder) — placées après cartons ─────────
// Les sphères et cylindres n'utilisent que ~52 % de leur bounding box.
// Si placées en premier (LVF pur), elles génèrent des EPs inefficaces autour
// de la forme arrondie → les cartons rectangulaires ne peuvent pas s'appuyer dessus.
// Fix : priorité intermédiaire = placées APRÈS les cartons normaux, AVANT les fragiles.



// ─── generateLoadReport ─────────────────────────────────────────────────────

describe("generateLoadReport", () => {
  const ctn: ContainerDims = { length: 2, width: 2, height: 2 };

  // Une boîte placée : cbm=1.0, poids=100 kg
  const oneBox: PlacedBox[] = [{
    id: "A", label: "A", x: 0.5, y: 0.5, z: 0.5, depth: 1.0, width: 1.0, height: 1.0,
    placed: true, color: "#f00", shape: null, cbmCarton: 1.0, poidsKg: 100,
  }];

  it("fillRateVolume = totalCbm / containerVolume", () => {
    const report = generateLoadReport(oneBox, ctn, "optimal", 8.0, 1000);
    expect(report.fillRateVolume).toBeCloseTo(1.0 / 8.0);
  });

  it("fillRateWeight = totalKg / containerMaxKg", () => {
    const report = generateLoadReport(oneBox, ctn, "optimal", 8.0, 1000);
    expect(report.fillRateWeight).toBeCloseTo(100 / 1000);
  });

  it("cogAlert=true si CoG décalé de plus de 20% du centre", () => {
    // Container 10m × 2m × 2m. CoG.x = 0.5 → offset = (0.5-5.0)/10 = -0.45 → |offset| > 0.20
    const ctnLong: ContainerDims = { length: 10, width: 2, height: 2 };
    const boxFar: PlacedBox[] = [{
      id: "B", label: "B", x: 0.5, y: 0.5, z: 1.0, depth: 0.3, width: 0.3, height: 0.3,
      placed: true, color: "#0f0", shape: null, poidsKg: 100,
    }];
    const report = generateLoadReport(boxFar, ctnLong, "optimal", 40.0, 1000);
    expect(report.cogAlert).toBe(true);
  });

  it("overloadRisk=true si poids > 95% du payload", () => {
    const heavyBox: PlacedBox[] = [{
      id: "C", label: "C", x: 0.5, y: 0.5, z: 0.5, depth: 0.3, width: 0.3, height: 0.3,
      placed: true, color: "#00f", shape: null, poidsKg: 960, // > 0.95 × 1000 = 950
    }];
    const report = generateLoadReport(heavyBox, ctn, "optimal", 8.0, 1000);
    expect(report.overloadRisk).toBe(true);
  });

  it("placedCount et totalCount corrects (2 placés + 1 non placé)", () => {
    const mixed: PlacedBox[] = [
      { id: "P1", label: "P1", x: 0.5, y: 0.5, z: 0.5, depth: 0.3, width: 0.3, height: 0.3, placed: true,  color: "#f00", shape: null },
      { id: "P2", label: "P2", x: 1.5, y: 0.5, z: 0.5, depth: 0.3, width: 0.3, height: 0.3, placed: true,  color: "#0f0", shape: null },
      { id: "UN", label: "UN", x: 0,   y: 0,   z: 0,   depth: 0.3, width: 0.3, height: 0.3, placed: false, color: "#00f", shape: null },
    ];
    const report = generateLoadReport(mixed, ctn, "colonnes", 8.0, 1000);
    expect(report.placedCount).toBe(2);
    expect(report.totalCount).toBe(3);
  });
});

// ─── EP Gravity Drop (jerry800416 fix_point) ─────────────────────────────────
// Vérification que les items non-fragiles "tombent" à leur vraie position basse
// quand l'EP a une coordonnée y élevée mais l'espace en dessous est libre.


// ─── Mode strates — regroupement en tiers de hauteur similaire ──────────────
// Inspiré de la décomposition en couches de Wadaboa/3d-bpp.
// Items groupés par hauteur plate ±10 cm, tiers triés par hauteur croissante.

describe("packBoxes — mode strates", () => {
  it("strates: cartons simples tous placés dans un conteneur standard", () => {
    const boxes = Array.from({ length: 4 }, (_, i) => box(`S${i}`, 0.4, 0.3, 0.3));
    const result = packBoxes(boxes, CTN, { mode: "strates" });
    expect(result.every((b) => b.placed)).toBe(true);
  });

  it("strates: items plats avant items hauts (strates croissantes)", () => {
    // Flat height = min(d,w,h) : plate=0.1, haute=0.5
    // Strates tri → plate d'abord → plate.x ≤ haute.x
    const ctn: ContainerDims = { length: 2.0, width: 0.6, height: 2.0 };
    const plate: BoxToPlace = { id: "FL", label: "FL", depth: 0.5, width: 0.4, height: 0.1, color: "#f00", shape: null };
    const haute: BoxToPlace = { id: "HA", label: "HA", depth: 0.5, width: 0.4, height: 0.5, color: "#0f0", shape: null };
    const result = packBoxes([haute, plate], ctn, { mode: "strates" });
    expect(result.find((b) => b.id === "FL")!.placed).toBe(true);
    expect(result.find((b) => b.id === "HA")!.placed).toBe(true);
    // La plaque est dans le premier tier → X plus faible ou égal
    expect(result.find((b) => b.id === "FL")!.x)
      .toBeLessThanOrEqual(result.find((b) => b.id === "HA")!.x + 0.01);
  });

  it("strates: fragile placé après tous les tiers normaux", () => {
    const ctn: ContainerDims = { length: 1.5, width: 0.6, height: 2.0 };
    const normal:  BoxToPlace = { id: "N", label: "N", depth: 0.4, width: 0.4, height: 0.3, color: "#06f", shape: null, fragile: false };
    const fragile: BoxToPlace = { id: "F", label: "F", depth: 0.4, width: 0.4, height: 0.3, color: "#ff0", shape: null, fragile: true  };
    const result = packBoxes([fragile, normal], ctn, { mode: "strates" });
    expect(result.every((b) => b.placed)).toBe(true);
    // Fragile doit avoir y ≥ normal (placé au-dessus)
    const rN = result.find((b) => b.id === "N")!;
    const rF = result.find((b) => b.id === "F")!;
    expect(rF.y).toBeGreaterThanOrEqual(rN.y - 0.01);
  });
});

// ─── Mode max — multi-pass EP (optimisation 1 conteneur) ────────────────────
// Teste les 5 ordres de tri et retourne le meilleur résultat.


// ─── stackable=false + maxStackWeightKg — contraintes d'empilement ──────────

describe("contraintes d'empilement — stackable et maxStackWeightKg", () => {
  const ctn: ContainerDims = { length: 1.2, width: 0.8, height: 1.0 };

  // ── stackable ────────────────────────────────────────────────────────────────

  it("optimal: rien ne se pose sur un item stackable=false", () => {
    const base: BoxToPlace = { id: "B", label: "B", depth: 1.0, width: 0.7, height: 0.3, color: "#f00", shape: null, stackable: false };
    const top:  BoxToPlace = { id: "T", label: "T", depth: 0.5, width: 0.5, height: 0.3, color: "#0f0", shape: null };
    const result = packBoxes([base, top], ctn, { mode: "optimal" });
    const rB = result.find((b) => b.id === "B")!;
    const rT = result.find((b) => b.id === "T")!;
    expect(rB.placed).toBe(true);
    // T ne doit pas être posé sur B (centre Y de T > base Y de B + hauteur B)
    if (rT.placed) {
      const topOfBase = rB.y + rB.height / 2;
      expect(rT.y - rT.height / 2).not.toBeCloseTo(topOfBase, 1);
    }
  });


  it("optimal: item stackable=false peut quand même être posé au sol", () => {
    const ns: BoxToPlace = { id: "NS", label: "NS", depth: 0.4, width: 0.4, height: 0.3, color: "#f00", shape: null, stackable: false };
    const result = packBoxes([ns], ctn, { mode: "optimal" });
    expect(result.find((b) => b.id === "NS")!.placed).toBe(true);
    expect(result.find((b) => b.id === "NS")!.y).toBeCloseTo(0.15, 2);
  });

  it("pack: stackable=false → nY=1, pas de couche au-dessus dans le bloc", () => {
    // 6 items non-empilables identiques → pack doit les mettre en 1 seule couche Y
    const items = Array.from({ length: 6 }, (_, i): BoxToPlace => ({
      id: `P-${i}`, label: `P-${i}`, depth: 0.3, width: 0.2, height: 0.2,
      color: "#06f", shape: null, stackable: false,
    }));
    const result = packBoxes(items, ctn, { mode: "pack" });
    const placed = result.filter((b) => b.placed);
    // Tous les items doivent être à la même hauteur Y (une seule couche)
    const ys = placed.map((b) => b.y);
    const yMin = Math.min(...ys), yMax = Math.max(...ys);
    expect(yMax - yMin).toBeCloseTo(0, 1);  // même Y → une seule couche
  });

  // ── maxStackWeightKg ────────────────────────────────────────────────────────

  it("optimal: maxStackWeightKg respecté — item trop lourd refusé sur le supporteur", () => {
    // Base fragile : supporte max 5 kg. Item lourd 10 kg posé dessus → refusé
    const light: BoxToPlace = { id: "L", label: "L", depth: 1.0, width: 0.7, height: 0.3, color: "#f00", shape: null, maxStackWeightKg: 5, poidsKg: 1 };
    const heavy: BoxToPlace = { id: "H", label: "H", depth: 0.5, width: 0.5, height: 0.3, color: "#00f", shape: null, poidsKg: 10 };
    const result = packBoxes([light, heavy], ctn, { mode: "optimal" });
    const rL = result.find((b) => b.id === "L")!;
    const rH = result.find((b) => b.id === "H")!;
    expect(rL.placed).toBe(true);
    if (rH.placed) {
      // H ne doit pas être directement au-dessus de L
      const topOfL = rL.y + rL.height / 2;
      const baseOfH = rH.y - rH.height / 2;
      expect(baseOfH).not.toBeCloseTo(topOfL, 1);
    }
  });


  it("optimal: maxStackWeightKg non violé si poids cumulé reste sous la limite", () => {
    // Base supporte max 15 kg. Deux items de 5 kg = 10 kg total → autorisé
    const base:  BoxToPlace = { id: "B",  label: "B",  depth: 1.0, width: 0.7, height: 0.3, color: "#f00", shape: null, maxStackWeightKg: 15, poidsKg: 2 };
    const item1: BoxToPlace = { id: "I1", label: "I1", depth: 0.4, width: 0.3, height: 0.2, color: "#0f0", shape: null, poidsKg: 5 };
    const item2: BoxToPlace = { id: "I2", label: "I2", depth: 0.4, width: 0.3, height: 0.2, color: "#00f", shape: null, poidsKg: 5 };
    const result = packBoxes([base, item1, item2], ctn, { mode: "optimal" });
    // Les 3 items doivent être placés (poids cumulé = 10 kg < 15 kg max)
    expect(result.every((b) => b.placed)).toBe(true);
  });
});
