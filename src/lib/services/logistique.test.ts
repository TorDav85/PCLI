import { describe, it, expect } from "vitest";
import {
  cbmCarton,
  cbmTotal,
  nbCartons,
  poidsTotal,
  poidsVolumetrique,
  tauxRemplissage,
  couleurRemplissage,
  nbConteneurs,
  recapLogistique,
  conteneurOptimal,
  CONTENEURS,
} from "./logistique";

describe("cbmCarton", () => {
  it("calcule L×l×H en m³ depuis cm", () => {
    // 60cm × 40cm × 20cm = 0.048 m³
    expect(cbmCarton({ L: 60, l: 40, H: 20 })).toBeCloseTo(0.048);
  });

  it("lève une erreur si dimension = 0", () => {
    expect(() => cbmCarton({ L: 0, l: 40, H: 20 })).toThrow();
  });

  it("lève une erreur si dimension négative", () => {
    expect(() => cbmCarton({ L: -10, l: 40, H: 20 })).toThrow();
  });
});

describe("cbmTotal", () => {
  it("multiplie CBM unitaire par qté cartons", () => {
    expect(cbmTotal(0.048, 100)).toBeCloseTo(4.8);
  });

  it("qté 0 → 0", () => {
    expect(cbmTotal(0.048, 0)).toBe(0);
  });

  it("lève une erreur si qté négative", () => {
    expect(() => cbmTotal(0.048, -1)).toThrow();
  });
});

describe("nbCartons", () => {
  it("arrondit au plafond", () => {
    // 101 articles, 4 pcs/ctn → 26 cartons (not 25.25)
    expect(nbCartons(101, 4)).toBe(26);
    expect(nbCartons(100, 4)).toBe(25);
  });

  it("lève une erreur si pcs = 0", () => {
    expect(() => nbCartons(100, 0)).toThrow();
  });
});

describe("poidsTotal", () => {
  it("poids × nb cartons", () => {
    expect(poidsTotal(8.2, 25)).toBeCloseTo(205);
  });
});

describe("poidsVolumetrique", () => {
  it("CBM × 167", () => {
    expect(poidsVolumetrique(1)).toBe(167);
    expect(poidsVolumetrique(4.8)).toBeCloseTo(801.6);
  });
});

describe("tauxRemplissage", () => {
  it("calcule le % sur 40HC (76 m³)", () => {
    // 38 m³ sur 76 m³ = 50%
    expect(tauxRemplissage(38, "40HC")).toBe(50);
  });

  it("lève une erreur pour conteneur inconnu", () => {
    expect(() => tauxRemplissage(10, "99GP")).toThrow();
  });
});

describe("couleurRemplissage", () => {
  it("vert < 80%", () => expect(couleurRemplissage(70)).toBe("vert"));
  it("orange 80–95%", () => expect(couleurRemplissage(85)).toBe("orange"));
  it("rouge > 95%", () => expect(couleurRemplissage(96)).toBe("rouge"));
  it("vert à 0%", () => expect(couleurRemplissage(0)).toBe("vert"));
  it("orange à 80%", () => expect(couleurRemplissage(80)).toBe("orange"));
  it("rouge à 100%", () => expect(couleurRemplissage(100)).toBe("rouge"));
});

describe("nbConteneurs", () => {
  it("arrondit au plafond", () => {
    // 80 m³ / 76 m³ = 1.05 → 2 conteneurs
    expect(nbConteneurs(80, "40HC")).toBe(2);
    expect(nbConteneurs(76, "40HC")).toBe(1);
  });
});

describe("CONTENEURS", () => {
  it("contient 20GP/40GP/40HC/45HC", () => {
    expect(CONTENEURS["20GP"]).toBeDefined();
    expect(CONTENEURS["40GP"]).toBeDefined();
    expect(CONTENEURS["40HC"]).toBeDefined();
    expect(CONTENEURS["45HC"]).toBeDefined();
  });

  it("40HC a 76 m³", () => {
    expect(CONTENEURS["40HC"].volume_m3).toBe(76);
  });
});

describe("conteneurOptimal", () => {
  it("cbm=10, poids=5000 → 20GP, contraintePoids=false", () => {
    const r = conteneurOptimal(10, 5000);
    expect(r.conteneur?.code).toBe("20GP");
    expect(r.contraintePoids).toBe(false);
    expect(r.depassementKg).toBe(0);
  });

  it("cbm=35, poids=5000 → 40GP, contraintePoids=false", () => {
    // 20GP = 33.1 m³ (insuffisant), 40GP = 67.5 m³ → sélectionné
    const r = conteneurOptimal(35, 5000);
    expect(r.conteneur?.code).toBe("40GP");
    expect(r.contraintePoids).toBe(false);
  });

  it("cbm=10, poids=26500 → 40GP sélectionné, contraintePoids=true, depassementKg=500", () => {
    // 20GP charge_max=26000, dépassement=500 → monte sur 40GP
    const r = conteneurOptimal(10, 26500);
    expect(r.conteneur?.code).toBe("40GP");
    expect(r.contraintePoids).toBe(true);
    expect(r.depassementKg).toBe(500);
  });

  it("cbm=100, poids=5000 → conteneur=null (dépasse 45HC)", () => {
    const r = conteneurOptimal(100, 5000);
    expect(r.conteneur).toBeNull();
    expect(r.contraintePoids).toBe(false);
  });

  it("cbm=35, poids=30000 → contraintePoids=true, depassementKg=3300 (aucun conteneur assez lourd)", () => {
    // parVolume = 40GP (67.5 >= 35) ; charge_max=26700, dépassement=3300
    // 40HC=26460 et 45HC=27600 insuffisants → retourne 40GP
    const r = conteneurOptimal(35, 30000);
    expect(r.contraintePoids).toBe(true);
    expect(r.depassementKg).toBe(3300);
  });

  it("cbm=68, poids=26460 → 40HC exact, contraintePoids=false", () => {
    // 40HC volume=76 m³ (>=68), charge_max=26460 → pas de dépassement
    const r = conteneurOptimal(68, 26460);
    expect(r.conteneur?.code).toBe("40HC");
    expect(r.contraintePoids).toBe(false);
    expect(r.depassementKg).toBe(0);
  });

  it("cbm=10, poids=0 → 20GP, contraintePoids=false", () => {
    const r = conteneurOptimal(10, 0);
    expect(r.conteneur?.code).toBe("20GP");
    expect(r.contraintePoids).toBe(false);
    expect(r.depassementKg).toBe(0);
  });
});

describe("recapLogistique", () => {
  it("calcule un récap complet", () => {
    const recap = recapLogistique(
      { L: 60, l: 40, H: 20 }, // 0.048 m³/ctn
      400, // 400 articles
      4,   // 4 pcs/ctn → 100 cartons
      8.2, // kg/ctn
      "40HC"
    );

    expect(recap.nb_cartons).toBe(100);
    expect(recap.cbm_total).toBeCloseTo(4.8);
    expect(recap.poids_total_kg).toBeCloseTo(820);
    expect(recap.taux_remplissage_pct).toBeCloseTo(6.3); // 4.8/76 ≈ 6.32%
    expect(recap.couleur).toBe("vert");
    expect(recap.nb_conteneurs).toBe(1);
  });
});
