import { derived, writable } from 'svelte/store';
import { modifiedInPeriod, volumeByMonth, type DashboardPeriod } from '../services/dashboard-period';
import { produitsStore } from './produits.store';
import { clientsStore } from './clients.store';
import { settingsStore } from './settings.store';
import { fournisseursStore } from './fournisseurs.store';
import { convertirEnEur } from '../services/pricing';
import { conteneurOptimal } from '../services/logistique';

function toEur(pa: number, devise: string, taux: Record<string, number>): number {
  try { return convertirEnEur(pa, devise, taux); } catch { return 0; }
}

export const dashboardPeriod = writable<DashboardPeriod>('all');
export const listesPeriode = derived([produitsStore, dashboardPeriod], ([listes, period]) =>
  listes.filter(l => modifiedInPeriod(l.updated_at, period))
);
export const volumeMensuel = derived(listesPeriode, listes => volumeByMonth(listes));
const clientsPeriode = derived([clientsStore, dashboardPeriod], ([clients, period]) =>
  clients.filter(c => modifiedInPeriod(c.updated_at, period))
);
const fournisseursPeriode = derived([fournisseursStore, dashboardPeriod], ([fournisseurs, period]) =>
  fournisseurs.filter(f => modifiedInPeriod(f.updated_at, period))
);

// ── KPI Stats ─────────────────────────────────────────────────────────────────
export const kpiStats = derived(
  [listesPeriode, clientsPeriode, settingsStore],
  ([$listes, $clients, $settings]) => {
    const taux = $settings.taux as Record<string, number>;
    let totalCbm = 0, totalEur = 0, totalVente = 0, totalProduits = 0;
    let sumMargeW = 0, sumPa = 0; // marge pondérée par valeur PA
    for (const l of $listes) {
      for (const p of l.produits) {
        const qte   = p.qte_carton ?? 0;
        const paEur = toEur(p.pa_devise, p.devise, taux);
        totalCbm   += (p.cbm_carton ?? 0) * qte;
        totalEur   += paEur * qte;
        totalProduits++;
        const marge = p.marge ?? l.marge_globale;
        if (marge >= 0 && marge < 100 && paEur > 0) {
          const prixCible = paEur / (1 - marge / 100);
          totalVente += prixCible * qte;
          sumMargeW  += marge * paEur * qte;
          sumPa      += paEur * qte;
        }
      }
    }
    return {
      totalCbm,
      totalEur,
      totalVente,
      totalProduits,
      totalLists:    $listes.length,
      totalClients:  $clients.length,
      activeClients: $clients.filter(c => c.projets.some(p => p.statut !== 'annule')).length,
      projetsEnCours: $clients.flatMap(c => c.projets).filter(p => p.statut === 'en_cours' || p.statut === 'envoye').length,
      avgMarge:      sumPa > 0 ? sumMargeW / sumPa : null,
    };
  }
);

// ── Fournisseurs KPI ─────────────────────────────────────────────────────────
export const fournisseursKpi = derived(fournisseursPeriode, ($fournisseurs) => {
  const byCategorie: Record<string, number> = {};
  const byPays: Record<string, number> = {};
  for (const f of $fournisseurs) {
    byCategorie[f.categorie] = (byCategorie[f.categorie] ?? 0) + 1;
    byPays[f.pays]           = (byPays[f.pays] ?? 0) + 1;
  }
  const topCategories = Object.entries(byCategorie)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const topPays = Object.entries(byPays)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const avecContact = $fournisseurs.filter(f => f.contacts.length > 0).length;
  const noteeMoy = $fournisseurs.filter(f => f.note != null);
  const avgNote = noteeMoy.length > 0
    ? noteeMoy.reduce((s, f) => s + (f.note ?? 0), 0) / noteeMoy.length
    : null;
  return {
    total:          $fournisseurs.length,
    avecContact,
    avgNote,
    topCategories,
    topPays,
  };
});

// ── CBM par liste (for bar chart) ─────────────────────────────────────────────
export const cbmParListe = derived(produitsStore, ($listes) =>
  $listes
    .map(l => {
      const cbm   = l.produits.reduce((s, p) => s + (p.cbm_carton ?? 0) * (p.qte_carton ?? 0), 0);
      const poids = l.produits.reduce((s, p) => s + (p.poids_brut_kg ?? 0), 0);
      const res   = cbm > 0 ? conteneurOptimal(cbm, poids) : null;
      const ctn   = res?.conteneur ?? null;
      return {
        id:           l.id,
        titre:        l.titre,
        template:     l.template,
        cbm,
        count:        l.produits.length,
        conteneurCode: ctn?.code ?? null,
        fillPct:      ctn ? Math.min(100, Math.round((cbm / ctn.volume_m3) * 100)) : null,
        surpoids:     res?.contraintePoids ?? false,
      };
    })
    .filter(x => x.cbm > 0)
    .sort((a, b) => b.cbm - a.cbm)
    .slice(0, 8)
);

// ── Project status distribution (for donut chart) ─────────────────────────────
export const statutsProjets = derived(clientsStore, ($clients) => {
  const counts: Record<string, number> = { en_cours: 0, envoye: 0, accepte: 0, annule: 0 };
  for (const c of $clients)
    for (const p of c.projets)
      counts[p.statut] = (counts[p.statut] ?? 0) + 1;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { counts, total };
});

