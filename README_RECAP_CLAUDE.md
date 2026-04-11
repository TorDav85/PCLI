# README RECAP — CLAUDE CODE

Date: 2026-03-16
Projet: C:\Users\aurelien\Documents\anico\projects\anico-manager

## 1. État global

- Build release Tauri OK (exe lançable directement).
- 7 phases produit terminées (Ph1–Ph7).
- 140 tests Vitest — 100% pass.
- CI GitHub Actions en place (lint + check + test + build).
- Bundle principal : ~602KB (lazy loading Three.js, Indices, Fret).

## 2. Phases produit (Ph1–Ph7)

| Phase | Fonctionnalité | Statut |
|-------|----------------|--------|
| Ph1 | Infrastructure Tauri + Svelte 5 + routing + sidebar + settings | ✅ |
| Ph2 | Listes de prix (CRUD inline, import Excel/CSV, export xlsx) | ✅ |
| Ph3 | Dimensions carton + CBM auto-calc + forme 3D par produit | ✅ |
| Ph4 | Clients + Projets (CRUD, statuts, arborescence dossiers) | ✅ |
| Ph5 | Visualisation 3D conteneur (Three.js, OrbitControls, packing greedy) | ✅ |
| Ph6 | Liaison Projet ↔ Liste de prix (navigation bidirectionnelle) | ✅ |
| Ph7 | Export PDF / Bon de commande (print.ts + window.print()) | ✅ |

## 3. Modules additionnels (hors phases principales)

### Fret maritime (Fret.svelte + freight.ts)
- Estimation de coût de fret basée sur route POL/POD
- Port selector avec recherche (ports.json — 600+ ports mondiaux)
- Composants dédiés : CargoDetails, ContainerPicker, PortSelector, ResultCard
- 13 tests (searchPorts, getPort)

### Indices financiers (Indices.svelte + indices.ts + massive.ts)
- Intégration Polygon.io (via Massive.com) pour données forex
- Graphiques de prix historiques (IndiceChart.svelte + lightweight-charts)
- 9 tests (indices.ts) + 8 tests (massive.ts)

## 4. Chantiers techniques

| Chantier | Résultat |
|----------|---------|
| Sécurité Tauri | CSP activée, capabilities minimales, IS_TAURI centralisé |
| Qualité & DX | ESLint (0 erreur), Prettier, EditorConfig |
| Tests & CI | 87 → 110 → 140 tests, GitHub Actions |
| Refactor Listes | liste-template-data.ts extrait (1060 → 959 lignes) |
| Performance | Lazy loading (Three.js, Indices, Fret) → bundle principal ~602KB |
| fs.api.ts | Wrapper Tauri centralisé — produits.store + clients.store l'utilisent (2026-03-16) |
| Types any | db.api.ts typé correctement (Database\|null, Promise<void>\|null) — 2026-03-16 |
| Nettoyage racine | 29 fichiers junk supprimés, archive/ et docs/ créés — 2026-03-16 |

## 5. Fichiers clés

```
src/
  App.svelte                        ← root, routing, toast, settings modal
  main.ts                           ← mount(App)
  app.css                           ← @theme {} design tokens
  pages/
    Dashboard.svelte
    Listes.svelte                   ← 959 lignes (CRUD inline, import/export)
    Clients.svelte
    Visualisation.svelte            ← lazy loaded
    Fret.svelte                     ← lazy loaded
    Indices.svelte                  ← lazy loaded
  lib/
    api/
      fs.api.ts                     ← wrapper Tauri (getAppDataDir + R/W/exists) — cache inclus
      db.api.ts                     ← SQLite (non activé)
      xlsx.api.ts
    components/
      fret/                         ← CargoDetails, ContainerPicker, PortSelector, ResultCard, ports.json
      IndiceChart.svelte
      ContainerScene.svelte         ← Three.js
    stores/
      produits.store.ts             ← utilise fs.api.ts
      clients.store.ts              ← utilise fs.api.ts
      settings.store.ts
      dashboard.ts
    services/
      pricing.ts (33 tests) · logistique.ts (29 tests) · validation.ts (22 tests)
      packing.ts (13 tests) · parsing.ts (13 tests) · freight.ts (13 tests)
      indices.ts (9 tests) · massive.ts (8 tests)
      excel.ts · clients.ts · print.ts · liste-template-data.ts
    templates/
      listeTemplates.ts             ← 28 templates par catégorie métier
    utils/
      platform.ts                   ← IS_TAURI source unique
src-tauri/
  src/commands/
    settings_commands.rs
    fs_commands.rs
    xlsx_commands.rs
  capabilities/default.json
  tauri.conf.json                   ← CSP activée
```

## 6. Executables

- Release direct : `src-tauri\target\release\anico-manager.exe`
- Rebuild : `npm run tauri:build`
- Installeur : `src-tauri\target\release\bundle\nsis\ANICO Manager_0.1.0_x64-setup.exe`

## 7. Commandes utiles

```bash
npm test              # 140 tests Vitest
npm run lint          # ESLint
npm run format        # Prettier
npm run build         # Vite → dist/
npm run tauri:dev     # Desktop + hot-reload
npm run tauri:build   # Build production
cd src-tauri && cargo check
```

## 8. Repo GitHub

- Remote : https://github.com/TorDav85/manager
- Branche : master
- CI configurée via .github/workflows/ci.yml

## 9. Prochaines priorités

1. Ph8 — Dashboard amélioré (graphiques CBM, top produits, alertes)
2. Ph9 — Sync taux de change auto (api.frankfurter.app)
3. Ph10 — Packing 3D amélioré (rotations, multi-conteneurs, export PNG)
4. Refactor Listes.svelte en sous-composants (959 lignes → 3-4 fichiers)
5. Tests stores (produits.store, clients.store, settings.store)
