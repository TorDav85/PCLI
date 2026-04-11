/**
 * Service indices de prix — World Bank Open Data API
 * Aucune clé API requise.
 * https://datahelpdesk.worldbank.org/knowledgebase/articles/889392
 */

export type PeriodId = '5Y' | '10Y' | '20Y' | 'max';

export interface IndicatorMeta {
  id: string;
  label: string;
  unit: string;
  description: string;
}

/** Un point de données annuel */
export interface IndicePoint {
  /** Format YYYY-01-01 (compatible lightweight-charts) */
  date: string;
  value: number | null;
}

export interface IndiceData {
  indicator: IndicatorMeta;
  countryCode: string;
  countryLabel: string;
  points: IndicePoint[];
  latestValue: number | null;
  latestDate: string | null;
  /** Différence entre la dernière et l'avant-dernière valeur non-nulle */
  variation1Y: number | null;
}

export interface IndiceServiceError {
  type: 'network' | 'parse' | 'empty' | 'api';
  message: string;
}

// ---------------------------------------------------------------------------
// Catalogue des indicateurs
// ---------------------------------------------------------------------------

export const INDICATORS: Record<string, IndicatorMeta> = {
  'FP.CPI.TOTL.ZG': {
    id: 'FP.CPI.TOTL.ZG',
    label: 'Inflation (IPC)',
    unit: '%/an',
    description: "Variation annuelle de l'indice des prix à la consommation (IPC)",
  },
  'FP.CPI.TOTL': {
    id: 'FP.CPI.TOTL',
    label: 'Indice des prix conso. (IPC)',
    unit: 'base 2010=100',
    description: 'Indice des prix à la consommation, base 2010 = 100',
  },
  'NY.GDP.DEFL.KD.ZG': {
    id: 'NY.GDP.DEFL.KD.ZG',
    label: 'Déflateur du PIB',
    unit: '%/an',
    description: "Variation annuelle du déflateur du PIB — proxy de l'inflation générale",
  },
  'PX.REX.REER': {
    id: 'PX.REX.REER',
    label: 'Taux de change effectif réel',
    unit: 'indice (2010=100)',
    description: 'Taux de change effectif réel — compétitivité-prix vis-à-vis des partenaires commerciaux',
  },
};

// ---------------------------------------------------------------------------
// Catalogue des pays (pertinents pour l'import/négoce)
// ---------------------------------------------------------------------------

export const COUNTRIES: Record<string, string> = {
  CN: 'Chine',
  FR: 'France',
  US: 'États-Unis',
  DE: 'Allemagne',
  JP: 'Japon',
  VN: 'Vietnam',
  IN: 'Inde',
  BD: 'Bangladesh',
  TR: 'Turquie',
  MA: 'Maroc',
};

// ---------------------------------------------------------------------------
// Helpers (exportés pour les tests)
// ---------------------------------------------------------------------------

const WORLD_BANK_BASE = 'https://api.worldbank.org/v2';

type RawRow = { date: string; value: number | null; country?: { value: string } };

/** Convertit les lignes brutes World Bank en IndicePoint[] triés chronologiquement */
export function mapWorldBankPoints(
  raw: Array<{ date: string; value: number | null }>,
): IndicePoint[] {
  return raw
    .filter(r => /^\d{4}$/.test(r.date))
    .map(r => ({ date: r.date + '-01-01', value: r.value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Retourne la dernière valeur non-nulle et la variation sur 1 période */
export function computeLatest(points: IndicePoint[]): {
  latestValue: number | null;
  latestDate: string | null;
  variation1Y: number | null;
} {
  const valid = points.filter(p => p.value !== null);
  if (valid.length === 0) return { latestValue: null, latestDate: null, variation1Y: null };

  const last = valid[valid.length - 1];
  const prev = valid.length > 1 ? valid[valid.length - 2] : null;

  return {
    latestValue: last.value,
    latestDate: last.date,
    variation1Y:
      prev !== null && prev.value !== null ? +(last.value! - prev.value).toFixed(2) : null,
  };
}

function periodToYears(period: PeriodId): number {
  switch (period) {
    case '5Y':
      return 5;
    case '10Y':
      return 10;
    case '20Y':
      return 20;
    case 'max':
      return 60;
  }
}

// ---------------------------------------------------------------------------
// Requête principale
// ---------------------------------------------------------------------------

export async function fetchIndice(
  indicatorId: string,
  countryCode: string,
  period: PeriodId,
  signal?: AbortSignal,
): Promise<IndiceData> {
  const meta = INDICATORS[indicatorId];
  if (!meta) {
    throw { type: 'api', message: `Indicateur inconnu : ${indicatorId}` } as IndiceServiceError;
  }

  const years = periodToYears(period);
  const toYear = new Date().getFullYear();
  const fromYear = toYear - years;
  const perPage = years + 5;

  const url =
    `${WORLD_BANK_BASE}/country/${countryCode}/indicator/${indicatorId}` +
    `?format=json&date=${fromYear}:${toYear}&per_page=${perPage}&mrv=${perPage}`;

  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw {
      type: 'network',
      message: 'Impossible de joindre api.worldbank.org',
    } as IndiceServiceError;
  }

  if (!response.ok) {
    throw { type: 'network', message: `Erreur HTTP ${response.status}` } as IndiceServiceError;
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw { type: 'parse', message: 'Réponse API invalide' } as IndiceServiceError;
  }

  // World Bank renvoie toujours [pageMeta, data[]]
  if (!Array.isArray(json) || json.length < 2 || !Array.isArray(json[1])) {
    throw {
      type: 'empty',
      message: 'Aucune donnée disponible pour cet indicateur',
    } as IndiceServiceError;
  }

  const rows = json[1] as RawRow[];
  if (rows.length === 0) {
    throw { type: 'empty', message: 'Aucune donnée sur cette période' } as IndiceServiceError;
  }

  const countryLabel = rows[0]?.country?.value ?? (COUNTRIES[countryCode] ?? countryCode);
  const points = mapWorldBankPoints(rows);
  const { latestValue, latestDate, variation1Y } = computeLatest(points);

  return { indicator: meta, countryCode, countryLabel, points, latestValue, latestDate, variation1Y };
}
