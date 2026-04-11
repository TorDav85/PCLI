# ANICO Manager — Agent Instructions

> Stack : **Tauri v2 + Svelte 5 + TypeScript strict + TailwindCSS v4 + Three.js**
> Phases terminées : **Ph1–Ph13** · Tests : **159, 100% pass** · Backlog : **Ph11 SQLite**
> Référence complète : `README.md` · Todo : `TODO.md`

---

## Commandes essentielles

```bash
npm test              # 159 tests — doit rester 100% pass
npm run lint          # ESLint — 0 erreur attendue
npm run build         # Vite build → dist/ (doit passer sans erreur)
npm run check         # svelte-check TypeScript
```

> **Avant tout commit** : les 3 commandes ci-dessus doivent passer sans erreur.

---

## Architecture en un coup d'œil

```
src/
  pages/     Dashboard · Listes · Clients · Fournisseurs · Visualisation · Fret · Indices
  lib/
    api/      fs.api.ts ← SEUL point d'entrée fichiers Tauri
    stores/   produits.store · clients.store · fournisseurs.store · settings.store · dashboard
    services/ pricing · logistique · packing · parsing · freight · douanes · landed-cost
              indices · massive · excel · print · validation · clients
    components/ LandedCostPanel · ContainerScene · IndiceChart · fret/ · TopBar · Sidebar · Modal · Toast
    templates/ listeTemplates.ts (28 templates)
    utils/    platform.ts (IS_TAURI — source unique)
src-tauri/
  commands/  settings_commands.rs · fs_commands.rs · xlsx_commands.rs
  db/migrations/001_init.sql  ← schéma SQLite prêt pour Ph11
```

**Données persistées** (`AppData/Roaming/anico-manager/`) :
`settings.json` · `listes.json` · `clients.json` · `fournisseurs.json`

---

## Règles impératives

### 1. Accès fichiers Tauri
```ts
// ✅ TOUJOURS via fs.api.ts
import { getAppDataDir, readTextFile, writeTextFile } from '$lib/api/fs.api';

// ❌ JAMAIS invoke() direct dans un store
invoke('get_app_data_dir')  // NON
```

### 2. Svelte 5
```ts
// ✅ Réactivité complexe
const items = $derived.by(() => list.filter(fn));

// ❌ Retourne la fonction, pas le résultat
const items = $derived(() => list.filter(fn));

// ✅ Store Svelte 4 dans composant
$effect(() => { const u = store.subscribe(v => state = v); return u; });

// ✅ {@const} — enfant direct de {#if}/{#each} UNIQUEMENT
{#each rows as row}
  {@const info = compute(row)}
  <td>{info.label}</td>
{/each}

// ❌ {@const} dans un <element> → parse error
<div>{@const x = …}</div>

// ❌ Opérateur ! dans les expressions de template → parse error
// Utiliser ?? '' ou as string à la place
```

### 3. TailwindCSS v4
```ts
// ✅ Toujours via CSS custom properties
style="color: var(--color-primary)"
class="bg-[var(--color-surface)]"

// ❌ Classes utilitaires Tailwind classiques
class="text-blue-600 bg-slate-800"
```

### 4. TypeScript
- Strict mode — pas de `any`, pas de `as unknown as X`
- Nouveau service → fichier `.test.ts` associé obligatoire
- Nouveau champ sur `Produit`/`Client`/`Fournisseur` → migration dans `load()` du store

---

## Modèles clés

### `Produit` (champs essentiels)
```ts
interface Produit {
  id: string; ordre: number; ref: string; description: string;
  devise: 'CNY' | 'USD' | 'EUR'; pa_devise: number;
  marge: number | null;
  qte_carton: number | null;   // nombre de cartons
  cbm_carton: number | null;   // volume 1 carton m³ (auto si dims ok)
  poids_brut_kg: number | null;
  dim_l_cm: number | null; dim_l2_cm: number | null; dim_h_cm: number | null;
  shape: 'box' | 'cylinder' | 'sphere' | null;
  hs_code: string | null;      // code HS 4-8 chiffres (Ph13)
  notes: string;
}
```

