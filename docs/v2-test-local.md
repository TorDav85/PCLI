# V2 — test local

Le lancement web utilise `npm run dev`. Ouvrir l’adresse affichée par Vite, généralement `http://127.0.0.1:1420/`.
Les données de ce mode sont conservées dans le stockage local du navigateur. Les données de l’application Tauri restent séparées.

## Parcours à essayer

1. Tableau de bord — alterner 30 jours, 90 jours et Tout. Les indicateurs filtrés portent sur les fiches modifiées pendant la période. Le graphique mensuel répartit leur volume actuel selon leur dernière modification.
2. Listes de prix — créer deux listes avec des références communes, puis ouvrir Comparer. Vérifier les prix modifiés, les ajouts, les retraits et les références multiples.
3. Clients — ajouter des projets, les filtrer par statut et rechercher un client par sujet de projet. Vérifier le lien vers une liste de prix.
4. Coût débarqué — lancer un calcul, saisir un taux antidumping par produit et vérifier le total et l’export Excel.
5. Naviguer entre les pages et vérifier la conservation des données après rechargement.

## Vérifications techniques

```powershell
npm test
npm run lint
npm run check
npm run build
```

Cette version reste une application locale. L’hébergement et le partage des données entre utilisateurs ne sont pas inclus.
