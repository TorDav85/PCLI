import type { Produit } from '../stores/produits.store';

export type StatutComparaison = 'ajoute' | 'retire' | 'modifie' | 'identique' | 'ambigu';

export interface LigneComparaison {
  ref: string;
  description: string;
  avant: Produit | null;
  apres: Produit | null;
  statut: StatutComparaison;
  variation: number | null;
}

/** Compare les prix par référence. Une référence répétée ne peut pas être appariée. */
export function comparerProduits(avant: Produit[], apres: Produit[]): LigneComparaison[] {
  const index = (produits: Produit[]) => {
    const groupes = new Map<string, Produit[]>();
    for (const produit of produits) {
      const cle = produit.ref.trim().toLocaleUpperCase('fr');
      if (!cle) continue;
      groupes.set(cle, [...(groupes.get(cle) ?? []), produit]);
    }
    return groupes;
  };
  const a = index(avant);
  const b = index(apres);
  const refs = new Set([...a.keys(), ...b.keys()]);
  return [...refs].sort((x, y) => x.localeCompare(y, 'fr')).map((cle) => {
    const gauche = a.get(cle) ?? [];
    const droite = b.get(cle) ?? [];
    const ancien = gauche[0] ?? null;
    const nouveau = droite[0] ?? null;
    const ambigu = gauche.length > 1 || droite.length > 1;
    const variation = !ambigu && ancien && nouveau && ancien.devise === nouveau.devise && ancien.pa_devise > 0
      ? (nouveau.pa_devise - ancien.pa_devise) / ancien.pa_devise * 100 : null;
    const statut: StatutComparaison = ambigu ? 'ambigu' : !ancien ? 'ajoute' : !nouveau ? 'retire'
      : ancien.pa_devise !== nouveau.pa_devise || ancien.devise !== nouveau.devise ? 'modifie' : 'identique';
    return { ref: nouveau?.ref ?? ancien?.ref ?? cle, description: nouveau?.description ?? ancien?.description ?? '',
      avant: ambigu ? null : ancien, apres: ambigu ? null : nouveau, statut, variation };
  });
}
