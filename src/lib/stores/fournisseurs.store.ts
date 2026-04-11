import { writable } from 'svelte/store';
import { dbApi } from '$lib/api/db.api';
import { IS_TAURI } from '$lib/utils/platform';
import { logger } from '$lib/utils/logger';

// ── Types ──────────────────────────────────────────────────────────────────

/** 22 catégories métier pour filtrer/organiser les fournisseurs */
export type CategorieMetier =
  | 'alimentaire'        | 'boissons'            | 'confiserie'
  | 'mode_vetements'     | 'chaussures'          | 'bijoux_accessoires'
  | 'maison_deco'        | 'ameublement'         | 'eclairage'
  | 'electronique'       | 'informatique'        | 'audio_video'
  | 'sport_loisirs'      | 'beaute_cosmetiques'  | 'sante_pharmacie'
  | 'jouets_enfants'     | 'emballage_packaging' | 'industrie_btp'
  | 'auto_moto'          | 'papeterie_bureau'    | 'jardinage_outdoor'
  | 'animaux'            | 'autre';

export const CATEGORIES: Record<CategorieMetier, { label: string; color: string; emoji: string; theme: string }> = {
  alimentaire:         { label: 'Alimentaire',        color: '#16a34a', emoji: '🥫', theme: 'Agro-alimentaire' },
  boissons:            { label: 'Boissons',           color: '#2563eb', emoji: '🥤', theme: 'Agro-alimentaire' },
  confiserie:          { label: 'Confiserie',         color: '#f59e0b', emoji: '🍬', theme: 'Agro-alimentaire' },
  mode_vetements:      { label: 'Mode / Vêtements',  color: '#9333ea', emoji: '👗', theme: 'Mode & Textile' },
  chaussures:          { label: 'Chaussures',         color: '#c026d3', emoji: '👟', theme: 'Mode & Textile' },
  bijoux_accessoires:  { label: 'Bijoux',             color: '#ca8a04', emoji: '💍', theme: 'Mode & Textile' },
  maison_deco:         { label: 'Maison / Déco',     color: '#ea580c', emoji: '🏠', theme: 'Maison' },
  ameublement:         { label: 'Ameublement',        color: '#92400e', emoji: '🛋️', theme: 'Maison' },
  eclairage:           { label: 'Éclairage',          color: '#d97706', emoji: '💡', theme: 'Maison' },
  electronique:        { label: 'Électronique',       color: '#0891b2', emoji: '📱', theme: 'Tech' },
  informatique:        { label: 'Informatique',       color: '#0284c7', emoji: '💻', theme: 'Tech' },
  audio_video:         { label: 'Audio / Vidéo',     color: '#7c3aed', emoji: '🎵', theme: 'Tech' },
  sport_loisirs:       { label: 'Sport / Loisirs',   color: '#059669', emoji: '⚽', theme: 'Sport & Loisirs' },
  beaute_cosmetiques:  { label: 'Beauté',             color: '#db2777', emoji: '💄', theme: 'Santé & Beauté' },
  sante_pharmacie:     { label: 'Santé',              color: '#0f766e', emoji: '💊', theme: 'Santé & Beauté' },
  jouets_enfants:      { label: 'Jouets / Enfants',  color: '#d97706', emoji: '🧸', theme: 'Loisirs' },
  emballage_packaging: { label: 'Emballage',          color: '#6b7280', emoji: '📦', theme: 'Industrie' },
  industrie_btp:       { label: 'Industrie / BTP',   color: '#374151', emoji: '🔧', theme: 'Industrie' },
  auto_moto:           { label: 'Auto / Moto',        color: '#1d4ed8', emoji: '🚗', theme: 'Transport' },
  papeterie_bureau:    { label: 'Papeterie',          color: '#0369a1', emoji: '✏️', theme: 'Bureau' },
  jardinage_outdoor:   { label: 'Jardinage',          color: '#15803d', emoji: '🌿', theme: 'Outdoor' },
  animaux:             { label: 'Animaux',             color: '#b45309', emoji: '🐾', theme: 'Loisirs' },
  autre:               { label: 'Autre',              color: '#6b7280', emoji: '📦', theme: 'Autre' },
};

