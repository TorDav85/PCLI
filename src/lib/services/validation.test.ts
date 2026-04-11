import { describe, it, expect } from "vitest";
import { validerProduit } from "./validation";

describe("validerProduit — pa_devise", () => {
  it("pa=0 → avertissement", () => {
    const errs = validerProduit({ pa_devise: 0 });
    expect(errs).toHaveLength(1);
    expect(errs[0].champ).toBe("pa_devise");
    expect(errs[0].niveau).toBe("avertissement");
  });

  it("pa>0 → ok", () => {
    expect(validerProduit({ pa_devise: 12.5 })).toHaveLength(0);
  });

  it("pa<0 → erreur", () => {
    const errs = validerProduit({ pa_devise: -1 });
    expect(errs).toHaveLength(1);
    expect(errs[0].niveau).toBe("erreur");
  });

  it("pa=undefined → ok (ignoré)", () => {
    expect(validerProduit({})).toHaveLength(0);
  });
});

describe("validerProduit — cbm_carton", () => {
  it("cbm=0 → avertissement", () => {
    const errs = validerProduit({ cbm_carton: 0 });
    expect(errs).toHaveLength(1);
    expect(errs[0].niveau).toBe("avertissement");
  });

  it("cbm>0 → ok", () => {
    expect(validerProduit({ cbm_carton: 0.048 })).toHaveLength(0);
  });

  it("cbm<0 → erreur", () => {
    const errs = validerProduit({ cbm_carton: -0.1 });
    expect(errs).toHaveLength(1);
    expect(errs[0].niveau).toBe("erreur");
  });

  it("cbm=null → ok (ignoré)", () => {
    expect(validerProduit({ cbm_carton: null })).toHaveLength(0);
  });
});

describe("validerProduit — poids_brut_kg", () => {
  it("poids<0 → erreur", () => {
    const errs = validerProduit({ poids_brut_kg: -5 });
    expect(errs).toHaveLength(1);
    expect(errs[0].niveau).toBe("erreur");
  });

  it("poids=0 → ok (pas encore pesé)", () => {
    expect(validerProduit({ poids_brut_kg: 0 })).toHaveLength(0);
  });

  it("poids>0 → ok", () => {
    expect(validerProduit({ poids_brut_kg: 8.2 })).toHaveLength(0);
  });
});

describe("validerProduit — qte_carton", () => {
  it("qte=0 → erreur", () => {
    const errs = validerProduit({ qte_carton: 0 });
    expect(errs).toHaveLength(1);
    expect(errs[0].niveau).toBe("erreur");
  });

  it("qte<0 → erreur", () => {
    const errs = validerProduit({ qte_carton: -2 });
    expect(errs).toHaveLength(1);
    expect(errs[0].niveau).toBe("erreur");
  });

  it("qte>0 → ok", () => {
    expect(validerProduit({ qte_carton: 12 })).toHaveLength(0);
  });

  it("qte=null → ok (ignoré)", () => {
    expect(validerProduit({ qte_carton: null })).toHaveLength(0);
  });
});

describe("validerProduit — marge", () => {
  it("marge=95 → avertissement", () => {
    const errs = validerProduit({ marge: 95 });
    expect(errs).toHaveLength(1);
    expect(errs[0].niveau).toBe("avertissement");
  });

  it("marge=94.9 → ok", () => {
    expect(validerProduit({ marge: 94.9 })).toHaveLength(0);
  });

  it("marge=100 → erreur", () => {
    const errs = validerProduit({ marge: 100 });
    expect(errs).toHaveLength(1);
    expect(errs[0].niveau).toBe("erreur");
  });

  it("marge<0 → erreur", () => {
    const errs = validerProduit({ marge: -10 });
    expect(errs).toHaveLength(1);
    expect(errs[0].niveau).toBe("erreur");
  });

  it("marge=null → ok (ignoré)", () => {
    expect(validerProduit({ marge: null })).toHaveLength(0);
  });
});

describe("validerProduit — cas composés", () => {
  it("produit valide complet → tableau vide", () => {
    expect(validerProduit({
      pa_devise: 15,
      cbm_carton: 0.048,
      poids_brut_kg: 8.2,
      qte_carton: 12,
      marge: 45,
    })).toHaveLength(0);
  });

  it("pa<0 + qte=0 → 2 erreurs indépendantes", () => {
    const errs = validerProduit({ pa_devise: -5, qte_carton: 0 });
    expect(errs).toHaveLength(2);
    expect(errs.some(e => e.champ === "pa_devise")).toBe(true);
    expect(errs.some(e => e.champ === "qte_carton")).toBe(true);
  });
});
