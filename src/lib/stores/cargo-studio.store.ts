import type { MultiCargoItem } from '../services/multi-cargo';

export interface StudioItem extends MultiCargoItem {
  salePrice: number | null;
  example?: boolean;
  sourceKey?: string;
}

export interface StudioDraft {
  id: string;
  client: string;
  title: string;
  note: string;
  showPrices: boolean;
  airRate: number | null;
  cargoRate: number | null;
  showFreight: boolean;
  containerCode: string;
  items: StudioItem[];
}

export interface SavedStudioDraft {
  updatedAt: string;
  draft: StudioDraft;
}

const KEY = 'pcli-cargo-studio-draft-v1';
const COLLECTION_KEY = 'pcli-cargo-studio-proposals-v1';
let sessionDraft: StudioDraft | null = null;

export const STUDIO_COLORS = ['#438bea', '#e3a34b', '#45b99b', '#a883e6', '#e87583', '#5fb9d5', '#b6a45b'];

export function newStudioDraft(examples = true): StudioDraft {
  return {
    id: crypto.randomUUID(),
    client: '', title: 'Proposition de transport', note: '', showPrices: false, airRate: null, cargoRate: null, showFreight: false, containerCode: '20DV',
    items: examples ? [
      { id: 'example-a', label: 'Produit A · exemple', lengthCm: 60, widthCm: 35, heightCm: 50, grossKg: 44, quantity: 12, color: STUDIO_COLORS[0], salePrice: null, example: true },
      { id: 'example-b', label: 'Produit B · exemple', lengthCm: 40, widthCm: 30, heightCm: 25, grossKg: 12, quantity: 20, color: STUDIO_COLORS[1], salePrice: null, example: true },
    ] : [],
  };
}

export function loadStudioDraft(): StudioDraft {
  if (sessionDraft) return JSON.parse(JSON.stringify(sessionDraft)) as StudioDraft;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as StudioDraft;
      if (typeof saved.client === 'string' && typeof saved.title === 'string' && Array.isArray(saved.items)) {
        return migrateStudioDraft(saved);
      }
    }
  } catch { /* Revenir au brouillon de démonstration. */ }
  return newStudioDraft();
}

export function listStudioDrafts(): SavedStudioDraft[] {
  try {
    const raw = localStorage.getItem(COLLECTION_KEY);
    const entries = raw ? JSON.parse(raw) as SavedStudioDraft[] : [];
    return Array.isArray(entries) ? entries.filter(e => e?.draft?.id && Array.isArray(e.draft.items))
      .map(e => ({ ...e, draft: migrateStudioDraft(e.draft) })) : [];
  } catch { return []; }
}

function migrateStudioDraft(draft: StudioDraft): StudioDraft {
  return { ...draft, id: draft.id || crypto.randomUUID(), airRate: draft.airRate ?? null,
    cargoRate: draft.cargoRate ?? null, showFreight: draft.showFreight ?? false };
}

export function keepStudioDraft(draft: StudioDraft): void {
  sessionDraft = JSON.parse(JSON.stringify(draft)) as StudioDraft;
}

export function saveStudioDraft(draft: StudioDraft): boolean {
  try {
    const entries = listStudioDrafts().filter(e => e.draft.id !== draft.id);
    entries.unshift({ updatedAt: new Date().toISOString(), draft });
    localStorage.setItem(COLLECTION_KEY, JSON.stringify(entries));
    localStorage.setItem(KEY, JSON.stringify(draft));
    keepStudioDraft(draft);
    return true;
  } catch { return false; }
}