> CBM auto : `dim_l_cm × dim_l2_cm × dim_h_cm / 1_000_000`

### Pattern store (persistance JSON)
```ts
async load(): Promise<void> {
  const dir = await getAppDataDir();
  const file = dir + '/mon-module.json';
  if (await pathExists(file)) {
    const raw = JSON.parse(await readTextFile(file));
    // Migration systématique des champs nouveaux :
    const migrated = raw.map((r: unknown) => ({ nouveauChamp: null, ...(r as MonType) }));
    set(migrated);
  }
}
```

### Pattern nouveau module
```
1. src/lib/services/monModule.ts        ← logique pure testable
2. src/lib/services/monModule.test.ts   ← tests Vitest
3. src/lib/stores/monModule.store.ts    ← writable + load/save via fs.api
4. src/pages/MonModule.svelte           ← page (lazy dans App.svelte)
5. App.svelte                           ← ajouter route + lazy import
6. Sidebar.svelte                       ← ajouter nav item
```

---

## Design tokens

| Token | Hex | Usage |
|-------|-----|-------|
| `--color-primary` | `#2563eb` | Actions, KPI border, sélection |
| `--color-success` | `#16a34a` | Statut OK, taux CNY |
| `--color-warning` | `#f59e0b` | Alertes, statut en cours |
| `--color-danger` | `#dc2626` | Erreurs, statut annulé |
| `--color-bg` | `#0f172a` | Fond global |
| `--color-surface` | `#1e293b` | Sidebar, header |
| `--color-card` | `#243044` | Cartes, inputs, tableaux |
| `--color-border` | `#334155` | Séparateurs |
| `--color-text` | `#f1f5f9` | Texte principal |
| `--color-muted` | `#94a3b8` | Labels, placeholders |

---

## Tests — baseline 159

| Fichier | Tests |
|---------|-------|
| pricing.test.ts | 33 |
| logistique.test.ts | 29 |
| validation.test.ts | 22 |
| freight.test.ts | 23 |
| packing.test.ts | 13 |
| parsing.test.ts | 13 |
| landed-cost.test.ts | 9 |
| indices.test.ts | 9 |
| massive.test.ts | 8 |

Tout nouveau service = nouveau fichier `.test.ts` dans `src/lib/services/`.

---

## Checklist commit

```
☐ npm test     → ≥159 tests pass
☐ npm run lint → 0 erreur
☐ npm run build → sans erreur
☐ Pas de console.log() oubliés
☐ Nouveau champ → migration dans load()
☐ Nouveau service → fichier .test.ts créé
☐ {@const} → dans {#if}/{#each} seulement
☐ $derived.by() non $derived(() => ...)
☐ Fichiers Tauri → via fs.api.ts
```

---

## Problèmes connus

| Problème | Solution |
|----------|----------|
| Port 1420 occupé | `Stop-Process -Id (Get-NetTCPConnection -LocalPort 1420).OwningProcess` |
| Rust 1.85 compat | `cargo update time --precise 0.3.36` dans `src-tauri/` |
| PostCSS conflict | `postcss.config.js` vide à la racine du projet |
| `$derived(() => fn)` inerte | Utiliser `$derived.by(() => fn)` |
| `{@const}` dans `<div>` | Déplacer dans `{#each}`/`{#if}` ou en script |
| `!` non-null dans template | Utiliser `?? ''` ou calculer en `$derived` |

## "re run"

```bash
# Tuer anico-manager.exe + libérer ports 1420/1421 + relancer
Stop-Process -Name anico-manager -Force
Stop-Process -Id (Get-NetTCPConnection -LocalPort 1420 -ErrorAction SilentlyContinue).OwningProcess -Force
npm run tauri:dev
```
