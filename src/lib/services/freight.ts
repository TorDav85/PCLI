import portsData from '../components/fret/ports.json';

// ── Types ──────────────────────────────────────────────────────────────────

export interface Port {
  name: string;
  country: string;
  region: string;
}

export interface PortEntry extends Port {
  code: string;
}

export interface EstimateRequest {
  pol: string;
  pod: string;
  container_type: '20GP' | '40GP' | '40HC';
  departure_date: string;
}

export interface SurchargeDetail {
  BAF: number;
  THC: number;
  ECA: number;
}

export interface EstimateResponse {
  pol: string;
  pod: string;
  container_type: string;
  departure_date: string;
  min_rate: number;
  max_rate: number;
  base_rate: number;
  surcharges: SurchargeDetail;
  total: number;
  transit_days: number;
  currency: string;
  data_source: 'live' | 'snapshot';
  proxy_route: string | null;
}

// ── Port search ────────────────────────────────────────────────────────────

const ports = portsData as Record<string, Port>;

export function searchPorts(query: string): PortEntry[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  return Object.entries(ports)
    .filter(([code, port]) =>
      code.toLowerCase().includes(q) ||
      port.name.toLowerCase().includes(q) ||
      port.country.toLowerCase().includes(q)
    )
    .map(([code, port]) => ({ code, ...port }))
    .slice(0, 10);
}

export function getPort(code: string): PortEntry | undefined {
  const port = ports[code.toUpperCase()];
  return port ? { code: code.toUpperCase(), ...port } : undefined;
}

// ── Local estimation engine (offline-first) ────────────────────────────────

/**
 * Deterministic hash (djb2) — same inputs always produce the same estimate.
 */
function strHash(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return Math.abs(h);
}

/**
 * Base rate table by route (USD, 20GP):
 *   [min, max, transitDays]
 */
const ROUTE_RATES: Record<string, [number, number, number]> = {
  'Asia-Europe':       [1100, 2000, 30],
  'Europe-Asia':       [900,  1700, 30],
  'Asia-Americas':     [900,  1700, 25],
  'Americas-Asia':     [900,  1700, 25],
  'Europe-Americas':   [700,  1300, 14],
  'Americas-Europe':   [700,  1300, 14],
  'Asia-Asia':         [250,  700,  8],
  'Europe-Europe':     [300,  600,  6],
  'Americas-Americas': [400,  800,  10],
};

const CONTAINER_MULT: Record<string, number> = {
  '20GP': 1.0,
  '40GP': 1.75,
  '40HC': 1.9,
};

/**
 * Estimate freight cost locally — no network call required.
 * Uses deterministic hashing for stable results on the same route.
 */
export function estimateFreight(req: EstimateRequest): EstimateResponse {
  const polPort   = getPort(req.pol);
  const podPort   = getPort(req.pod);
  const polRegion = polPort?.region ?? 'Asia';
  const podRegion = podPort?.region ?? 'Europe';

  const routeKey = `${polRegion}-${podRegion}`;
  const [minRate, maxRate, baseDays] = ROUTE_RATES[routeKey] ?? [600, 1300, 20];

  // Deterministic variation on the route (stable per POL+POD pair)
  const routeSeed = strHash(req.pol + req.pod);
  const spread    = (routeSeed % 1000) / 1000; // 0–1, 3-decimal precision

  const mult          = CONTAINER_MULT[req.container_type] ?? 1.0;
  const base_rate     = Math.round((minRate + spread * (maxRate - minRate)) * mult);
  const min_rate      = Math.round(minRate * mult);
  const max_rate      = Math.round(maxRate * mult);

  // Surcharges
  const BAF = Math.round(base_rate * 0.22);
  const THC = 130; // Combined origin + destination terminal handling
  const ECA = polRegion === 'Europe' || podRegion === 'Europe' ||
              polRegion === 'Americas' || podRegion === 'Americas'
    ? 80 : 0;

  const total = base_rate + BAF + THC + ECA;

  // Transit time: ±2 days based on departure date
  const dateSeed   = strHash(req.departure_date);
  const dayVariance = (dateSeed % 5) - 2;
  const transit_days = Math.max(3, baseDays + dayVariance);

  return {
    pol:            req.pol,
    pod:            req.pod,
    container_type: req.container_type,
    departure_date: req.departure_date,
    min_rate,
    max_rate,
    base_rate,
    surcharges: { BAF, THC, ECA },
    total,
    transit_days,
    currency:    'USD',
    data_source: 'snapshot',
    proxy_route: null,
  };
}
