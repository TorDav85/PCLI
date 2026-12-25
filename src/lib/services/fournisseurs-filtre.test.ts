import { describe, expect, it } from 'vitest';
import { filtrerFournisseurs, type FiltresFournisseurs } from './fournisseurs-filtre';
import type { Fournisseur } from '../stores/fournisseurs.store';

function fournisseur(id: string, nom: string, extra: Partial<Fournisseur> = {}): Fournisseur {
  return { id, ref: id, nom, pays: 'CN', ville: 'Shanghai', province: '', categorie: 'boissons',
    specialite: '', incoterms: 'FOB', conditions_paiement: 'TT_30_70', delai_production_jours: null,
    note: null, contacts: [], produits: [], notes: '', created_at: '2025-01-01', updated_at: '2025-01-01', ...extra };
}
const filtres: FiltresFournisseurs = { recherche: '', pays: '', categorie: '', noteMin: 0, tri: 'nom' };

describe('filtrerFournisseurs', () => {
  it('recherche sans tenir compte des accents dans les contacts et le catalogue', () => {
    const a = fournisseur('a', 'Alfa', { contacts: [{ id: 'c', nom: 'Élodie', role: '', email: '', tel: '', wechat: '' }] });
    const b = fournisseur('b', 'Beta', { produits: [{ id: 'p', fournisseur_id: 'b', ref: 'P1',
      nom: 'Thé vert', description: '', photo: null, pa: null, devise: 'CNY', moq: null,
      dim_l_cm: null, dim_l2_cm: null, dim_h_cm: null, poids_brut_kg: null, cbm_carton: null,
      notes: '', created_at: '', updated_at: '' }] });
    expect(filtrerFournisseurs([a, b], { ...filtres, recherche: ' elodie ' }).map(f => f.id)).toEqual(['a']);
    expect(filtrerFournisseurs([a, b], { ...filtres, recherche: 'the vert' }).map(f => f.id)).toEqual(['b']);
  });
  it('combine pays, catégorie et note minimale', () => {
    const list = [fournisseur('a', 'Alfa', { note: 4 }), fournisseur('b', 'Beta', { note: 3 }),
      fournisseur('c', 'Gamma', { note: 5, pays: 'FR' })];
    expect(filtrerFournisseurs(list, { ...filtres, pays: 'CN', categorie: 'boissons', noteMin: 4 }).map(f => f.id)).toEqual(['a']);
  });
  it('applique le thème et trie sans modifier la source', () => {
    const list = [fournisseur('b', 'Beta', { note: 3 }), fournisseur('a', 'Alfa', { note: 5 }),
      fournisseur('c', 'Gamma', { categorie: 'autre' })];
    const result = filtrerFournisseurs(list, { ...filtres, categoriesTheme: ['boissons'], tri: 'note' });
    expect(result.map(f => f.id)).toEqual(['a', 'b']);
    expect(list.map(f => f.id)).toEqual(['b', 'a', 'c']);
  });
});
