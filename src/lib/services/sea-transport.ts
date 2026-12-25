import { planMultiCargo, type MultiCargoItem, type MultiCargoPlan } from './multi-cargo';

export type SeaContainerCode = '20DV' | '40DV' | '40HC';

export interface SeaContainerModel {
  label: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  payloadKg: number;
  doorWidthMm: number;
  doorHeightMm: number;
  sourceUrl: string;
  notes: string;
}

const sourceUrl = 'https://www.maersk.com/~/media_sc9/maersk/local-information/files/europe/greece/import/equipment-flyer.pdf#page=2';
const notes = 'Dimensions indicatives. Vérifier la fiche et la plaque du conteneur effectivement fourni.';

export const CONTAINER_MODELS: Record<SeaContainerCode, SeaContainerModel> = {
  '20DV': { label: '20 pieds standard', lengthMm: 5898, widthMm: 2352, heightMm: 2393,
    payloadKg: 28300, doorWidthMm: 2340, doorHeightMm: 2280, sourceUrl, notes },
  '40DV': { label: '40 pieds standard', lengthMm: 12032, widthMm: 2352, heightMm: 2393,
    payloadKg: 28870, doorWidthMm: 2340, doorHeightMm: 2280, sourceUrl, notes },
  '40HC': { label: '40 pieds High Cube', lengthMm: 12032, widthMm: 2352, heightMm: 2698,
    payloadKg: 28690, doorWidthMm: 2340, doorHeightMm: 2585, sourceUrl, notes },
};

/** Planifie les cartons debout pouvant franchir la porte dans au moins une orientation horizontale. */
export function planSeaCargo(items: MultiCargoItem[], code: SeaContainerCode): MultiCargoPlan {
  const model = CONTAINER_MODELS[code];
  if (!model) throw new RangeError('Conteneur inconnu.');
  const ids = new Set<string>();
  const eligible: MultiCargoItem[] = [];
  let excludedCount = 0;
  for (const item of items) {
    if (!item.id || ids.has(item.id) || !Number.isSafeInteger(item.quantity) || item.quantity < 0 ||
      [item.lengthCm, item.widthCm, item.heightCm].some(n => !Number.isFinite(n) || n <= 0) ||
      !Number.isFinite(item.grossKg) || item.grossKg < 0) throw new RangeError('Marchandise invalide.');
    ids.add(item.id);
    const narrowSide = Math.min(item.lengthCm, item.widthCm) * 10;
    if (narrowSide <= model.doorWidthMm && item.heightCm * 10 <= model.doorHeightMm) {
      eligible.push(item);
    } else {
      excludedCount += item.quantity;
    }
  }
  const result = planMultiCargo(eligible, model);
  const requestedCount = result.requestedCount + excludedCount;
  if (!Number.isSafeInteger(requestedCount)) throw new RangeError('Quantité totale invalide.');
  return { ...result, requestedCount, unplacedCount: requestedCount - result.placedCount };
}
