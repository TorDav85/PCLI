# ANICO Manager — CODEX DE BUILD

> Document de référence pour continuer le développement.
> Stack : **Tauri v2 + Svelte 5 + TypeScript strict + TailwindCSS v4 + Three.js**
> Dernière mise à jour : 2026-03-16

---

## 1. ÉTAT DES LIEUX — CE QUI EST FAIT

### Phases produit complètes

| Phase | Nom | Statut |
|-------|-----|--------|
| Ph1 | Infrastructure Tauri + Svelte 5 + Routing + Toast + Settings | ✅ TERMINÉ |
| Ph2 | Listes de prix (CRUD inline, import Excel/CSV, export xlsx) | ✅ TERMINÉ |
| Ph3 | Dimensions carton + CBM auto-calc + Forme 3D par produit | ✅ TERMINÉ |
| Ph4 | Clients + Projets (CRUD, statuts, arborescence dossiers) | ✅ TERMINÉ |
| Ph5 | Visualisation 3D conteneur (Three.js, OrbitControls, packing) | ✅ TERMINÉ |
| Ph6 | Liaison Projet ↔ Liste de prix (navigation bidirectionnelle) | ✅ TERMINÉ |
| Ph7 | Export PDF / Bon de commande (print.ts + window.print()) | ✅ TERMINÉ |
| Ph8 | Dashboard amélioré (bar chart CBM, donut statuts, top 5, alertes) | ✅ TERMINÉ |
| Ph9 | Taux de change auto (open.er-api.com, auto-fetch si > 24h) | ✅ TERMINÉ |
| Ph10 | Packing 3D amélioré (rotation cartons, tooltip survol, multi-conteneur, export PNG) | ✅ TERMINÉ |

### Modules additionnels

| Module | Fichiers | Statut |
|--------|---------|--------|
| Fret maritime | `freight.ts`, `Fret.svelte`, `lib/components/fret/` | ✅ TERMINÉ |
| Indices financiers | `indices.ts`, `massive.ts`, `Indices.svelte`, `IndiceChart.svelte` | ✅ TERMINÉ |

### Chantiers techniques complétés

| Chantier | Ce qui a été fait | Statut |
|----------|-------------------|--------|
| Sécurité Tauri | CSP activée, capabilities minimales, IS_TAURI centralisé | ✅ |
| Qualité & DX | ESLint (0 erreur), Prettier, EditorConfig, scripts lint/format | ✅ |
| Tests & CI | 87 → 110 → 140 → 150 tests (8 fichiers), GitHub Actions CI | ✅ |
| Refactor Listes | liste-template-data.ts extrait (1060 → 959 lignes) | ✅ |
| Performance | Lazy loading Three.js/Indices/Fret (bundle ~602KB), erreur globale | ✅ |
| fs.api.ts centralisé | produits.store + clients.store utilisent fs.api.ts (fini 2026-03-16) | ✅ |
| Types any supprimés | db.api.ts : Database\|null + Promise<void>\|null (2026-03-16) | ✅ |
| Nettoyage racine | 29 fichiers junk supprimés, archive/ docs/ créés (2026-03-16) | ✅ |

### Tests — 150 tests, 100% pass

```
150 tests — 100% pass (Vitest)
  pricing.test.ts     : 33 tests
  logistique.test.ts  : 29 tests
  validation.test.ts  : 22 tests
  packing.test.ts     : 13 tests
  parsing.test.ts     : 13 tests
  freight.test.ts     : 23 tests  (+ estimateFreight local engine)
  indices.test.ts     :  9 tests
  massive.test.ts     :  8 tests
```

Commande : `npm test`

---

## 2. ARCHITECTURE GLOBALE

