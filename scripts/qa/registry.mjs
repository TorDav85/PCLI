// Chaque page est compilée côté client avec ses tests métier.
export const pages = [
  { id: 'dashboard', label: 'Tableau de bord', page: 'Dashboard', title: 'Dashboard', tests: ['dashboard-period'] },
  { id: 'catalogue', label: 'Catalogue', page: 'Catalogue', title: 'Catalogue', tests: ['catalogue'] },
  { id: 'listes', label: 'Listes de prix', page: 'Listes', title: 'Listes de prix', tests: ['pricing', 'parsing', 'comparaison-listes', 'landed-cost'] },
  { id: 'clients', label: 'Clients', page: 'Clients', title: 'Clients', tests: ['validation'] },
  { id: 'fournisseurs', label: 'Fournisseurs', page: 'Fournisseurs', title: 'Fournisseurs', tests: ['fournisseurs-filtre'] },
  { id: 'visualisation', label: 'Chargement 3D', page: 'Visualisation', title: 'Visualisation 3D', tests: ['packing', 'pallet-preview', 'cargo-preview', 'multi-cargo', 'sea-transport', 'air-transport', 'transport-capacity'] },
  { id: 'fret', label: 'Fret', page: 'Fret', title: 'Fret', tests: ['freight', 'freight-pricing'] },
  { id: 'indices', label: 'Indices de prix', page: 'Indices', title: 'Indices de prix', tests: ['indices'] },
];