/** Groupes thématiques pour la navigation du catalogue */
export const THEMES: Record<string, CategorieMetier[]> = {
  'Agro-alimentaire': ['alimentaire', 'boissons', 'confiserie'],
  'Mode & Textile':   ['mode_vetements', 'chaussures', 'bijoux_accessoires'],
  'Maison':           ['maison_deco', 'ameublement', 'eclairage'],
  'Tech':             ['electronique', 'informatique', 'audio_video'],
  'Sport & Loisirs':  ['sport_loisirs', 'jouets_enfants', 'animaux'],
  'Santé & Beauté':   ['beaute_cosmetiques', 'sante_pharmacie'],
  'Industrie':        ['emballage_packaging', 'industrie_btp'],
  'Transport':        ['auto_moto'],
  'Bureau':           ['papeterie_bureau'],
  'Outdoor':          ['jardinage_outdoor'],
  'Autre':            ['autre'],
};

export type Incoterms =
  | 'FOB'   // Free On Board — le plus courant depuis Chine
  | 'EXW'   // Ex Works — sortie usine
  | 'CIF'   // Cost, Insurance, Freight
  | 'DDP'   // Delivered Duty Paid
  | 'FCA'   // Free Carrier
  | 'CFR';  // Cost and Freight

export type ConditionsPaiement =
  | 'TT_30_70'         // T/T 30% acompte, 70% avant embarquement
  | 'TT_50_50'         // T/T 50% + 50%
  | 'TT_100_avance'    // 100% avance
  | 'TT_100_reception' // 100% à la réception
  | 'LC'               // Lettre de crédit
  | 'DA_60'            // Documents contre acceptation 60j
  | 'DA_90'            // Documents contre acceptation 90j
  | 'autre';