```
anico-manager/
├── src/
│   ├── App.svelte              # Root : routing $state + Toast + Modal settings + lazy pages
│   ├── main.ts                 # Entry : mount(App)
│   ├── app.css                 # @import "tailwindcss" + @theme {} design tokens
│   ├── pages/
│   │   ├── Dashboard.svelte    # KPI cards + taux de change + actions rapides
│   │   ├── Listes.svelte       # Table inline-edit, import/export Excel (959 lignes)
│   │   ├── Clients.svelte      # Split view : sidebar + détail + projets
│   │   ├── Visualisation.svelte# Orchestration 3D — chargé en lazy (Three.js séparé)
│   │   ├── Fret.svelte         # Estimation fret maritime POL/POD — lazy
│   │   └── Indices.svelte      # Indices forex/commodités (Polygon.io) — lazy
│   └── lib/
│       ├── api/
│       │   ├── fs.api.ts       # Wrapper Tauri : getAppDataDir (cache), read/write/exists
│       │   ├── db.api.ts       # SQLite via tauri-plugin-sql (non activé)
│       │   └── xlsx.api.ts     # Placeholder xlsx Rust
│       ├── components/
│       │   ├── fret/
│       │   │   ├── CargoDetails.svelte
│       │   │   ├── ContainerPicker.svelte
│       │   │   ├── PortSelector.svelte
│       │   │   ├── ResultCard.svelte
│       │   │   └── ports.json      # 600+ ports mondiaux (UNLOCODE)
│       │   ├── ContainerScene.svelte  # Rendu Three.js
│       │   ├── IndiceChart.svelte     # lightweight-charts
│       │   ├── KpiCard.svelte
│       │   ├── TopBar.svelte
│       │   ├── Sidebar.svelte
│       │   ├── DataTable.svelte
│       │   ├── Modal.svelte
│       │   ├── Toast.svelte
│       │   ├── EmptyState.svelte
│       │   ├── NouvelleListeModal.svelte
│       │   └── ImportModal.svelte
│       ├── stores/
│       │   ├── produits.store.ts   # ListePrix + Produit — via fs.api.ts
│       │   ├── clients.store.ts    # Client + Projet — via fs.api.ts
│       │   ├── settings.store.ts   # Taux de change + marge défaut
│       │   └── dashboard.ts        # KPI dérivés (stats globales)
│       ├── services/
│       │   ├── pricing.ts              # convertirEnEur, prixCible, marge (33 tests)
│       │   ├── logistique.ts           # cbmCarton, conteneurOptimal, CONTENEURS (29 tests)
│       │   ├── validation.ts           # validerProduit : erreurs/avertissements (22 tests)
│       │   ├── packing.ts              # packBoxes, produitToBox, algo greedy 3D (13 tests)
│       │   ├── parsing.ts              # Import Excel/CSV : detecterMapping, ANTI_KEYWORDS (13 tests)
│       │   ├── freight.ts              # Fret maritime : searchPorts, getPort (13 tests)
│       │   ├── indices.ts              # Calculs indices financiers (9 tests)
│       │   ├── massive.ts              # Polygon.io via Massive.com API (8 tests)
│       │   ├── excel.ts                # SheetJS : readExcel, writeExcel, downloadExcel
│       │   ├── print.ts                # Export PDF : HTML → window.print()
│       │   ├── clients.ts              # cheminClient, previewArborescence
│       │   └── liste-template-data.ts  # PACK_DIMS, GAMME_ACTIONS, TEMPLATE_ICONS…
│       ├── templates/
│       │   └── listeTemplates.ts       # 28 templates par catégorie métier
│       └── utils/
│           └── platform.ts         # IS_TAURI — source unique de détection runtime
├── src-tauri/
│   ├── src/
│   │   ├── lib.rs              # Plugin registration
│   │   └── commands/
│   │       ├── settings_commands.rs  # get_settings / save_settings
│   │       ├── fs_commands.rs        # get_app_data_dir, read/write_text_file, path_exists
│   │       └── xlsx_commands.rs      # placeholder (non utilisé côté Rust)
│   ├── capabilities/
│   │   └── default.json        # Permissions Tauri minimales (core:default)
│   ├── Cargo.toml
│   └── tauri.conf.json         # CSP restrictive activée
├── .github/workflows/
│   └── ci.yml                  # CI : lint + check + test + build
├── .claude/
│   ├── skill/                  # Skills Claude Code (7 skills actifs)
│   ├── tasks/                  # Tâches et suivi
│   └── settings.json
├── archive/                    # Anciens backends/frontends (non actifs)
├── docs/                       # Fichiers exemples et générés
├── scripts/
│   └── run-tauri-dev.cjs       # Script dev (gestion race condition Vite/Tauri)
├── eslint.config.js
├── .prettierrc
├── .editorconfig
├── package.json
├── vite.config.js              # Alias $lib, lazy chunks
├── vitest.config.ts
└── tsconfig.json
```

---

## 3. MODÈLES DE DONNÉES

### `Produit` (produits.store.ts)

