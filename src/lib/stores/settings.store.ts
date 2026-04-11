import { writable, get } from 'svelte/store';
import { invoke } from '@tauri-apps/api/core';
import { IS_TAURI } from '$lib/utils/platform';
import { logger } from '$lib/utils/logger';

export interface Taux extends Record<string, number> {
  CNY: number;
  USD: number;
}

export interface Settings {
  taux: Taux;
  taux_source: 'manuel' | 'api';
  taux_horodatage: string;
  marge_defaut: number;
  dossier_clients: string;
  theme: 'dark' | 'light';
  /** Clé API Massive.com (ex-Polygon.io) — stockée localement, jamais transmise */
  massive_api_key: string;
}

const WEB_KEY = 'anico_settings_web';

const DEFAULT_SETTINGS: Settings = {
  taux: { CNY: 7.24, USD: 1.08 },
  taux_source: 'manuel',
  taux_horodatage: new Date().toISOString(),
  marge_defaut: 0,
  dossier_clients: '',
  theme: 'dark',
  massive_api_key: '',
};


function createSettingsStore() {
  const { subscribe, set, update } = writable<Settings>(DEFAULT_SETTINGS);
  let _loaded = false;

  return {
    subscribe,

    async load(): Promise<void> {
      try {
        if (IS_TAURI) {
          const data = await invoke<Settings>('get_settings');
          set(data);
        } else {
          const raw = localStorage.getItem(WEB_KEY);
          set(raw ? JSON.parse(raw) as Settings : DEFAULT_SETTINGS);
        }
        _loaded = true;
      } catch (err) {
        logger.error('[settings] load failed, using defaults:', err);
        set(DEFAULT_SETTINGS);
      }
    },

    async save(partial?: Partial<Settings>): Promise<void> {
      const current = get({ subscribe });
      const next = partial ? { ...current, ...partial } : current;
      try {
        if (IS_TAURI) {
          await invoke('save_settings', { settings: next });
        } else {
          localStorage.setItem(WEB_KEY, JSON.stringify(next));
        }
        if (partial) update((s) => ({ ...s, ...partial })); else set(next);
      } catch (err) {
        logger.error('[settings] save failed:', err);
        throw err;
      }
    },

    get loaded() { return _loaded; },

    tauxAgeHeures(): number {
      const s = get({ subscribe });
      return (Date.now() - new Date(s.taux_horodatage).getTime()) / 3600000;
    },

    async fetchTaux(): Promise<{ ok: boolean; message: string }> {
      try {
        const res = await fetch('https://open.er-api.com/v6/latest/EUR');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json() as { result: string; rates: Record<string, number> };
        if (json.result !== 'success') throw new Error('API error');
        const CNY = json.rates['CNY'];
        const USD = json.rates['USD'];
        if (!CNY || !USD) throw new Error('Taux manquants');
        await settingsStore.save({
          taux: { CNY, USD },
          taux_source: 'api',
          taux_horodatage: new Date().toISOString(),
        });
        return { ok: true, message: `Taux mis à jour (1 EUR = ${CNY.toFixed(4)} CNY / ${USD.toFixed(4)} USD)` };
      } catch (err) {
        logger.warn('[settings] fetchTaux failed:', err);
        return { ok: false, message: String(err) };
      }
    },
  };
}

export const settingsStore = createSettingsStore();