export interface ProduitFournisseur {
  id: string;
  fournisseur_id: string;
  ref: string;
  nom: string;
  description: string;
  photo: string | null;          // "data:image/jpeg;base64,..."
  pa: number | null;
  devise: 'CNY' | 'USD' | 'EUR';
  moq: number | null;
  dim_l_cm: number | null;
  dim_l2_cm: number | null;
  dim_h_cm: number | null;
  poids_brut_kg: number | null;
  cbm_carton: number | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ContactFournisseur {
  id: string;
  nom: string;
  role: string;    // Directeur commercial, Agent export, Contrôle qualité…
  email: string;
  wechat: string;
  tel: string;
}

export interface Fournisseur {
  id: string;
  ref: string;                          // ex: FOUR-001
  nom: string;
  pays: string;                         // 'CN', 'VN', 'IN', 'TR'…
  ville: string;                        // Yiwu, Guangzhou, Hangzhou…
  province: string;                     // Zhejiang, Guangdong…
  categorie: CategorieMetier;           // catégorie métier principale
  specialite: string;                   // description libre des produits
  incoterms: Incoterms;
  conditions_paiement: ConditionsPaiement;
  delai_production_jours: number | null; // lead time fabrication
  note: number | null;                   // 1–5 étoiles
  contacts: ContactFournisseur[];
  produits: ProduitFournisseur[];
  notes: string;
  created_at: string;
  updated_at: string;
}

// ── Constantes UI ──────────────────────────────────────────────────────────

export const PAYS_OPTIONS: { code: string; label: string }[] = [
  { code: 'CN', label: '🇨🇳 Chine' },
  { code: 'VN', label: '🇻🇳 Vietnam' },
  { code: 'IN', label: '🇮🇳 Inde' },
  { code: 'BD', label: '🇧🇩 Bangladesh' },
  { code: 'TH', label: '🇹🇭 Thaïlande' },
  { code: 'TR', label: '🇹🇷 Turquie' },
  { code: 'MA', label: '🇲🇦 Maroc' },
  { code: 'PK', label: '🇵🇰 Pakistan' },
  { code: 'ID', label: '🇮🇩 Indonésie' },
  { code: 'TW', label: '🇹🇼 Taïwan' },
  { code: 'KR', label: '🇰🇷 Corée du Sud' },
  { code: 'JP', label: '🇯🇵 Japon' },
  { code: 'MX', label: '🇲🇽 Mexique' },
  { code: 'BR', label: '🇧🇷 Brésil' },
  { code: 'autre', label: '🌍 Autre' },
];

export const INCOTERMS_OPTIONS: { value: Incoterms; label: string; desc: string }[] = [
  { value: 'FOB', label: 'FOB', desc: 'Free On Board — sortie port' },
  { value: 'EXW', label: 'EXW', desc: 'Ex Works — sortie usine' },
  { value: 'CIF', label: 'CIF', desc: 'Cost, Insurance, Freight' },
  { value: 'DDP', label: 'DDP', desc: 'Delivered Duty Paid — tout inclus' },
  { value: 'FCA', label: 'FCA', desc: 'Free Carrier' },
  { value: 'CFR', label: 'CFR', desc: 'Cost and Freight' },
];

export const CONDITIONS_OPTIONS: { value: ConditionsPaiement; label: string }[] = [
  { value: 'TT_30_70',         label: 'T/T 30% + 70% embarquement' },
  { value: 'TT_50_50',         label: 'T/T 50% + 50% embarquement' },
  { value: 'TT_100_avance',    label: 'T/T 100% avance' },
  { value: 'TT_100_reception', label: 'T/T 100% à réception' },
  { value: 'LC',               label: 'Lettre de crédit (L/C)' },
  { value: 'DA_60',            label: 'Documents contre acceptation 60j' },
  { value: 'DA_90',            label: 'Documents contre acceptation 90j' },
  { value: 'autre',            label: 'Autre / À négocier' },
];

// ── Persistance ────────────────────────────────────────────────────────────

const WEB_KEY = 'anico_fournisseurs_web';
let saveTimer: ReturnType<typeof setTimeout> | null = null;

async function persistFournisseurs(fournisseurs: Fournisseur[]) {
  try {
    if (IS_TAURI) {
      // Ph11 : persistance SQLite
      await dbApi.saveAllFournisseurs(fournisseurs);
    } else {
      localStorage.setItem(WEB_KEY, JSON.stringify(fournisseurs));
    }
  } catch (err) { logger.error('[fournisseurs] save failed:', err); }
}

function scheduleSave(fournisseurs: Fournisseur[]) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void persistFournisseurs(fournisseurs); }, 400);
}

function now() { return new Date().toISOString(); }

// ── Génération ref auto ────────────────────────────────────────────────────

function genRef(fournisseurs: Fournisseur[]): string {
  const nums = fournisseurs
    .map(f => parseInt(f.ref.replace(/\D/g, ''), 10))
    .filter(n => !isNaN(n));
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
  return `FOUR-${String(next).padStart(3, '0')}`;
}

// ── Store ──────────────────────────────────────────────────────────────────

