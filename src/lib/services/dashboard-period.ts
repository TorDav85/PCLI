export type DashboardPeriod = '30' | '90' | 'all';

export function modifiedInPeriod(date: string, period: DashboardPeriod, now = Date.now()): boolean {
  if (period === 'all') return true;
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) && timestamp <= now &&
    timestamp >= now - Number(period) * 86_400_000;
}
export interface VolumeMonth {
  month: string;
  cbm: number;
}

/** Volume actuel des listes, regroupé par mois de dernière modification. */
export function volumeByMonth(
  lists: { updated_at: string; produits: { cbm_carton: number | null; qte_carton: number | null }[] }[],
  now = new Date(),
): VolumeMonth[] {
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
    return { month: date.toISOString().slice(0, 7), cbm: 0 };
  });
  const index = new Map(months.map(month => [month.month, month]));
  for (const list of lists) {
    const time = Date.parse(list.updated_at);
    if (!Number.isFinite(time)) continue;
    const month = index.get(new Date(time).toISOString().slice(0, 7));
    if (month) {
      month.cbm += list.produits.reduce((sum, product) =>
        sum + (product.cbm_carton ?? 0) * (product.qte_carton ?? 0), 0);
    }
  }
  return months;
}
