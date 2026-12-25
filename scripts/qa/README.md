# Vérifications locales par onglet

- `npm run agents:check` exécute un cycle et renvoie un code non nul si une vérification échoue.
- `npm run agents:watch` lance un cycle puis surveille les fichiers source et la configuration.
- `npm run dev:agents` démarre Vite et la surveillance ensemble. `npm run dev` reste inchangé pour Tauri.

Ne lancer qu’un orchestrateur à la fois dans un même dossier, car les rapports sont partagés.

Le registre `registry.mjs` associe chaque onglet à sa page et à ses tests Vitest. Chaque worker compile la page pour le navigateur, vérifie son titre dans l’AST et exécute les tests associés. Les vérifications globales exécutent test, lint, check et build. Ces contrôles statiques et métier ne simulent pas les clics, les données Tauri ou WebGL dans un navigateur.

Les résultats sont écrits dans `.agent-reports/summary.json`, puis dans un fichier JSON et un journal par worker. Chaque worker reçoit aussi un fichier `<id>.input.json` avec la date, ses fichiers et les fichiers communs. `changedFiles` contient les fichiers modifiés dans Git au démarrage ou observés depuis le cycle précédent. Sans dépôt Git, seuls les changements observés pendant la surveillance sont disponibles. L’attribution par onglet repose sur les noms des fichiers et les tests du registre. Les fichiers communs sont attribués aux vérifications globales.

Les modifications survenues pendant un cycle déclenchent un nouveau cycle après celui-ci. Les rapports et les fichiers générés sont exclus de la surveillance pour éviter les relances en boucle. Deux workers de page au maximum tournent simultanément.
