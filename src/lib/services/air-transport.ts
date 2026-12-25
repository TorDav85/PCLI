import { planMultiCargo, type MultiCargoItem, type MultiCargoPlan } from './multi-cargo';

export type AircraftKey = 'b777f';

export interface AircraftPreset {
  key: AircraftKey;
  label: string;
  /** Enveloppe rectangulaire de simulation en mm, hors contours du fuselage. */
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  payloadKg: number;
  doorWidthMm: number;
  doorHeightMm: number;
  floorLimitKgM2: number;
  volumeM3: number;
  sourceUrl: string;
  volumeSourceUrl: string;
  floorSourceUrl: string;
  notes: string;
}

export const AIRCRAFT_PRESETS: Record<AircraftKey, AircraftPreset> = {
  b777f: {
    key: 'b777f',
    label: 'Boeing 777F',
    lengthMm: 36_000,
    widthMm: 4_800,
    heightMm: 2_950,
    payloadKg: 107_000,
    doorWidthMm: 3_720,
    doorHeightMm: 3_050,
    floorLimitKgM2: 1_464,
    volumeM3: 518.2,
    sourceUrl: 'https://investors.boeing.com/investors/news/press-release-details/2023/Silk-Way-West-Airlines-Takes-Delivery-of-First-Boeing-777-Freighter/default.aspx',
    volumeSourceUrl: 'https://www.boeing.com/productstory/Commercial_Airplanes_Reference_Guide.pdf',
    floorSourceUrl: 'https://www.anacargo.jp/en/int/specification/b7f.html',
    notes: 'Enveloppe rectangulaire indicative de simulation du pont principal. Volume du pont principal publié par Boeing, charge utile structurelle maximale de l’avion entier. Le contrôle de charge surfacique porte sur chaque colis isolé. Les contours, palettes, charges cumulées au sol, centrage et limites opérationnelles restent à vérifier auprès du transporteur.',
  },
};

export function planAirCargo(items: MultiCargoItem[], aircraft: AircraftKey = 'b777f'): MultiCargoPlan {
  const preset = AIRCRAFT_PRESETS[aircraft];
  // Valider les données d’origine avant de filtrer les colis incompatibles avec la porte.
  planMultiCargo(items.map(item => ({ ...item, quantity: 0 })), preset);
  let requestedCount = 0;
  const compatible = items.map(item => {
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) throw new RangeError('Quantité invalide.');
    requestedCount += item.quantity;
    if (!Number.isSafeInteger(requestedCount)) throw new RangeError('Quantité totale invalide.');
    const fitsDoor = item.heightCm * 10 <= preset.doorHeightMm &&
      Math.min(item.lengthCm, item.widthCm) * 10 <= preset.doorWidthMm;
    const footprintM2 = item.lengthCm * item.widthCm / 10_000;
    const fitsFloor = item.grossKg / footprintM2 <= preset.floorLimitKgM2;
    return { ...item, quantity: fitsDoor && fitsFloor ? item.quantity : 0 };
  });
  const plan = planMultiCargo(compatible, preset);
  return { ...plan, requestedCount, unplacedCount: requestedCount - plan.placedCount };
}
