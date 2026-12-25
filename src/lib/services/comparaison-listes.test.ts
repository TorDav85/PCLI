import { describe, expect, it } from 'vitest';
import { comparerProduits } from './comparaison-listes';
import type { Produit } from '../stores/produits.store';

function produit(ref: string, pa_devise: number, devise = 'EUR'): Produit {
  return { id: ref, ordre: 1, ref, description: ref, devise, pa_devise, marge: null,
    qte_carton: null, qte_unite_ctn: null, cbm_carton: null, poids_brut_kg: null,
    dim_l_cm: null, dim_l2_cm: null, dim_h_cm: null, moq: null, notes: '',
    shape: null, gout: null, taille: null, hs_code: null, fragile: false };
}

describe('comparerProduits', () => {
  it('identifie les ajouts, retraits et variations par référence normalisée', () => {
    const lignes = comparerProduits([produit(' a ', 10), produit('B', 5)], [produit('A', 12), produit('C', 4)]);
    expect(lignes.map(l => l.statut)).toEqual(['modifie', 'retire', 'ajoute']);
    expect(lignes[0].variation).toBe(20);
  });
  it('signale les références répétées sans apparier arbitrairement', () => {
    const [ligne] = comparerProduits([produit('A', 1), produit('a', 2)], [produit('A', 3)]);
    expect(ligne.statut).toBe('ambigu');
    expect(ligne.variation).toBeNull();
  });
  it('ne calcule pas de variation entre devises ou depuis un prix nul', () => {
    const lignes = comparerProduits([produit('A', 2), produit('B', 0)], [produit('A', 2, 'USD'), produit('B', 3)]);
    expect(lignes.map(l => l.variation)).toEqual([null, null]);
    expect(lignes.map(l => l.statut)).toEqual(['modifie', 'modifie']);
  });
  it('ignore les références vides et conserve les prix identiques', () => {
    const lignes = comparerProduits([produit('', 1), produit('A', 2)], [produit('A', 2)]);
    expect(lignes).toHaveLength(1);
    expect(lignes[0].statut).toBe('identique');
  });
});
