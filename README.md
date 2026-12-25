# ANICO Manager

Application desktop de gestion import/pricing.
Stack: **Tauri v2 + Svelte 5 + TypeScript strict + TailwindCSS v4 + Three.js**.

Repo: [TorDav85/manager](https://github.com/TorDav85/manager)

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
- Catalogue de produits avec recherche, images et import sélectif vers une liste

---

## Orchestrateur local de vérification

Pour lancer le serveur web et le suivi des onglets ensemble, utilisez `npm run dev:agents`.
Pour un serveur déjà ouvert ou Tauri, lancez `npm run agents:watch` dans un second terminal.
`npm run agents:check` exécute un contrôle unique et retourne un code d’échec si une vérification échoue.

L’orchestrateur lance des agents de vérification locaux par onglet. Ils contrôlent la compilation client
et les tests métier associés. Les contrôles globaux exécutent les tests, le lint, la vérification
TypeScript/Svelte et la compilation. Le tableau de bord affiche les résultats en développement.
Les rapports et journaux se trouvent dans `.agent-reports/`.
Ces agents sont des processus de contrôle déterministes. Ils ne modifient pas le code et
ne remplacent pas une vérification interactive des vues 3D.

## Catalogue et accès rapide

Le menu Catalogue contient les 1 666 lignes candidates du recensement et 391 vignettes
uniques associées à 688 lignes. Utilisez Ctrl+K pour ouvrir une page ou rechercher un produit.
Sélectionnez des lignes puis créez une liste dans la devise choisie. Les lignes sans prix
dans cette devise sont ignorées. Les dimensions sont copiées uniquement après confirmation
qu’elles décrivent les cartons. Les quantités et poids sources restent en notes.

Les données peuvent inclure plusieurs versions d’un devis. Vérifiez les unités et les
associations d’images avant de les utiliser. Les originaux restent dans le dossier
d’export externe. Pour régénérer les données et vignettes, utilisez
`python scripts/catalogue/prepare.py <dossier-export>` avec Pillow installé.

## Studio de transport

Dans Visualisation, ajoutez plusieurs produits et comparez les chargements dans le Boeing 777F
et les conteneurs 20DV, 40DV et 40HC. Les capacités par produit correspondent à une grille
homogène indicative. Le plan mixte est heuristique et limité à 500 cartons affichés.
Les contours de l’avion, les palettes, le centrage, les contraintes cumulées au sol et les
conditions de manutention doivent être confirmés auprès du transporteur.

Le calcul aérien utilise le volume en cm³ divisé par 6 000. Le calcul cargo au volume utilise
le volume en cm³ divisé par 1 000. Le poids taxable est le maximum du poids brut et du poids
volumétrique de l’expédition. Le coût estimé utilise le tarif saisi par kg facturé.
Les conventions tarifaires et arrondis sont à confirmer auprès du transporteur.
Le maritime FCL se chiffre généralement au conteneur.

Sources des modèles indicatifs

- [Boeing 777F](https://investors.boeing.com/investors/news/press-release-details/2023/Silk-Way-West-Airlines-Takes-Delivery-of-First-Boeing-777-Freighter/default.aspx)
- [ANA Cargo 777F](https://www.anacargo.jp/en/int/specification/b7f.html)
- [Maersk, équipements et dimensions](https://www.maersk.com/~/media_sc9/maersk/local-information/files/europe/greece/import/equipment-flyer.pdf#page=2)
- [IATA, calcul du poids volumétrique](https://www.iata.org/en/publications/newsletters/iata-knowledge-hub/air-cargo-tariffs-and-rules-what-you-need-to-know/)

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
git clone https://github.com/TorDav85/manager.git manager-master
cd manager-master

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
