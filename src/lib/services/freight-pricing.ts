import type { MultiCargoItem } from './multi-cargo';

export interface FreightProductMetrics {
  id: string;
  label: string;
  volumeM3: number;
  actualKg: number;
  airVolumetricKg: number;
  cargoVolumetricKg: number;
}

export interface FreightQuote {
  volumetricKg: number;
  taxableKg: number;
  billedKg: number;
  cost: number | null;
  /** Coût par kg réel de marchandise, hors frais additionnels. */
  effectiveRate: number | null;
}

export interface FreightPricing {
  products: FreightProductMetrics[];
  volumeM3: number;
  actualKg: number;
  air: FreightQuote;
  cargo: FreightQuote;
}

/**
 * Estimation de l'expédition entière. Aérien : cm³ / 6 000.
 * Cargo au volume : convention 1 m³ = 1 000 kg.
 * Arrondi supérieur au 0,5 kg en aérien et au kg en cargo.
 */
export function calculateFreightPricing(
  items: MultiCargoItem[], airRate: number | null, cargoRate: number | null,
): FreightPricing {
  for (const rate of [airRate, cargoRate]) {
    if (rate !== null && (!Number.isFinite(rate) || rate < 0)) throw new RangeError('Tarif invalide.');
  }
  const products = items.map((item): FreightProductMetrics => {
    if ([item.lengthCm, item.widthCm, item.heightCm, item.grossKg].some(n => !Number.isFinite(n) || n < 0) ||
      !Number.isSafeInteger(item.quantity) || item.quantity < 0) throw new RangeError('Données marchandise invalides.');
    const cm3 = item.lengthCm * item.widthCm * item.heightCm * item.quantity;
    return { id: item.id, label: item.label, volumeM3: cm3 / 1_000_000,
      actualKg: item.grossKg * item.quantity, airVolumetricKg: cm3 / 6000,
      cargoVolumetricKg: cm3 / 1000 };
  });
  const volumeM3 = products.reduce((sum, p) => sum + p.volumeM3, 0);
  const actualKg = products.reduce((sum, p) => sum + p.actualKg, 0);
  const airKg = products.reduce((sum, p) => sum + p.airVolumetricKg, 0);
  const cargoKg = products.reduce((sum, p) => sum + p.cargoVolumetricKg, 0);
  function quote(volumetricKg: number, step: number, rate: number | null): FreightQuote {
    const taxableKg = Math.max(actualKg, volumetricKg);
    const billedKg = Math.max(0, Math.ceil(taxableKg / step - 1e-10) * step);
    const cost = rate === null ? null : Math.round(billedKg * rate * 100) / 100;
    return { volumetricKg, taxableKg, billedKg, cost,
      effectiveRate: cost !== null && actualKg > 0 ? cost / actualKg : null };
  }
  return { products, volumeM3, actualKg, air: quote(airKg, 0.5, airRate), cargo: quote(cargoKg, 1, cargoRate) };
}
