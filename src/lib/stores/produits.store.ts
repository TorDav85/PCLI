import { writable, derived } from 'svelte/store';
import { dbApi } from '$lib/api/db.api';
import { IS_TAURI } from '$lib/utils/platform';
import { logger } from '$lib/utils/logger';

export interface Produit {
  id: string; ordre: number; ref: string; description: string; devise: string; pa_devise: number;
  marge: number | null; qte_carton: number | null; qte_unite_ctn: number | null; cbm_carton: number | null; poids_brut_kg: number | null;
  dim_l_cm: number | null; dim_l2_cm: number | null; dim_h_cm: number | null; moq: number | null; notes: string;
  shape: "box" | "cylinder" | "sphere" | null;
  /** Template boissons : goût / arôme (ex: Cola, Orange) */
  gout: string | null;
  /** Template vêtements / chaussures : taille ou pointure (ex: M, XL, 42) */
  taille: string | null;
  /** Code SH/HS à 6 chiffres pour les droits de douane EU (ex: "220210" = boissons) */
  hs_code: string | null;
  /** Carton fragile : placé en dernier dans la visualisation 3D (dessus) */
  fragile: boolean;
}

export type ListeTemplate =
  | 'standard'
  | 'boissons' | 'vetements' | 'chaussures'
  | 'tapis' | 'logi' | 'medical'
  // High-Tech
  | 'electronique' | 'informatique' | 'audio' | 'photo_video' | 'gaming'
  // Beauté / Santé
  | 'beaute_cosmetiques' | 'sante_parapharmacie'
  // Maison
  | 'maison_deco' | 'ameublement' | 'eclairage' | 'cuisine' | 'literie'
  // Mode
  | 'bijoux_montres' | 'sacs_bagagerie'
  // Sport
  | 'sport_fitness' | 'camping_outdoor'
  // Enfants / Animaux
  | 'jouets' | 'bebe' | 'animaux'
  // Divers
  | 'auto_moto' | 'jardinage' | 'bricolage_outils' | 'papeterie_bureau' | 'livres';

export interface ListePrix {
  id: string; titre: string; template: ListeTemplate;
  devise: string; marge_globale: number; produits: Produit[];
  /** Identifiant du fournisseur associé à cette liste (Ph12) */
  fournisseur_id: string | null;
  created_at: string; updated_at: string;
}

// ─── Type guards pour la migration localStorage (web mode) ───────────────────

/** Vérifie les champs minimaux d'une ListePrix brute (données JSON non typées). */
function isRawListe(l: unknown): l is Record<string, unknown> {
  if (typeof l !== 'object' || l === null) return false;
  const o = l as Record<string, unknown>;
  return typeof o['id'] === 'string' && typeof o['titre'] === 'string';
}

/** Vérifie les champs obligatoires d'un Produit brut (ref, description). */
function isRawProduit(p: unknown): p is Record<string, unknown> {
  if (typeof p !== 'object' || p === null) return false;
  const o = p as Record<string, unknown>;
  return typeof o['ref'] === 'string' && typeof o['description'] === 'string';
}

// ─────────────────────────────────────────────────────────────────────────────

const WEB_KEY = 'anico_listes_web';
let saveTimer: ReturnType<typeof setTimeout> | null = null;

async function persistListes(listes: ListePrix[]) {
  try {
    if (IS_TAURI) {
      // Ph11 : persistance SQLite
      await dbApi.saveAllListes(listes);
    } else {
      localStorage.setItem(WEB_KEY, JSON.stringify(listes));
    }
  } catch (err) { logger.error('[produits] save failed:', err); }
}

function scheduleSave(listes: ListePrix[]) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void persistListes(listes); }, 500);
}

const MAX_UNDO = 30;
const _undoDepth = writable(0);
/** Nombre d'actions annulables disponibles */
export const undoDepth = derived(_undoDepth, n => n);

