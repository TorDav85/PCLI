export const ROUTE_IDS = ['dashboard', 'catalogue', 'listes', 'clients', 'fournisseurs', 'visualisation', 'fret', 'indices'] as const;
export type RouteId = typeof ROUTE_IDS[number];

export function isRouteId(value: string): value is RouteId {
  return ROUTE_IDS.some(route => route === value);
}
