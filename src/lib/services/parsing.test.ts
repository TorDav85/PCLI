import { describe, it, expect } from "vitest";
import { detecterMapping, parserLignes } from "./parsing";

// ---------------------------------------------------------------------------
// detecterMapping
// ---------------------------------------------------------------------------

describe("detecterMapping — cas standard", () => {
  it("détecte les colonnes clés d'un en-tête typique", () => {
    const headers = ["REF", "Description", "QTY/CTN", "PRICE RMB", "CBM", "KG"];
    const { mapping, confiance_pct } = detecterMapping(headers);
    expect(mapping.ref).toBe(0);
    expect(mapping.description).toBe(1);
    expect(mapping.qty).toBe(2);
    expect(mapping.prix).toBe(3);
    expect(mapping.cbm).toBe(4);
    expect(mapping.poids).toBe(5);
    expect(confiance_pct).toBeGreaterThanOrEqual(60);
  });

  it("est insensible à la casse et aux accents", () => {
    const headers = ["Référence", "Désignation", "Quantité/carton", "Prix unitaire"];
    const { mapping } = detecterMapping(headers);
    expect(mapping.ref).toBe(0);
    expect(mapping.description).toBe(1);
    expect(mapping.qty).toBe(2);
    expect(mapping.prix).toBe(3);
  });

  it("retourne confiance_pct=0 pour un en-tête vide", () => {
    const { confiance_pct } = detecterMapping([]);
    expect(confiance_pct).toBe(0);
  });

  it("retourne confiance_pct=0 pour des colonnes inconnues", () => {
    const headers = ["Column1", "Column2", "Column3"];
    const { mapping, confiance_pct } = detecterMapping(headers);
    expect(Object.keys(mapping)).toHaveLength(0);
    expect(confiance_pct).toBe(0);
  });
});

describe("detecterMapping — ANTI_KEYWORDS", () => {
  it("exclut 'TT QTY' de la colonne qty", () => {
    const headers = ["REF", "Description", "TT QTY", "PCS/CTN", "PRICE"];
    const { mapping } = detecterMapping(headers);
    // PCS/CTN doit être pris pour qty, pas TT QTY
    expect(mapping.qty).toBe(3);
    expect(mapping.qty).not.toBe(2);
  });

  it("exclut 'TOTAL AMOUNT' de la colonne prix", () => {
    const headers = ["REF", "UNIT PRICE", "TOTAL AMOUNT"];
    const { mapping } = detecterMapping(headers);
    expect(mapping.prix).toBe(1);
    expect(mapping.prix).not.toBe(2);
  });

  it("exclut une colonne contenant 'PACK' de la colonne prix", () => {
    const headers = ["REF", "1 CAN PACK PRICE", "UNIT PRICE"];
    const { mapping } = detecterMapping(headers);
    expect(mapping.prix).toBe(2);
    expect(mapping.prix).not.toBe(1);
  });
});

// ---------------------------------------------------------------------------
// parserLignes
// ---------------------------------------------------------------------------

describe("parserLignes — cas standard", () => {
  const mapping = { ref: 0, description: 1, prix: 2 };

  it("parse les lignes valides", () => {
    const rows: (string | number | null)[][] = [
      ["REF-001", "Produit A", 12.5],
      ["REF-002", "Produit B", 8.0],
    ];
    const { produits, ignorees } = parserLignes(rows, mapping);
    expect(produits).toHaveLength(2);
    expect(ignorees).toHaveLength(0);
    expect(produits[0].ref).toBe("REF-001");
    expect(produits[0].description).toBe("Produit A");
    expect(produits[0].prix).toBe(12.5);
  });

  it("ignore les lignes vides", () => {
    const rows: (string | number | null)[][] = [
      ["REF-001", "Produit A", 12.5],
      [null, null, null],
    ];
    const { produits, ignorees } = parserLignes(rows, mapping);
    expect(produits).toHaveLength(1);
    expect(ignorees).toHaveLength(1);
    expect(ignorees[0].raison).toBe("Ligne vide");
  });

  it("ignore les lignes sans description", () => {
    const rows: (string | number | null)[][] = [
      ["REF-001", "", 12.5],
    ];
    const { produits, ignorees } = parserLignes(rows, mapping);
    expect(produits).toHaveLength(0);
    expect(ignorees[0].raison).toBe("Description manquante");
  });

  it("ignore les lignes de sous-total", () => {
    const rows: (string | number | null)[][] = [
      ["", "Total général", 100],
      ["", "SUBTOTAL", 200],
      ["", "Sous-total section 1", 50],
    ];
    const { produits, ignorees } = parserLignes(rows, mapping);
    expect(produits).toHaveLength(0);
    expect(ignorees).toHaveLength(3);
    ignorees.forEach((l) => expect(l.raison).toBe("Sous-total détecté"));
  });

  it("parse sans erreur un tableau vide", () => {
    const { produits, ignorees } = parserLignes([], mapping);
    expect(produits).toHaveLength(0);
    expect(ignorees).toHaveLength(0);
  });

  it("gère les valeurs null dans les colonnes optionnelles", () => {
    const rows: (string | number | null)[][] = [
      ["REF-001", "Produit A", null],
    ];
    const { produits } = parserLignes(rows, mapping);
    expect(produits[0].prix).toBeNull();
  });
});