function createProduitsStore() {
  const { subscribe, set, update } = writable<ListePrix[]>([]);
  const undoStack: ListePrix[][] = [];

  function mut(fn: (listes: ListePrix[]) => ListePrix[]) {
    let next: ListePrix[] = [];
    update((l) => {
      undoStack.push(structuredClone(l));
      if (undoStack.length > MAX_UNDO) undoStack.shift();
      _undoDepth.set(undoStack.length);
      next = fn(l);
      return next;
    });
    scheduleSave(next);
  }

  return {
    subscribe, set,

    undo() {
      if (undoStack.length === 0) return;
      const prev = undoStack.pop()!;
      _undoDepth.set(undoStack.length);
      set(prev);
      scheduleSave(prev);
    },

    async load(): Promise<void> {
      try {
        if (IS_TAURI) {
          // Ph11 : chargement SQLite (init + migration JSON one-shot)
          await dbApi.init();
          const listes = await dbApi.loadAllListes();
          set(listes);
        } else {
          const raw = localStorage.getItem(WEB_KEY);
          if (!raw) { set([]); return; }
          const parsed = JSON.parse(raw) as unknown[];
          const migrated = parsed
            .filter((l): l is Record<string, unknown> => {
              if (isRawListe(l)) return true;
              logger.warn('[produits] liste ignorée (structure invalide) :', l);
              return false;
            })
            .map((l) => ({
              fournisseur_id: null,
              ...l,
              produits: (Array.isArray(l['produits']) ? (l['produits'] as unknown[]) : [])
                .filter((p): p is Record<string, unknown> => {
                  if (isRawProduit(p)) return true;
                  logger.warn('[produits] produit ignoré (structure invalide) :', p);
                  return false;
                })
                .map((p) => ({ hs_code: null, fragile: false, qte_unite_ctn: null, ...p })),
            })) as ListePrix[];
          set(migrated);
        }
      } catch (err) { logger.error('[produits] load failed:', err); set([]); }
    },

    addListe(liste: Omit<ListePrix, 'id' | 'created_at' | 'updated_at'>): ListePrix {
      const now = new Date().toISOString();
      const n: ListePrix = {
        ...liste,
        id: crypto.randomUUID(),
        created_at: now,
        updated_at: now,
      };
      mut((l) => [...l, n]); return n;
    },
    removeListe(id: string) { mut((l) => l.filter((x) => x.id !== id)); },
    duplicateListe(id: string): ListePrix | null {
      let copy: ListePrix | null = null;
      mut((l) => {
        const src = l.find((x) => x.id === id);
        if (!src) return l;
        const now = new Date().toISOString();
        copy = {
          ...src,
          id: crypto.randomUUID(),
          titre: `${src.titre} (copie)`,
          created_at: now,
          updated_at: now,
          produits: src.produits.map((p) => ({ ...p, id: crypto.randomUUID() })),
        };
        return [...l, copy];
      });
      return copy;
    },
    updateListe(id: string, partial: Partial<Omit<ListePrix, 'id' | 'created_at' | 'produits'>>) {
      mut((l) => l.map((x) => x.id === id ? { ...x, ...partial, updated_at: new Date().toISOString() } : x));
    },
    addProduit(listeId: string, produit: Omit<Produit, 'id' | 'ordre'>): Produit {
      let np!: Produit;
      mut((l) => l.map((x) => {
        if (x.id !== listeId) return x;
        const ordre = x.produits.length ? Math.max(...x.produits.map((p) => p.ordre)) + 1 : 1;
        np = { ...produit, id: crypto.randomUUID(), ordre };
        return { ...x, produits: [...x.produits, np], updated_at: new Date().toISOString() };
      }));
      return np;
    },
    addProduits(listeId: string, produits: Omit<Produit, 'id' | 'ordre'>[]) {
      mut((l) => l.map((x) => {
        if (x.id !== listeId) return x;
        let ordre = x.produits.length ? Math.max(...x.produits.map((p) => p.ordre)) + 1 : 1;
        const arr = produits.map((p) => ({ ...p, id: crypto.randomUUID(), ordre: ordre++ }));
        return { ...x, produits: [...x.produits, ...arr], updated_at: new Date().toISOString() };
      }));
    },
    updateProduit(listeId: string, produitId: string, partial: Partial<Produit>) {
      mut((l) => l.map((x) => x.id !== listeId ? x : {
        ...x, produits: x.produits.map((p) => p.id === produitId ? { ...p, ...partial } : p),
        updated_at: new Date().toISOString(),
      }));
    },
    removeProduit(listeId: string, produitId: string) {
      mut((l) => l.map((x) => x.id !== listeId ? x : {
        ...x, produits: x.produits.filter((p) => p.id !== produitId),
        updated_at: new Date().toISOString(),
      }));
    },
  };
}

export const produitsStore = createProduitsStore();