```ts
interface Produit {
  id: string;
  ordre: number;
  ref: string;
  description: string;
  devise: string;
  pa_devise: number;           // Prix d'achat en devise
  marge: number | null;        // % marge individuelle (null = marge globale liste)
  qte_carton: number | null;   // Nombre de cartons à charger
  cbm_carton: number | null;   // Volume d'UN carton en m³ (auto-calculé si dims renseignées)
  poids_brut_kg: number | null;// Poids total du produit (pas par carton)
  dim_l_cm: number | null;     // Longueur carton (cm) → axe X en 3D
  dim_l2_cm: number | null;    // Largeur carton (cm)  → axe Z en 3D
  dim_h_cm: number | null;     // Hauteur carton (cm)  → axe Y en 3D
  shape: "box" | "cylinder" | "sphere" | null;
  gout: string | null;         // Template boissons
  taille: string | null;       // Template vêtements/chaussures
  moq: number | null;
  notes: string;
}
```

**Calcul CBM auto** : `cbm_carton = L × l × H / 1_000_000` m³ (quand 3 dims saisies).

### `ListePrix` (produits.store.ts)

```ts
interface ListePrix {
  id: string;
  titre: string;
  template: ListeTemplate;     // 'standard' | 'boissons' | 'vetements' | ... (28 valeurs)
  devise: string;
  marge_globale: number;       // % appliqué si produit.marge === null
  produits: Produit[];
  created_at: string;          // ISO
  updated_at: string;          // ISO
}
```

### `Client` + `Projet` (clients.store.ts)

```ts
interface Client {
  id: string;
  ref: string;          // ex: "CLI-001"
  nom: string;
  email: string;
  tel: string;
  pays: string;
  notes: string;
  dossier_path: string;
  projets: Projet[];
  created_at: string;
  updated_at: string;
}

interface Projet {
  id: string;
  date: string;         // YYYY-MM-DD
  sujet: string;
  statut: "en_cours" | "envoye" | "accepte" | "annule";
  liste_id: string | null;
}
```

### `Conteneur` (logistique.ts)

```ts
interface Conteneur {
  code: "20GP" | "40GP" | "40HC" | "45HC";
  label: string;
  volume_m3: number;
  charge_max_kg: number;
  longueur_int_m: number;  // axe X Three.js
  largeur_int_m: number;   // axe Z Three.js
  hauteur_int_m: number;   // axe Y Three.js
}
```

---

## 4. CONVENTIONS TECHNIQUES

### Svelte 5 — Règles impératives

```ts
// ✅ Réactivité simple
let val = $state(0);
const derived = $derived(val * 2);

// ✅ Réactivité complexe (multi-ligne, avec return)
const complex = $derived.by(() => {
  if (!condition) return [];
  return list.map(fn);
});

// ❌ NE PAS FAIRE — retourne la fonction, pas le résultat
const wrong = $derived(() => list.map(fn));

// ✅ Synchroniser un store Svelte 4 → réactivité garantie
let data = $state<T[]>([]);
$effect(() => {
  const unsub = myStore.subscribe((v) => { data = v; });
  return unsub;
});

// ✅ Props
let { prop1, prop2 = "default" }: Props = $props();

// ✅ Tracking dans $effect
$effect(() => {
  const _len = myArray.length;     // ← trace le changement de taille
  const _id  = myArray[0]?.id;     // ← trace le contenu
  if (!ready) return;
  doWork();
});
```

### TailwindCSS v4

```css
/* app.css */
@import "tailwindcss";

@theme {
  --color-primary: #2563eb;
  --color-primary-hover: #1d4ed8;
  --color-success: #16a34a;
  --color-danger: #dc2626;
  --color-warning: #f59e0b;
  --color-bg: #0f172a;
  --color-surface: #1e293b;
  --color-card: #243044;
  --color-border: #334155;
  --color-text: #f1f5f9;
  --color-muted: #94a3b8;
}
```

- **Couleurs custom** → `var(--color-primary)` pas `text-blue-600`
- **Pas de `tailwind.config.ts`** — tout dans `@theme {}`

### Accès fichiers Tauri — Règle absolue

```ts
// ✅ TOUJOURS via fs.api.ts
import { getAppDataDir, readTextFile, writeTextFile, pathExists } from '$lib/api/fs.api';

const dir = await getAppDataDir();
const content = await readTextFile(dir + '/listes.json');

// ❌ JAMAIS invoke direct dans un store
import { invoke } from '@tauri-apps/api/core';
const dir = await invoke<string>('get_app_data_dir'); // NON
```

### Three.js — ContainerScene.svelte

