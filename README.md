# ANICO Manager

Application desktop de gestion import/pricing.
Stack: **Tauri v2 + Svelte 5 + TypeScript strict + TailwindCSS v4 + Three.js**.

Repo: [TorDav85/PCLI](https://github.com/TorDav85/PCLI)
Source applicative: [TorDav85/manager](https://github.com/TorDav85/manager)

---

## Dernier installateur Windows

- Version: `0.1.2`
- EXE (NSIS): [ANICO Manager_0.1.2_x64-setup.exe](release/windows/v0.1.2/nsis/ANICO%20Manager_0.1.2_x64-setup.exe)
- SHA256: `586ab8ff0ca1e1a329a20a6f4bf68bbd372692d7f3c1baf9cc7d0bc8b2692ce2`

---

## Sommaire

1. [Fonctionnalités](#fonctionnalites)
2. [Stack technique](#stack-technique)
3. [Prerequis](#prerequis)
4. [Installation complete (Windows)](#installation-complete-windows)
5. [Lancement](#lancement)
6. [Commandes utiles](#commandes-utiles)
7. [Donnees locales](#donnees-locales)
8. [Etat qualite actuel](#etat-qualite-actuel)
9. [Troubleshooting](#troubleshooting)
10. [Architecture rapide](#architecture-rapide)

---

## Fonctionnalites

- Listes de prix (CRUD, import/export Excel/CSV)
- Calculs pricing/marge
- Fret maritime, aerien, routier
- Landed cost + droits de douane
- Gestion clients/projets
- Catalogue fournisseurs
- Visualisation 3D de chargement (Three.js)
- Dashboard KPI
- Indices financiers

---

## Stack technique

- Frontend: Svelte 5, TypeScript, TailwindCSS v4
- Desktop: Tauri v2 (Rust)
- Persistance: SQLite (`tauri-plugin-sql`) + `settings.json`
- Tests: Vitest
- Lint: ESLint
- Type-check: `svelte-check`

---

## Prerequis

### Obligatoires

- Node.js **20+** (recommande: LTS)
- npm 10+
- Rust stable + Cargo (via [rustup.rs](https://rustup.rs))
- Visual Studio 2022 Build Tools **avec C++** (Windows)

### Windows: composant C++ indispensable

Dans Visual Studio Installer, installer le workload:
- **Desktop development with C++**

Puis verifier:

```powershell
where cl
where link
cargo --version
node -v
npm -v
```

---

## Installation complete (Windows)

```powershell
# 1) Cloner
cd C:\Users\nicov\Desktop
git clone https://github.com/TorDav85/PCLI.git pcli-publish-force
cd pcli-publish-force

# 2) Installer les dependances JS
npm install

# 3) (si necessaire) installer Rust
# https://rustup.rs
```

Si `cargo` n'est pas reconnu, voir [Troubleshooting](#cargo-nest-pas-reconnu).

---

## Lancement

### Dev web seulement

```powershell
npm run dev
```

- URL locale: `http://localhost:1420`

### App desktop Tauri

```powershell
npm run tauri:dev
```

Le script `scripts/run-tauri-dev.cjs`:
- libere les ports 1420/1421
- lance Vite
- puis demarre Tauri via `cargo run`

### Build production frontend

```powershell
npm run build
```

### Build installateur Tauri

```powershell
npm run tauri:build
```

### Build release Windows prete a distribuer

```powershell
npm run release:windows
```

Le detail complet est dans `docs/deploiement-windows.md`.

---

## Commandes utiles

```powershell
npm test
npm run lint
npm run check
npm run build
npm run release:windows
```

Avant merge/PR, lancer au minimum:

```powershell
npm test
npm run lint
npm run check
npm run build
```

---

## Donnees locales

Sous Windows, l'application ecrit dans:

- `C:\Users\<user>\AppData\Roaming\com.anico.manager\anico.db`
- `C:\Users\<user>\AppData\Roaming\com.anico.manager\settings.json`

Base SQLite detectee dans ce projet:
- tables: `listes_prix`, `produits`, `fournisseurs`, `clients`, `projets`, etc.

---

## Etat qualite actuel

Verifie le **8 avril 2026** sur cette copie locale:

- `npm test`: OK, **215 tests passent**
- `npm run lint`: OK (warnings presents, pas d'erreur bloquante)
- `npm run build`: OK
- `npm run check`: **KO** (erreurs TypeScript/Svelte a corriger)

Points bloquants actuels pour `npm run check` (exemples):
- champs manquants sur `Produit` dans `ImportModal.svelte`
- mismatch `Record<ListeTemplate, ColId[]>` dans `ProduitTable.svelte`
- `fournisseur_id` manquant a la creation de liste dans `Listes.svelte`
- plusieurs variables non utilisees et quelques warnings a11y

---

## Troubleshooting

### `cargo` n'est pas reconnu

Installer Rust via rustup, puis rouvrir le terminal:

```powershell
cargo --version
```

Si besoin, ajouter manuellement au `PATH`:

- `%USERPROFILE%\.cargo\bin`

### `link.exe not found`

Installer/activer le workload Visual Studio:
- **Desktop development with C++**

Verifier ensuite:

```powershell
where cl
where link
```

### Port 1420 occupe

```powershell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 1420 -ErrorAction SilentlyContinue).OwningProcess -Force
```

### Relance propre Tauri

```powershell
Stop-Process -Name pcli -Force -ErrorAction SilentlyContinue
Stop-Process -Id (Get-NetTCPConnection -LocalPort 1420 -ErrorAction SilentlyContinue).OwningProcess -Force
Stop-Process -Id (Get-NetTCPConnection -LocalPort 1421 -ErrorAction SilentlyContinue).OwningProcess -Force
npm run tauri:dev
```

---

## Architecture rapide

```text
src/
  pages/         Dashboard, Listes, Clients, Fournisseurs, Visualisation, Fret, Indices
  lib/
    api/         fs.api.ts, db.api.ts
    stores/      produits, clients, fournisseurs, settings, dashboard
    services/    pricing, logistique, parsing, packing, freight, landed-cost, indices...
    components/  UI + panneaux metier + scene 3D
src-tauri/
  src/
    commands/    fs, settings, xlsx
  tauri.conf.json
```

---

## CI

Workflow GitHub: `.github/workflows/ci.yml`

Checks executes:
- `npm ci`
- `npm run lint`
- `npm test`
- `npm run build`

---

## Licence

Projet prive PCLI (adapte selon votre politique de distribution).
