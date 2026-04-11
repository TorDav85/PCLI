import { writable } from 'svelte/store';
import { dbApi } from '$lib/api/db.api';
import { IS_TAURI } from '$lib/utils/platform';
import { logger } from '$lib/utils/logger';

export type StatutProjet = 'en_cours' | 'envoye' | 'accepte' | 'annule';

export interface Projet {
  id: string;
  date: string;        // YYYY-MM-DD
  sujet: string;
  statut: StatutProjet;
  liste_id: string | null;
}

export interface Client {
  id: string;
  ref: string;
  nom: string;
  email: string;
  tel: string;
  pays: string;
  notes: string;
  dossier_path: string;
  projets: Projet[];
  created_at: string;
  updated_at: string;
}

const WEB_KEY = 'anico_clients_web';
let saveTimer: ReturnType<typeof setTimeout> | null = null;

async function persistClients(clients: Client[]) {
  try {
    if (IS_TAURI) {
      // Ph11 : persistance SQLite
      await dbApi.saveAllClients(clients);
    } else {
      localStorage.setItem(WEB_KEY, JSON.stringify(clients));
    }
  } catch (err) { logger.error('[clients] save failed:', err); }
}

function scheduleSave(clients: Client[]) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void persistClients(clients); }, 500);
}

function now() { return new Date().toISOString(); }

function createClientsStore() {
  const { subscribe, set, update } = writable<Client[]>([]);

  function mutate(fn: (clients: Client[]) => Client[]) {
    let next: Client[] = [];
    update((curr) => { next = fn(curr); return next; });
    scheduleSave(next);
  }

  return {
    subscribe, set,

    async load(): Promise<void> {
      try {
        if (IS_TAURI) {
          // Ph11 : chargement SQLite (init géré par produits.store ; dbApi.init() est idempotent)
          await dbApi.init();
          const clients = await dbApi.loadAllClients();
          set(clients);
        } else {
          const raw = localStorage.getItem(WEB_KEY);
          if (!raw) { set([]); return; }
          const parsed = JSON.parse(raw);
          const migrated = (Array.isArray(parsed) ? parsed : []).map((c: unknown) => ({
            email: '', tel: '', pays: '', notes: '', projets: [], ...(c as object),
          }));
          set(migrated as unknown as Client[]);
        }
      } catch (err) { logger.error('[clients] load failed:', err); set([]); }
    },

    add(client: { ref: string; nom: string; email?: string; tel?: string; pays?: string }): Client {
      const n: Client = {
        id: crypto.randomUUID(),
        ref: client.ref,
        nom: client.nom,
        email: client.email ?? '',
        tel: client.tel ?? '',
        pays: client.pays ?? '',
        notes: '',
        dossier_path: '',
        projets: [],
        created_at: now(),
        updated_at: now(),
      };
      mutate((c) => [...c, n]);
      return n;
    },

    updateClient(id: string, partial: Partial<Omit<Client, 'id' | 'created_at' | 'projets'>>) {
      mutate((c) => c.map((x) =>
        x.id === id ? { ...x, ...partial, updated_at: now() } : x
      ));
    },

    remove(id: string) {
      mutate((c) => c.filter((x) => x.id !== id));
    },

    addProjet(clientId: string, projet: Omit<Projet, 'id'>): Projet {
      const np: Projet = { ...projet, id: crypto.randomUUID() };
      mutate((c) => c.map((x) =>
        x.id === clientId
          ? { ...x, projets: [...x.projets, np], updated_at: now() }
          : x
      ));
      return np;
    },

    updateProjet(clientId: string, projetId: string, partial: Partial<Omit<Projet, 'id'>>) {
      mutate((c) => c.map((x) =>
        x.id !== clientId ? x : {
          ...x,
          updated_at: now(),
          projets: x.projets.map((p) => p.id === projetId ? { ...p, ...partial } : p),
        }
      ));
    },

    removeProjet(clientId: string, projetId: string) {
      mutate((c) => c.map((x) =>
        x.id !== clientId ? x : {
          ...x,
          updated_at: now(),
          projets: x.projets.filter((p) => p.id !== projetId),
        }
      ));
    },
  };
}

export const clientsStore = createClientsStore();