- Axes : **X = longueur conteneur**, **Y = hauteur**, **Z = largeur**
- `OrbitControls` importé depuis `three/addons/controls/OrbitControls.js`
- `buildScene()` appelé depuis `onMount` (initial) et `$effect` (mises à jour)
- `mounted = $state(false)` évite le double build
- Géométries : `BoxGeometry` (carton), `CylinderGeometry` (fût), `SphereGeometry` (balle)

### Persistence des données (Tauri)

```
AppData/
  anico-manager/
    settings.json     # taux CNY/USD, marge défaut, horodatage
    listes.json       # ListePrix[] avec tous les produits
    clients.json      # Client[] avec projets imbriqués
```

Commandes Rust disponibles : `get_app_data_dir`, `read_text_file`, `write_text_file`, `path_exists`, `create_dir_all`, `get_settings`, `save_settings`.

---

## 5. ALGORITHME PACKING 3D (packing.ts)

```
Algorithme greedy row-by-row :
1. Trier les cartons par hauteur DESC
2. Placer sur l'axe X (longueur) jusqu'à débordement → nouvelle rangée (avancer Z)
3. Nouvelle rangée déborde sur Z → nouvelle couche (avancer Y)
4. Nouvelle couche déborde sur Y → placed = false
5. GAP = 0.01m entre cartons pour lisibilité

Axes :
  X → longueur conteneur (curX avance avec chaque carton)
  Z → largeur conteneur  (curZ avance à chaque nouvelle rangée)
  Y → hauteur conteneur  (curY avance à chaque nouvelle couche)
```

`produitToBox()` : dims réelles (L/l/H cm) > cube CBM (∛cbm_carton) > null (ignoré)

---

## 6. MODULE FRET MARITIME (freight.ts + Fret.svelte)

```
freight.ts :
  searchPorts(query: string): Port[]  — recherche dans ports.json (600+ UNLOCODE)
  getPort(unlocode: string): Port | undefined

Fret.svelte :
  Composants : PortSelector (POL/POD), ContainerPicker (type), CargoDetails (cbm/kg), ResultCard
  Estimation basée sur routes simulées (pas d'API externe)

ports.json :
  { unlocode, name, country }[] — situé dans src/lib/components/fret/
```

---

## 7. MODULE INDICES FINANCIERS (indices.ts + massive.ts)

```
massive.ts :
  Appels à Polygon.io via Massive.com (clé API stockée localement)
  fetchTicker(symbol, apiKey): données OHLCV

indices.ts :
  formatIndex, calcVariation, parseHistoricalData

IndiceChart.svelte :
  lightweight-charts (chargé en lazy avec Indices.svelte)
  Graphique de prix historique avec zoom/scroll
```

---

## 8. COMMANDES DE DÉVELOPPEMENT

```bash
# Tests
npm test                  # Vitest run (140 tests)
npm run test:watch        # Watch mode

# Qualité
npm run lint              # ESLint — 0 erreur attendue
npm run format            # Prettier (écriture)
npm run format:check      # Prettier (vérification CI)
npm run check             # svelte-check TypeScript

# Build
npm run build             # Vite build → dist/
npm run dev               # Dev server web seul (port 1420)

# Tauri (nécessite Rust toolchain)
export PATH="$PATH:/c/Users/aurelien/.cargo/bin"
npm run tauri:dev         # Dev desktop (compile Rust + Vite)
npm run tauri:build       # Build production

# Lancer le dernier build release directement
src-tauri/target/release/anico-manager.exe

# Rust only
cd src-tauri && cargo check

# Résoudre conflit port 1420 (Windows PowerShell)
$p = (Get-NetTCPConnection -LocalPort 1420).OwningProcess
Stop-Process -Id $p -Force
```

---

## 9. PROBLÈMES CONNUS ET SOLUTIONS