function createFournisseursStore() {
  const { subscribe, set, update } = writable<Fournisseur[]>([]);

  function mutate(fn: (list: Fournisseur[]) => Fournisseur[]) {
    let next: Fournisseur[] = [];
    update((curr) => { next = fn(curr); return next; });
    scheduleSave(next);
  }

  return {
    subscribe, set,

    async load(): Promise<void> {
      try {
        if (IS_TAURI) {
          // Ph11 : chargement SQLite
          await dbApi.init();
          const fournisseurs = await dbApi.loadAllFournisseurs();
          set(fournisseurs);
        } else {
          const raw = localStorage.getItem(WEB_KEY);
          if (!raw) { set([]); return; }
          // Ensure produits defaults to [] for data stored before this field existed
          const parsed = (JSON.parse(raw) as Fournisseur[]).map(
            (f) => ({ ...f, produits: f.produits ?? ([] as ProduitFournisseur[]) })
          );
          set(parsed);
        }
      } catch (err) { logger.error('[fournisseurs] load failed:', err); set([]); }
    },

    add(partial: Partial<Omit<Fournisseur, 'id' | 'created_at' | 'updated_at'>>): Fournisseur {
      let nouveau!: Fournisseur;
      mutate((list) => {
        nouveau = {
          id: crypto.randomUUID(),
          ref: partial.ref ?? genRef(list),
          nom: partial.nom ?? 'Nouveau fournisseur',
          pays: partial.pays ?? 'CN',
          ville: partial.ville ?? '',
          province: partial.province ?? '',
          categorie: partial.categorie ?? 'autre',
          specialite: partial.specialite ?? '',
          incoterms: partial.incoterms ?? 'FOB',
          conditions_paiement: partial.conditions_paiement ?? 'TT_30_70',
          delai_production_jours: partial.delai_production_jours ?? null,
          note: partial.note ?? null,
          contacts: partial.contacts ?? [],
          produits: partial.produits ?? [],
          notes: partial.notes ?? '',
          created_at: now(),
          updated_at: now(),
        };
        return [...list, nouveau];
      });
      return nouveau;
    },

    update(id: string, partial: Partial<Omit<Fournisseur, 'id' | 'created_at' | 'contacts' | 'produits'>>) {
      mutate((list) =>
        list.map((f) => f.id === id ? { ...f, ...partial, updated_at: now() } : f)
      );
    },

    remove(id: string) {
      mutate((list) => list.filter((f) => f.id !== id));
    },

    addContact(fournisseurId: string, contact: Omit<ContactFournisseur, 'id'>): ContactFournisseur {
      const nc: ContactFournisseur = { ...contact, id: crypto.randomUUID() };
      mutate((list) =>
        list.map((f) => f.id === fournisseurId
          ? { ...f, contacts: [...f.contacts, nc], updated_at: now() }
          : f
        )
      );
      return nc;
    },

    updateContact(fournisseurId: string, contactId: string, partial: Partial<Omit<ContactFournisseur, 'id'>>) {
      mutate((list) =>
        list.map((f) => f.id !== fournisseurId ? f : {
          ...f,
          updated_at: now(),
          contacts: f.contacts.map((c) => c.id === contactId ? { ...c, ...partial } : c),
        })
      );
    },

    removeContact(fournisseurId: string, contactId: string) {
      mutate((list) =>
        list.map((f) => f.id !== fournisseurId ? f : {
          ...f,
          updated_at: now(),
          contacts: f.contacts.filter((c) => c.id !== contactId),
        })
      );
    },

    addProduit(
      fournisseurId: string,
      p: Omit<ProduitFournisseur, 'id' | 'fournisseur_id' | 'created_at' | 'updated_at'>,
    ): ProduitFournisseur {
      const n: ProduitFournisseur = {
        ...p,
        id: crypto.randomUUID(),
        fournisseur_id: fournisseurId,
        created_at: now(),
        updated_at: now(),
      };
      mutate((list) =>
        list.map((f) => f.id !== fournisseurId ? f : {
          ...f,
          updated_at: now(),
          produits: [...f.produits, n],
        })
      );
      return n;
    },

    updateProduit(fournisseurId: string, produitId: string, partial: Partial<ProduitFournisseur>) {
      mutate((list) =>
        list.map((f) => f.id !== fournisseurId ? f : {
          ...f,
          updated_at: now(),
          produits: f.produits.map((p) =>
            p.id === produitId ? { ...p, ...partial, updated_at: now() } : p
          ),
        })
      );
    },

    removeProduit(fournisseurId: string, produitId: string) {
      mutate((list) =>
        list.map((f) => f.id !== fournisseurId ? f : {
          ...f,
          updated_at: now(),
          produits: f.produits.filter((p) => p.id !== produitId),
        })
      );
    },
  };
}

export const fournisseursStore = createFournisseursStore();
