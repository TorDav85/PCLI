import { describe, it, expect } from "vitest";
import {
  arrondi2,
  convertirEnEur,
  prixCibleDepuisMargeVente,
  prixCibleDepuisMargeAchat,
  margeSurVente,
  margeSurAchat,
  appliquerMargeGlobale,
  ageTrauxHeures,
  tauxPerime,
} from "./pricing";

describe("arrondi2", () => {
  it("arrondit à 2 décimales", () => {
    expect(arrondi2(1.005)).toBe(1.01);
    expect(arrondi2(1.004)).toBe(1.0);
    expect(arrondi2(12.345)).toBe(12.35);
  });

  it("gère les entiers", () => {
    expect(arrondi2(10)).toBe(10);
  });
});

describe("convertirEnEur", () => {
  const taux = { CNY: 7.24, USD: 1.08 };

  it("convertit CNY → EUR", () => {
    expect(convertirEnEur(72.4, "CNY", taux)).toBe(10);
  });

  it("EUR reste EUR", () => {
    expect(convertirEnEur(10, "EUR", taux)).toBe(10);
  });

  it("convertit USD → EUR", () => {
    expect(convertirEnEur(10.8, "USD", taux)).toBe(10);
  });

  it("lève une erreur si taux = 0", () => {
    expect(() => convertirEnEur(10, "CNY", { CNY: 0 })).toThrow();
  });

  it("lève une erreur si devise inconnue", () => {
    expect(() => convertirEnEur(10, "XYZ", taux)).toThrow();
  });
});

describe("prixCibleDepuisMargeVente", () => {
  it("calcule PA / (1 - marge%)", () => {
    // PA=10, marge=20% → PV = 10 / 0.8 = 12.5
    expect(prixCibleDepuisMargeVente(10, 20)).toBe(12.5);
  });

  it("marge 0% → retourne PA", () => {
    expect(prixCibleDepuisMargeVente(10, 0)).toBe(10);
  });

  it("lève une erreur si marge >= 100%", () => {
    expect(() => prixCibleDepuisMargeVente(10, 100)).toThrow();
  });

  it("lève une erreur si marge négative", () => {
    expect(() => prixCibleDepuisMargeVente(10, -5)).toThrow();
  });
});

describe("prixCibleDepuisMargeAchat", () => {
  it("calcule PA × (1 + marge%)", () => {
    // PA=10, marge=20% → PV = 10 * 1.2 = 12
    expect(prixCibleDepuisMargeAchat(10, 20)).toBe(12);
  });

  it("marge 0% → retourne PA", () => {
    expect(prixCibleDepuisMargeAchat(10, 0)).toBe(10);
  });
});

describe("margeSurVente", () => {
  it("calcule (PV - PA) / PV × 100", () => {
    // PA=10, PV=12.5 → marge = 2.5/12.5 = 20%
    expect(margeSurVente(10, 12.5)).toBe(20);
  });

  it("lève une erreur si PV = 0", () => {
    expect(() => margeSurVente(10, 0)).toThrow();
  });
});

describe("margeSurAchat", () => {
  it("calcule (PV - PA) / PA × 100", () => {
    // PA=10, PV=12 → marge = 2/10 = 20%
    expect(margeSurAchat(10, 12)).toBe(20);
  });

  it("lève une erreur si PA = 0", () => {
    expect(() => margeSurAchat(0, 12)).toThrow();
  });
});

describe("appliquerMargeGlobale", () => {
  const taux = { CNY: 7.24, USD: 1.08 };

  it("convertit et applique la marge PV", () => {
    const pa = 72.4; // CNY → 10 EUR, marge 20% PV → 12.5 EUR
    expect(appliquerMargeGlobale(pa, "CNY", taux, 20, "vente")).toBe(12.5);
  });

  it("convertit et applique la marge PA", () => {
    const pa = 72.4; // CNY → 10 EUR, marge 20% PA → 12 EUR
    expect(appliquerMargeGlobale(pa, "CNY", taux, 20, "achat")).toBe(12);
  });
});

describe("ageTrauxHeures", () => {
  it("retourne un nombre positif pour une date passée", () => {
    const hier = new Date(Date.now() - 3_600_000).toISOString();
    expect(ageTrauxHeures(hier)).toBeGreaterThan(0.9);
    expect(ageTrauxHeures(hier)).toBeLessThan(1.1);
  });

  it("lève une erreur pour un horodatage invalide", () => {
    expect(() => ageTrauxHeures("not-a-date")).toThrow();
  });
});

describe("tauxPerime", () => {
  it("retourne true si taux > 48h", () => {
    const vieux = new Date(Date.now() - 50 * 3_600_000).toISOString();
    expect(tauxPerime(vieux, 48)).toBe(true);
  });

  it("retourne false si taux < 48h", () => {
    const recent = new Date(Date.now() - 2 * 3_600_000).toISOString();
    expect(tauxPerime(recent, 48)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Cas limites supplémentaires
// ---------------------------------------------------------------------------

describe("arrondi2 — cas limites", () => {
  it("gère 0", () => expect(arrondi2(0)).toBe(0));
  it("gère les négatifs", () => expect(arrondi2(-1.005)).toBe(-1));
  it("gère les très grands nombres", () => expect(arrondi2(999999.999)).toBe(1000000));
  it("NaN → NaN (stable)", () => expect(arrondi2(NaN)).toBeNaN());
});

describe("convertirEnEur — cas limites", () => {
  const taux = { CNY: 7.24, USD: 1.08 };
  it("montant 0 → 0", () => expect(convertirEnEur(0, "CNY", taux)).toBe(0));
  it("montant négatif reste négatif", () => {
    expect(convertirEnEur(-72.4, "CNY", taux)).toBe(-10);
  });
});

describe("prixCibleDepuisMargeVente — cas limites", () => {
  it("marge très proche de 100% → prix très élevé", () => {
    expect(prixCibleDepuisMargeVente(10, 99)).toBeGreaterThan(900);
  });
  it("lève une erreur si marge = 99.9999... arrondie à 100", () => {
    expect(() => prixCibleDepuisMargeVente(10, 100)).toThrow();
  });
});

describe("margeSurVente — cas limites", () => {
  it("PV < PA → marge négative", () => {
    // Vendre à perte : PA=12, PV=10 → marge = -2/10 = -20%
    expect(margeSurVente(12, 10)).toBeCloseTo(-20);
  });
  it("PA=0 → 100% (marge sur rien)", () => {
    expect(margeSurVente(0, 10)).toBe(100);
  });
});
