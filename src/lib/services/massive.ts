/**
 * Service Massive.com (ex-Polygon.io) — données forex et métaux précieux.
 * https://massive.com/docs/rest
 * Clé API configurée dans les Paramètres de l'application.
 */

export type ForexPeriodId = '1M' | '6M' | '1Y' | '5Y';

export interface ForexPairMeta {
  ticker: string;
  label: string;
  base: string;
  quote: string;
  /** Unité affichée dans le graphique (ex: "USD/oz" pour les métaux) */
  unit: string;
  /** Catégorie pour le filtrage dans l'UI */
  category: 'forex' | 'metals';
  /** Couleur du graphique */
  color: string;
  description: string;
}

export interface ForexPoint {
  date: string;  // YYYY-MM-DD
  value: number; // close price
}

export interface ForexData {
  pair: ForexPairMeta;
  points: ForexPoint[];
  latestValue: number | null;
  latestDate: string | null;
  /** Variation % sur la période */
  variation: number | null;
  /** Variation absolue sur la période */
  variationAbs: number | null;
}

export interface MassiveServiceError {
  type: 'network' | 'parse' | 'auth' | 'empty' | 'no_key';
  message: string;
}

// ---------------------------------------------------------------------------
// Catalogue des paires forex (pertinentes pour l'import/négoce)
// ---------------------------------------------------------------------------

export const FOREX_PAIRS: Record<string, ForexPairMeta> = {

  // ── Devises ──────────────────────────────────────────────────────────────

  'C:EURCNY': {
    ticker: 'C:EURCNY',
    label: 'EUR / CNY',
    base: 'EUR', quote: 'CNY', unit: 'CNY', color: '#2563eb',
    category: 'forex',
    description: 'Euro / Yuan chinois — paire principale pour le sourcing Chine',
  },
  'C:EURUSD': {
    ticker: 'C:EURUSD',
    label: 'EUR / USD',
    base: 'EUR', quote: 'USD', unit: 'USD', color: '#3b82f6',
    category: 'forex',
    description: 'Euro / Dollar américain — référence mondiale du commerce',
  },
  'C:USDCNY': {
    ticker: 'C:USDCNY',
    label: 'USD / CNY',
    base: 'USD', quote: 'CNY', unit: 'CNY', color: '#6366f1',
    category: 'forex',
    description: 'Dollar / Yuan — factures USD fréquentes en Chine',
  },
  'C:EURJPY': {
    ticker: 'C:EURJPY',
    label: 'EUR / JPY',
    base: 'EUR', quote: 'JPY', unit: 'JPY', color: '#8b5cf6',
    category: 'forex',
    description: 'Euro / Yen japonais',
  },
  'C:EURVND': {
    ticker: 'C:EURVND',
    label: 'EUR / VND',
    base: 'EUR', quote: 'VND', unit: 'VND', color: '#ec4899',
    category: 'forex',
    description: 'Euro / Dong vietnamien — sourcing Vietnam',
  },
  'C:EURINR': {
    ticker: 'C:EURINR',
    label: 'EUR / INR',
    base: 'EUR', quote: 'INR', unit: 'INR', color: '#f97316',
    category: 'forex',
    description: 'Euro / Roupie indienne — sourcing Inde',
  },
  'C:EURTRY': {
    ticker: 'C:EURTRY',
    label: 'EUR / TRY',
    base: 'EUR', quote: 'TRY', unit: 'TRY', color: '#ef4444',
    category: 'forex',
    description: 'Euro / Livre turque — sourcing Turquie',
  },
  'C:EURMAD': {
    ticker: 'C:EURMAD',
    label: 'EUR / MAD',
    base: 'EUR', quote: 'MAD', unit: 'MAD', color: '#10b981',
    category: 'forex',
    description: 'Euro / Dirham marocain — sourcing Maroc',
  },

  // ── Métaux précieux ───────────────────────────────────────────────────────
  // Cotés en USD par once troy (XAU/XAG/XPT/XPD = forex pairs vs USD)

  'C:XAUUSD': {
    ticker: 'C:XAUUSD',
    label: 'Or (Gold · XAU)',
    base: 'XAU', quote: 'USD', unit: 'USD/oz', color: '#f59e0b',
    category: 'metals',
    description: 'Prix de l\'or en USD par once troy (31,1 g) — valeur refuge mondiale, joaillerie, électronique',
  },
  'C:XAGUSD': {
    ticker: 'C:XAGUSD',
    label: 'Argent (Silver · XAG)',
    base: 'XAG', quote: 'USD', unit: 'USD/oz', color: '#94a3b8',
    category: 'metals',
    description: 'Prix de l\'argent en USD par once troy — usage industriel (électronique, photovoltaïque) et réserve de valeur',
  },
  'C:XPTUSD': {
    ticker: 'C:XPTUSD',
    label: 'Platine (Platinum · XPT)',
    base: 'XPT', quote: 'USD', unit: 'USD/oz', color: '#e2e8f0',
    category: 'metals',
    description: 'Prix du platine en USD par once troy — catalyseurs automobiles, joaillerie, hydrogène',
  },
  'C:XPDUSD': {
    ticker: 'C:XPDUSD',
    label: 'Palladium (XPD)',
    base: 'XPD', quote: 'USD', unit: 'USD/oz', color: '#a78bfa',
    category: 'metals',
    description: 'Prix du palladium en USD par once troy — catalyseurs automobiles essence/hybrides',
  },
};

