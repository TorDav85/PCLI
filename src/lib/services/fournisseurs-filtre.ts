import type { CategorieMetier, Fournisseur } from '../stores/fournisseurs.store';

export interface FiltresFournisseurs {
  recherche: string;
  pays: string;
  categorie: CategorieMetier | '';
  categoriesTheme?: CategorieMetier[];
  noteMin: number;
  tri: 'nom' | 'note' | 'date';
}

function normaliser(texte: string): string {
  return texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').trim();
}

/** Filtre et trie sans modifier le catalogue original. */
export function filtrerFournisseurs(
  fournisseurs: Fournisseur[], filtres: FiltresFournisseurs,
): Fournisseur[] {
  const recherche = normaliser(filtres.recherche);
  return fournisseurs.filter(f => {
    if (filtres.pays && f.pays !== filtres.pays) return false;
    if (filtres.categorie && f.categorie !== filtres.categorie) return false;
    if (!filtres.categorie && filtres.categoriesTheme && !filtres.categoriesTheme.includes(f.categorie)) return false;
    if (filtres.noteMin > 0 && (f.note ?? 0) < filtres.noteMin) return false;
    if (!recherche) return true;
    const champs = [f.nom, f.ref, f.ville, f.province, f.pays, f.specialite,
      ...f.contacts.map(c => c.nom), ...f.produits.flatMap(p => [p.ref, p.nom, p.description])];
    return champs.some(champ => normaliser(champ).includes(recherche));
  }).sort((a, b) => {
    if (filtres.tri === 'nom') return a.nom.localeCompare(b.nom, 'fr');
    if (filtres.tri === 'note') return (b.note ?? 0) - (a.note ?? 0) || a.nom.localeCompare(b.nom, 'fr');
    return b.updated_at.localeCompare(a.updated_at);
  });
}
