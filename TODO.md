# ANICO Manager — TODO

> Dernière mise à jour : 2026-03-17 (session 2)
> État : Ph1–Ph13 terminés · 159 tests · 100% pass

---

## Backlog prioritaire

### Ph11 — Migration SQLite
> Déclencheur : `listes.json` > ~500 produits **ou** `fournisseurs.json` > ~200 entrées

- [ ] Activer `tauri-plugin-sql` dans `src-tauri/Cargo.toml` (déjà en commentaire)
- [ ] Exécuter le schéma `src-tauri/src/db/migrations/001_init.sql`
- [ ] Créer `src/lib/api/db.api.ts` — wrapper `invoke('sql_query', ...)` (structure prête dans `db.api.ts`)
- [ ] Migrer `produits.store.ts` : remplacer `readTextFile`/`writeTextFile` → SQL CRUD
- [ ] Migrer `clients.store.ts` → SQL CRUD
- [ ] Migrer `fournisseurs.store.ts` → SQL CRUD
- [ ] Garder `settings.store.ts` en JSON (petit volume, toujours)
- [ ] Script migration one-shot : lire les JSON existants → insérer en base
- [ ] Tests : adapter les fixtures des stores pour SQLite

---

## Améliorations fonctionnelles

### Listes de prix
- [x] Filtres actifs sur la table produits (par devise, CBM ✓/✗, HS ✓/✗)
- [x] Tri par colonnes (clic header → tri ASC/DESC)
- [x] Recherche full-text dans la table (ref + description)
- [x] Dupliquer une liste entière (bouton dans la sidebar) ← déjà implémenté
- [ ] Historique de prix par produit (suivi évolution PA dans le temps)

### Landed Cost (Ph13 — extensions)
- [x] Export du tableau landed cost en Excel (.xlsx)
- [x] Taux douane manuel overridable par produit (override local taux MFN)
- [ ] Sauvegarder un calcul landed cost sur un projet client
- [ ] Afficher droits anti-dumping additionnels (champ libre par produit)

### Fournisseurs (Ph12 — extensions)
- [ ] Lier automatiquement fournisseur → liste (au lieu de saisir manuellement `fournisseur_id`)
- [ ] Vue carte (localisation des fournisseurs par pays/province)
- [x] Export CSV fournisseurs

### Dashboard
- [ ] Filtre de période sur les KPI (30j / 90j / tout)
- [ ] Graphique d'évolution du CBM dans le temps (courbe)
- [ ] Widget "dernière mise à jour taux de change" plus visible

### Visualisation 3D
- [ ] Mode split-screen (2 conteneurs côte à côte)
- [ ] Affichage poids total dans la tooltip (masse chargée)

---

## Qualité & technique

- [ ] Tests stores : `produits.store.test.ts`, `clients.store.test.ts` (coverage actuellement 0%)
- [ ] Tests composants Svelte (Vitest + @testing-library/svelte)
- [x] Refactoring `Listes.svelte` en sous-composants (1311 → 490 lignes)
  - [x] `ListeSidebar.svelte` — sidebar liste
  - [x] `ProduitTable.svelte` — tableau inline-edit + filtres/tri
  - [ ] `ImportExportBar.svelte` — barre import/export (optionnel, Listes.svelte reste ~490 lignes)
- [ ] Refactoring `Dashboard.svelte` en sous-composants
  - `KpiRow.svelte` — ligne 6 KPI
  - `BarChartCbm.svelte` — bar chart SVG
  - `DonutStatuts.svelte` — donut + légende
- [ ] Ajouter `Content-Security-Policy` stricte sur les `invoke` (limiter à domaines Tauri)
- [ ] Bundle analysis : vérifier que Three.js reste dans le chunk lazy

---

## Documentation

- [x] Supprimer les fichiers README dupliqués (`README_CODEX.md`, `README_RECAP_CLAUDE.md`)
- [x] Mettre à jour `AGENTS.md` pour refléter Ph1–Ph13 + 159 tests
- [x] Mettre à jour `MEMORY.md` après chaque phase majeure

---

## Idées futures (non prioritaires)

- [ ] Mode multi-devises simultanées sur une liste (ex : mix CNY + USD)
- [ ] Comparaison de deux listes côte à côte (delta prix, delta CBM)
- [ ] Notification desktop (Tauri notification plugin) à l'expiration des taux de change
- [ ] Synchronisation OneDrive/Dropbox des fichiers JSON (mode "cloud")
- [ ] Interface mobile (Tauri mobile — Android/iOS) pour consultation des prix
- [ ] Module "Devis client" : générer un devis PDF à partir d'une liste + client + projet