// ---------------------------------------------------------------------------
// Helpers (exportés pour les tests)
// ---------------------------------------------------------------------------

const MASSIVE_BASE = 'https://api.massive.com';

type RawResult = { t: number; c: number };

interface PeriodParams {
  timespan: string;
  from: string;
  to: string;
  limit: number;
}

function periodToParams(period: ForexPeriodId): PeriodParams {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const from = new Date(now);

  switch (period) {
    case '1M':
      from.setMonth(from.getMonth() - 1);
      return { timespan: 'day', from: from.toISOString().slice(0, 10), to, limit: 35 };
    case '6M':
      from.setMonth(from.getMonth() - 6);
      return { timespan: 'day', from: from.toISOString().slice(0, 10), to, limit: 185 };
    case '1Y':
      from.setFullYear(from.getFullYear() - 1);
      return { timespan: 'week', from: from.toISOString().slice(0, 10), to, limit: 55 };
    case '5Y':
      from.setFullYear(from.getFullYear() - 5);
      return { timespan: 'month', from: from.toISOString().slice(0, 10), to, limit: 65 };
  }
}

/** Convertit les résultats bruts Polygon/Massive en ForexPoint[] triés */
export function mapMassivePoints(results: RawResult[]): ForexPoint[] {
  return results
    .filter(r => r.t && typeof r.c === 'number' && isFinite(r.c))
    .map(r => ({
      date: new Date(r.t).toISOString().slice(0, 10),
      value: r.c,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Calcule le dernier cours et la variation sur la période complète */
export function computeForexLatest(points: ForexPoint[]): {
  latestValue: number | null;
  latestDate: string | null;
  variation: number | null;
  variationAbs: number | null;
} {
  if (points.length === 0) {
    return { latestValue: null, latestDate: null, variation: null, variationAbs: null };
  }

  const last = points[points.length - 1];
  const first = points.length > 1 ? points[0] : null;

  const variationAbs = first ? +(last.value - first.value).toFixed(4) : null;
  const variation =
    first && first.value !== 0
      ? +(((last.value - first.value) / first.value) * 100).toFixed(2)
      : null;

  return { latestValue: last.value, latestDate: last.date, variation, variationAbs };
}

// ---------------------------------------------------------------------------
// Requête principale
// ---------------------------------------------------------------------------

export async function fetchForex(
  ticker: string,
  period: ForexPeriodId,
  apiKey: string,
  signal?: AbortSignal,
): Promise<ForexData> {
  if (!apiKey.trim()) {
    throw {
      type: 'no_key',
      message: 'Clé API Massive.com manquante — configurez-la dans les Paramètres',
    } as MassiveServiceError;
  }

  const meta = FOREX_PAIRS[ticker];
  if (!meta) {
    throw { type: 'empty', message: `Paire inconnue : ${ticker}` } as MassiveServiceError;
  }

  const { timespan, from, to, limit } = periodToParams(period);
  const url =
    `${MASSIVE_BASE}/v2/aggs/ticker/${ticker}/range/1/${timespan}/${from}/${to}` +
    `?adjusted=true&sort=asc&limit=${limit}&apiKey=${apiKey}`;

  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw {
      type: 'network',
      message: 'Impossible de joindre api.massive.com',
    } as MassiveServiceError;
  }

  if (response.status === 401 || response.status === 403) {
    throw {
      type: 'auth',
      message: 'Clé API Massive.com invalide ou accès refusé',
    } as MassiveServiceError;
  }

  if (!response.ok) {
    throw {
      type: 'network',
      message: `Erreur HTTP ${response.status}`,
    } as MassiveServiceError;
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw { type: 'parse', message: 'Réponse API invalide' } as MassiveServiceError;
  }

  const body = json as { status?: string; results?: RawResult[]; resultsCount?: number };

  if (!Array.isArray(body.results) || body.results.length === 0) {
    throw {
      type: 'empty',
      message: 'Aucune donnée pour cette paire sur la période sélectionnée',
    } as MassiveServiceError;
  }

  const points = mapMassivePoints(body.results);
  const { latestValue, latestDate, variation, variationAbs } = computeForexLatest(points);

  return { pair: meta, points, latestValue, latestDate, variation, variationAbs };
}