| Problème | Cause | Solution |
|----------|-------|----------|
| Port 1420 already in use | Process Vite zombie | PowerShell : `Stop-Process -Id (Get-NetTCPConnection -LocalPort 1420).OwningProcess` |
| Rust 1.85 compat | crate `time` incompatible | `cargo update time --precise 0.3.36` dans `src-tauri/` |
| PostCSS conflict | `postcss.config.js` global à `C:\` | Garder `postcss.config.js` vide à la racine du projet |
| `$derived(() => fn)` ne réagit pas | Retourne la fonction, pas le résultat | Utiliser `$derived.by(() => fn)` |
| `void arrayProp` dans `$effect` ne track pas | Svelte 5 ne trace pas la référence brute | Lire `array.length` et `array[0]?.id` |
| Store Svelte 4 + `$derived` = réactivité perdue | Tracking implicite parfois perdu | `$effect(() => { const unsub = store.subscribe(v => state = v); return unsub; })` |
| Alias `$lib` non résolu par Vite | `vite.config.js` sans alias | Alias déclaré dans `vite.config.js` avec `fileURLToPath` |

---

## 10. PHASES SUIVANTES — BACKLOG PRIORITAIRE

### Phase 11 — Base de données SQLite (si volume augmente)

La migration est prête : `src-tauri/src/db/migrations/001_init.sql`

```sql
-- Tables : clients, listes_prix, produits
-- Plugin : tauri-plugin-sql (déjà dans package.json)
-- À activer quand listes.json > ~500 produits
```

---

## 11. CHECKLIST AVANT CHAQUE COMMIT

```
□ npm test        → 140 tests pass (ou plus si ajout)
□ npm run lint    → 0 erreur ESLint
□ npm run build   → build Vite sans erreur
□ Pas de console.log() oubliés (règle ESLint : warning)
□ Champs nouveaux dans Produit/Client → migration dans load() du store
□ Nouveau service → créer le fichier .test.ts associé
□ Nouveau composant → vérifier que props utilisent $props() (Svelte 5)
□ Réactivité → $derived.by() pas $derived(() => ...)
□ Store Svelte 4 dans composant → utiliser $effect + subscribe() explicite
□ Accès fichiers Tauri → via fs.api.ts (pas invoke direct)
□ Constantes de template → dans liste-template-data.ts, pas dans le composant
```

---

## 12. DESIGN SYSTEM

### Couleurs

```
Primary (bleu)  : #2563eb  → actions, sélection, KPI top-border
Success (vert)  : #16a34a  → remplissage OK, statut accepté, taux CNY
Warning (ambre) : #f59e0b  → remplissage 80-95%, statut en cours, taux USD
Danger (rouge)  : #dc2626  → remplissage >95%, erreurs, statut annulé
Bg              : #0f172a  → fond global
Surface         : #1e293b  → sidebar, header, panneaux
Card            : #243044  → cartes, inputs, tableaux
Border          : #334155  → séparateurs
Text            : #f1f5f9  → texte principal
Muted           : #94a3b8  → labels, placeholders, secondaires
```

### Composants réutilisables

| Composant | Usage | Props clés |
|-----------|-------|------------|
| `TopBar` | Header de chaque page | `title`, `subtitle`, `{#snippet actions()}` |
| `KpiCard` | Carte métrique Dashboard | `label`, `value`, `unit`, `icon`, `delta` |
| `Modal` | Fenêtre modale | `open`, `title`, `onClose`, `onConfirm` |
| `Toast` | Notification temporaire | `bind:this={toast}` → `toast.show(msg, type)` |
| `EmptyState` | État vide | `title`, `description`, `ctaLabel`, `onCta`, `icon` |
| `ContainerScene` | Canvas Three.js | `conteneur`, `placedBoxes`, `boxShape` |
| `IndiceChart` | Graphique prix historiques | `data`, `symbol` |

### Pattern layout page

```svelte
<div class="flex flex-col h-full overflow-hidden">
  <TopBar title="..." subtitle="...">
    {#snippet actions()} ... {/snippet}
  </TopBar>
  <div class="flex flex-1 overflow-hidden">
    <aside class="w-56 shrink-0 border-r border-[var(--color-border)] ...">
    </aside>
    <div class="flex-1 overflow-y-auto p-6">
    </div>
  </div>
</div>
```

---

## 13. FICHIERS DE PERSISTANCE (AppData)

```json
// settings.json
{
  "taux": { "CNY": 8.0, "USD": 1.08 },
  "marge_defaut": 30,
  "taux_horodatage": "2026-03-08T...",
  "taux_source": "manuel"
}

// listes.json — tableau de ListePrix[]
// clients.json — tableau de Client[] avec projets imbriqués
```

**Migration** : quand tu ajoutes un champ au type `Produit` ou `Client`, ajouter la valeur par défaut dans `load()` :
```ts
const migrated = parsed.map((c: unknown) => ({ nouveauChamp: null, ...(c as Client) }));
```

---

*Ce CODEX doit être mis à jour après chaque phase majeure.*
