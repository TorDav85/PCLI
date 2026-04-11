# Deploiement Windows multi-PC (ANICO Manager)

Ce guide permet de construire une release une seule fois, puis de la distribuer sur plusieurs postes Windows.

## 1) Construire la release sur le PC build

Depuis la racine du projet :

```powershell
npm run release:windows
```

Ce script fait automatiquement :

1. `npm test`
2. `npm run lint`
3. `npm run check`
4. `npm run build`
5. `npm run tauri:build`
6. copie des artefacts installables dans `release/windows/v<version>/`
7. generation de `SHA256SUMS.txt` et `BUILD_INFO.txt`

## 2) Artefacts a distribuer

Dans `release/windows/v<version>/`, partager :

- le setup `.exe` (NSIS)
- le package `.msi`
- les fichiers `.sig` associes (si presents)
- `SHA256SUMS.txt` pour verification d'integrite

## 3) Installation sur un PC cible

### Prerequis poste cible

- Windows 10/11
- Droits d'installation (admin recommande pour MSI machine-wide)
- WebView2 runtime (souvent deja present sur Windows recents)

### Installation

1. Copier le dossier release localement sur le PC cible.
2. Verifier l'integrite (option recommande) :
   ```powershell
   cd .\v<version>
   Get-FileHash .\ANICO* -Algorithm SHA256
   Get-Content .\SHA256SUMS.txt
   ```
3. Installer via `.exe` (plus simple) ou `.msi` (deploiement IT/GPO).
4. Lancer **ANICO Manager** depuis le menu demarrer.

## 4) Donnees utilisateur et migration

Les donnees locales sont stockees par utilisateur dans :

`C:\Users\<utilisateur>\AppData\Roaming\com.anico.manager\`

Fichiers principaux :

- `anico.db`
- `settings.json`
- `listes.json`
- `clients.json`
- `fournisseurs.json`

Pour migrer un utilisateur d'un PC a un autre :

1. Fermer ANICO Manager sur les deux machines.
2. Copier ce dossier `com.anico.manager` vers le nouveau PC (meme chemin).
3. Relancer l'application.

## 5) Rollback

En cas de probleme apres mise a jour :

1. desinstaller la version en cours
2. reinstaller la version precedente
3. restaurer le dossier `com.anico.manager` depuis backup si necessaire