// ── Top 5 products by EUR value ───────────────────────────────────────────────
export const topProduits = derived(
  [produitsStore, settingsStore],
  ([$listes, $settings]) => {
    const taux = $settings.taux as Record<string, number>;
    return $listes
      .flatMap(l => l.produits.map(p => ({
        ref:         p.ref,
        description: p.description,
        listeId:     l.id,
        listeTitre:  l.titre,
        eur:         toEur(p.pa_devise, p.devise, taux),
        totalEur:    toEur(p.pa_devise, p.devise, taux) * (p.qte_carton ?? 1),
        marge:       p.marge ?? l.marge_globale,
        qte:         p.qte_carton ?? 0,
        cbm:         (p.cbm_carton ?? 0) * (p.qte_carton ?? 0),
      })))
      .filter(p => p.totalEur > 0)
      .sort((a, b) => b.totalEur - a.totalEur)
      .slice(0, 5);
  }
);

// ── Activité récente (toutes sources confondues) ──────────────────────────────
export type ActivityType = 'liste' | 'client' | 'fournisseur';
export interface ActivityItem {
  type:  ActivityType;
  id:    string;
  label: string;
  sub:   string;
  date:  string;
  route: string;
  opts?: { listeId?: string; clientId?: string };
}
export const activiteRecente = derived(
  [produitsStore, clientsStore, fournisseursStore],
  ([$listes, $clients, $fournisseurs]): ActivityItem[] => {
    const items: ActivityItem[] = [
      ...$listes.map(l => ({
        type:  'liste'  as const,
        id:    l.id,
        label: l.titre,
        sub:   `${l.produits.length} produit${l.produits.length > 1 ? 's' : ''}`,
        date:  l.updated_at,
        route: 'listes',
        opts:  { listeId: l.id },
      })),
      ...$clients.map(c => ({
        type:  'client' as const,
        id:    c.id,
        label: c.nom || c.ref,
        sub:   `${c.projets.length} projet${c.projets.length > 1 ? 's' : ''}`,
        date:  c.updated_at,
        route: 'clients',
        opts:  { clientId: c.id },
      })),
      ...$fournisseurs.map(f => ({
        type:  'fournisseur' as const,
        id:    f.id,
        label: f.nom,
        sub:   [f.ville ? f.ville.charAt(0).toUpperCase() + f.ville.slice(1) : '', f.pays].filter(Boolean).join(', '),
        date:  f.updated_at,
        route: 'fournisseurs',
      })),
    ];
    return items
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);
  }
);

// ── Alerts ────────────────────────────────────────────────────────────────────
export type AlertLevel = 'critical' | 'warning' | 'ok';
export interface DashboardAlert {
  level:   AlertLevel;
  message: string;
  route?:  string;
}

export const alertes = derived(
  [produitsStore, clientsStore, fournisseursStore],
  ([$listes, $clients, $fournisseurs]): DashboardAlert[] => {
    const out: DashboardAlert[] = [];
    const allProduits = $listes.flatMap(l => l.produits);

    // Listes
    const noPrix = allProduits.filter(p => !p.pa_devise || p.pa_devise === 0).length;
    if (noPrix > 0) out.push({ level: 'critical', message: `${noPrix} produit(s) sans prix d'achat`, route: 'listes' });

    const noCbm = allProduits.filter(p => !p.cbm_carton || p.cbm_carton === 0).length;
    if (noCbm > 0) out.push({ level: 'warning', message: `${noCbm} produit(s) sans CBM`, route: 'listes' });

    const listesVides = $listes.filter(l => l.produits.length === 0).length;
    if (listesVides > 0) out.push({ level: 'warning', message: `${listesVides} liste(s) vide(s)`, route: 'listes' });

    // Clients
    const sansProjet = $clients.filter(c => c.projets.length === 0).length;
    if (sansProjet > 0) out.push({ level: 'warning', message: `${sansProjet} client(s) sans projet`, route: 'clients' });

    const sansActif = $clients.filter(
      c => c.projets.length > 0 && c.projets.every(p => p.statut === 'annule')
    ).length;
    if (sansActif > 0) out.push({ level: 'warning', message: `${sansActif} client(s) sans projet actif`, route: 'clients' });

    // Codes HS manquants (produits avec PA > 0 sans HS code — landed cost incomplet)
    const noHs = allProduits.filter(p => (p.pa_devise ?? 0) > 0 && !p.hs_code).length;
    if (noHs > 0) out.push({ level: 'warning', message: `${noHs} produit(s) sans code HS (landed cost)`, route: 'listes' });

    // Projets en retard (en_cours depuis > 30 jours)
    const cutoff = Date.now() - 30 * 24 * 3_600_000;
    const enRetard = $clients
      .flatMap(c => c.projets)
      .filter(p => p.statut === 'en_cours' && new Date(p.date).getTime() < cutoff)
      .length;
    if (enRetard > 0) out.push({ level: 'warning', message: `${enRetard} projet(s) en cours > 30 jours`, route: 'clients' });

    // Fournisseurs
    const sansContact = $fournisseurs.filter(f => f.contacts.length === 0).length;
    if (sansContact > 0) out.push({ level: 'warning', message: `${sansContact} fournisseur(s) sans contact`, route: 'fournisseurs' });

    const sansNote = $fournisseurs.filter(f => f.note == null).length;
    if (sansNote > 5) out.push({ level: 'warning', message: `${sansNote} fournisseur(s) non notés`, route: 'fournisseurs' });

    if (out.length === 0) out.push({ level: 'ok', message: 'Tout est en ordre ✓' });
    return out;
  }
);

// ── Legacy export (kept for compatibility) ────────────────────────────────────
export const clientsRecents = derived(clientsStore, ($clients) =>
  [...$clients]
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 5)
);
