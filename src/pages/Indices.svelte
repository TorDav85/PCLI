<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { TrendingUp, RefreshCw, AlertTriangle, Info, Key } from 'lucide-svelte';
  import TopBar from '../lib/components/TopBar.svelte';
  import IndiceChart from '../lib/components/IndiceChart.svelte';
  import { settingsStore } from '../lib/stores/settings.store';
  import {
    fetchIndice,
    INDICATORS,
    COUNTRIES,
    type IndiceData,
    type PeriodId,
    type IndiceServiceError,
  } from '../lib/services/indices';
  import {
    fetchForex,
    FOREX_PAIRS,
    type ForexData,
    type ForexPeriodId,
    type MassiveServiceError,
  } from '../lib/services/massive';

  interface Props {
    onShowToast: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void;
  }

  let { onShowToast }: Props = $props();

  // ── Source active ─────────────────────────────────────────────────────────
  type Source = 'worldbank' | 'forex' | 'metals';
  let source = $state<Source>('worldbank');

  // ── State World Bank ──────────────────────────────────────────────────────
  let wbIndicator = $state('FP.CPI.TOTL.ZG');
  let wbCountry   = $state('CN');
  let wbPeriod    = $state<PeriodId>('10Y');
  let wbLoading   = $state(false);
  let wbError     = $state<string | null>(null);
  let wbData      = $state<IndiceData | null>(null);

  // ── State Massive.com (Forex + Métaux) ───────────────────────────────────
  let fxTicker  = $state('C:EURCNY');
  let fxPeriod  = $state<ForexPeriodId>('1Y');
  let fxLoading = $state(false);
  let fxError   = $state<string | null>(null);
  let fxData    = $state<ForexData | null>(null);

  let wbCtrl: AbortController | null = null;
  let fxCtrl: AbortController | null = null;

  // ── Listes filtrées par catégorie ─────────────────────────────────────────
  const wbPeriods: { id: PeriodId; label: string }[] = [
    { id: '5Y', label: '5 ans' },
    { id: '10Y', label: '10 ans' },
    { id: '20Y', label: '20 ans' },
    { id: 'max', label: 'Max' },
  ];
  const fxPeriods: { id: ForexPeriodId; label: string }[] = [
    { id: '1M', label: '1 mois' },
    { id: '6M', label: '6 mois' },
    { id: '1Y', label: '1 an' },
    { id: '5Y', label: '5 ans' },
  ];

  const indicatorList = Object.values(INDICATORS);
  const countryList   = Object.entries(COUNTRIES).map(([code, label]) => ({ code, label }));

  /** Liste de paires filtrée selon la source active */
  const pairList = $derived(
    Object.values(FOREX_PAIRS).filter(p =>
      source === 'metals' ? p.category === 'metals' : p.category === 'forex'
    )
  );

  // ── Chargement ────────────────────────────────────────────────────────────
  async function loadWb() {
    wbCtrl?.abort();
    const controller = new AbortController();
    wbCtrl = controller;
    wbLoading = true; wbError = null; wbData = null;
    try {
      const data = await fetchIndice(wbIndicator, wbCountry, wbPeriod, controller.signal);
      if (!controller.signal.aborted) wbData = data;
    } catch (err) {
      if (controller.signal.aborted || (err as Error).name === 'AbortError') return;
      const e = err as IndiceServiceError;
      wbError = e.message ?? 'Erreur inconnue';
      onShowToast(wbError, 'error');
    } finally {
      if (wbCtrl === controller) wbLoading = false;
    }
  }

  async function loadFx() {
    fxCtrl?.abort();
    const controller = new AbortController();
    fxCtrl = controller;
    fxLoading = true; fxError = null; fxData = null;
    const apiKey = $settingsStore.massive_api_key ?? '';
    try {
      const data = await fetchForex(fxTicker, fxPeriod, apiKey, controller.signal);
      if (!controller.signal.aborted) fxData = data;
    } catch (err) {
      if (controller.signal.aborted || (err as Error).name === 'AbortError') return;
      const e = err as MassiveServiceError;
      fxError = e.message ?? 'Erreur inconnue';
      if (e.type !== 'no_key') onShowToast(fxError, 'error');
    } finally {
      if (fxCtrl === controller) fxLoading = false;
    }
  }

  function load() {
    if (source === 'worldbank') loadWb(); else loadFx();
  }

  const wbShortcuts = [
    { label: 'Inflation Chine', indicator: 'FP.CPI.TOTL.ZG', country: 'CN' },
    { label: 'Inflation France', indicator: 'FP.CPI.TOTL.ZG', country: 'FR' },
    { label: 'Change réel Chine', indicator: 'PX.REX.REER', country: 'CN' },
  ];

  function useShortcut(shortcut: typeof wbShortcuts[number]) {
    wbIndicator = shortcut.indicator;
    wbCountry = shortcut.country;
    loadWb();
  }

  /** Défaut de paire par source */
  const DEFAULT_TICKER: Record<Source, string> = {
    worldbank: '',
    forex: 'C:EURCNY',
    metals: 'C:XAUUSD',
  };

  function switchSource(s: Source) {
    source = s;
    if (s === 'worldbank') {
      if (!wbData && !wbLoading) loadWb();
      return;
    }
    // Réinitialiser le ticker si la catégorie change
    const currentPair = FOREX_PAIRS[fxTicker];
    const expectedCategory = s === 'metals' ? 'metals' : 'forex';
    if (!currentPair || currentPair.category !== expectedCategory) {
      fxTicker = DEFAULT_TICKER[s];
      fxData = null;
      loadFx();
      return;
    }
    if (!fxData && !fxLoading) loadFx();
  }

  onMount(() => { load(); });
  onDestroy(() => { wbCtrl?.abort(); fxCtrl?.abort(); });

  // ── Helpers ───────────────────────────────────────────────────────────────
  function formatDate(d: string | null): string {
    return d ? d.slice(0, 10) : '—';
  }

  function formatValue(v: number | null, isMetals: boolean): string {
    if (v === null) return '—';
    // Métaux: prix en centaines/milliers → 2 décimales ; forex: 4 décimales
    return isMetals ? v.toFixed(2) : v.toFixed(4);
  }

  const hasApiKey = $derived(($settingsStore.massive_api_key ?? '').trim().length > 0);
  const isMetalSource = $derived(source === 'metals');

  // World Bank variation colors (inflation up = bad)
  const wbVarColor = $derived(
    wbData?.variation1Y == null ? 'text-[var(--color-muted)]'
    : wbData.variation1Y > 0  ? 'text-[var(--color-danger)]'
    : 'text-[var(--color-success)]'
  );
  const wbVarBorder = $derived(
    wbData?.variation1Y == null ? 'var(--color-border2)'
    : wbData.variation1Y > 0  ? 'var(--color-danger)'
    : 'var(--color-success)'
  );

  // Massive variation colors:
  // Forex EUR/XXX up = good for importers ; Métaux up = coût matières en hausse = bad
  const fxVarColor = $derived(
    fxData?.variation == null ? 'text-[var(--color-muted)]'
    : isMetalSource
      ? (fxData.variation > 0 ? 'text-[var(--color-danger)]' : 'text-[var(--color-success)]')
      : (fxData.variation > 0 ? 'text-[var(--color-success)]' : 'text-[var(--color-danger)]')
  );
  const fxVarBorder = $derived(
    fxData?.variation == null ? 'var(--color-border2)'
    : isMetalSource
      ? (fxData.variation > 0 ? 'var(--color-danger)' : 'var(--color-success)')
      : (fxData.variation > 0 ? 'var(--color-success)' : 'var(--color-danger)')
  );

  /** Couleur du graphique selon la paire active */
  const chartColor = $derived(
    fxData?.pair.color ?? (isMetalSource ? '#f59e0b' : '#2563eb')
  );
</script>

<div class="flex flex-col h-full overflow-hidden">
  <TopBar title="Indices de prix" subtitle="World Bank · Massive.com (Forex · Métaux précieux)">
    {#snippet actions()}
      <button
        onclick={load}
        disabled={wbLoading || fxLoading}
        class="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-[var(--color-card)]
               border border-[var(--color-border)] text-[var(--color-muted)]
               hover:text-[var(--color-text)] transition-colors disabled:opacity-50"
        title="Actualiser"
      >
        <RefreshCw size={13} class={(wbLoading || fxLoading) ? 'animate-spin' : ''} />
        Actualiser
      </button>
    {/snippet}
  </TopBar>

  <div class="flex-1 overflow-auto p-5 flex flex-col gap-4">

    <!-- ── Toggle source ─────────────────────────────────────────────────── -->
    <div class="flex gap-1 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg p-1 w-fit">
      <button
        onclick={() => switchSource('worldbank')}
        aria-pressed={source === 'worldbank'}
        class="px-4 py-1.5 text-xs rounded-md transition-colors
               {source === 'worldbank'
                 ? 'bg-[var(--color-primary)] text-white'
                 : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
      >
        World Bank
      </button>
      <button
        onclick={() => switchSource('forex')}
        aria-pressed={source === 'forex'}
        class="px-4 py-1.5 text-xs rounded-md transition-colors
               {source === 'forex'
                 ? 'bg-[var(--color-primary)] text-white'
                 : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
      >
        Devises
      </button>
      <button
        onclick={() => switchSource('metals')}
        aria-pressed={source === 'metals'}
        class="px-4 py-1.5 text-xs rounded-md transition-colors
               {source === 'metals'
                 ? 'bg-amber-500 text-white'
                 : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
      >
        Métaux précieux
      </button>
    </div>

    <!-- ══════════════════════════════════════════════════════════════════════
         SOURCE : WORLD BANK
    ═══════════════════════════════════════════════════════════════════════ -->
    {#if source === 'worldbank'}

      <div class="space-y-2">
        <p class="text-xs font-semibold text-[var(--color-muted)]">Accès rapide</p>
        <div class="flex flex-wrap gap-2">
          {#each wbShortcuts as shortcut}
            <button onclick={() => useShortcut(shortcut)}
              aria-pressed={wbIndicator === shortcut.indicator && wbCountry === shortcut.country}
              class="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-1.5 text-xs text-[var(--color-text)] hover:border-[var(--color-primary)]">
              {shortcut.label}
            </button>
          {/each}
        </div>
      </div>

      <!-- Filtres WB -->
      <div class="flex flex-wrap gap-3 items-end">
        <div class="flex flex-col gap-1">
          <label for="wb-indicator" class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">
            Indicateur
          </label>
          <select id="wb-indicator" bind:value={wbIndicator} onchange={loadWb}
            class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
                   text-sm text-[var(--color-text)] focus:outline-none focus:ring-2
                   focus:ring-[var(--color-primary)] min-w-[220px]"
          >
            {#each indicatorList as ind}
              <option value={ind.id}>{ind.label}</option>
            {/each}
          </select>
        </div>
        <div class="flex flex-col gap-1">
          <label for="wb-country" class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">
            Pays
          </label>
          <select id="wb-country" bind:value={wbCountry} onchange={loadWb}
            class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
                   text-sm text-[var(--color-text)] focus:outline-none focus:ring-2
                   focus:ring-[var(--color-primary)]"
          >
            {#each countryList as c}
              <option value={c.code}>{c.label}</option>
            {/each}
          </select>
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">
            Période
          </span>
          <div class="flex gap-1">
            {#each wbPeriods as p}
              <button
                onclick={() => { wbPeriod = p.id; loadWb(); }}
                class="px-3 py-2 text-xs rounded-lg border transition-colors
                       {wbPeriod === p.id
                         ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-white'
                         : 'bg-[var(--color-card)] border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
              >{p.label}</button>
            {/each}
          </div>
        </div>
      </div>

      {#if wbLoading}
        <div class="flex flex-col gap-4 animate-pulse">
          <div class="grid grid-cols-3 gap-3">
            {#each [1,2,3] as _}
              <div class="h-24 bg-[var(--color-card)] rounded-xl border border-[var(--color-border)]"></div>
            {/each}
          </div>
          <div class="h-72 bg-[var(--color-card)] rounded-xl border border-[var(--color-border)]"></div>
        </div>
      {:else if wbError}
        <div class="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <div class="w-12 h-12 rounded-full bg-[var(--color-danger)]/10 flex items-center justify-center">
            <AlertTriangle size={22} style="color:var(--color-danger)" />
          </div>
          <p class="text-sm text-[var(--color-text)]">Impossible de charger les données</p>
          <p class="text-xs text-[var(--color-muted)] max-w-xs">{wbError}</p>
          <button onclick={loadWb}
            class="mt-2 px-4 py-2 text-xs rounded-lg bg-[var(--color-primary)] text-white
                   hover:bg-[var(--color-primary-hover)] transition-colors"
          >Réessayer</button>
        </div>
      {:else if wbData}
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 flex flex-col gap-1"
               style="border-top:2px solid var(--color-primary)">
            <span class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">Valeur actuelle</span>
            <p class="text-3xl font-bold text-[var(--color-text)] mt-1">
              {wbData.latestValue !== null ? wbData.latestValue.toFixed(2) : '—'}
            </p>
            <p class="text-xs text-[var(--color-muted)]">{wbData.indicator.unit} · {formatDate(wbData.latestDate)}</p>
          </div>
          <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 flex flex-col gap-1"
               style="border-top:2px solid {wbVarBorder}">
            <span class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">Variation 1 an</span>
            {#if wbData.variation1Y !== null}
              <p class="text-3xl font-bold mt-1 {wbVarColor}">
                {wbData.variation1Y > 0 ? '+' : ''}{wbData.variation1Y.toFixed(2)}
              </p>
              <p class="text-xs text-[var(--color-muted)]">{wbData.indicator.unit}</p>
            {:else}
              <p class="text-3xl font-bold mt-1 text-[var(--color-muted)]">—</p>
              <p class="text-xs text-[var(--color-muted)]">données insuffisantes</p>
            {/if}
          </div>
          <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 flex flex-col gap-1"
               style="border-top:2px solid var(--color-border2)">
            <span class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">Source</span>
            <p class="text-base font-semibold text-[var(--color-text)] mt-1">World Bank Open Data</p>
            <p class="text-xs text-[var(--color-muted)]">
              {wbData.countryLabel} · {wbData.points.filter(p => p.value !== null).length} points annuels
            </p>
          </div>
        </div>

        <div class="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-[var(--color-card)]
                    border border-[var(--color-border)] text-xs text-[var(--color-muted)]">
          <Info size={13} class="mt-0.5 shrink-0" style="color:var(--color-primary)" />
          <span>{wbData.indicator.description}</span>
        </div>

        <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 flex flex-col gap-3">
          <p class="text-sm font-semibold text-[var(--color-text)]">
            {wbData.indicator.label} — {wbData.countryLabel}
          </p>
          <IndiceChart data={wbData.points} unit={wbData.indicator.unit} />
        </div>
      {:else}
        <div class="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <TrendingUp size={32} style="color:var(--color-muted2)" />
          <p class="text-sm text-[var(--color-muted)]">Sélectionnez un indicateur</p>
        </div>
      {/if}

      <div class="mt-auto pt-2 flex items-center gap-2 text-[10px] text-[var(--color-muted2)]">
        <span>Source : World Bank Open Data</span><span>·</span>
        <span>api.worldbank.org</span><span>·</span><span>CC BY 4.0</span>
      </div>

    <!-- ══════════════════════════════════════════════════════════════════════
         SOURCE : MASSIVE.COM (FOREX + MÉTAUX)
    ═══════════════════════════════════════════════════════════════════════ -->
    {:else}

      <!-- Avertissement clé manquante -->
      {#if !hasApiKey}
        <div class="flex items-start gap-3 px-4 py-3 rounded-xl bg-[var(--color-card)]
                    border border-[var(--color-warning)]/40 text-sm">
          <Key size={16} class="mt-0.5 shrink-0" style="color:var(--color-warning)" />
          <span class="text-[var(--color-text)]">
            Clé API Massive.com manquante.
            <span class="text-[var(--color-muted)]">
              Ajoutez-la dans les <strong class="text-[var(--color-text)]">Paramètres</strong>
              (icône ⚙ en bas de la barre latérale).
            </span>
          </span>
        </div>
      {/if}

      <!-- Métaux : sélecteur avec indicateurs visuels -->
      {#if source === 'metals'}
        <div class="flex flex-wrap gap-2">
          {#each pairList as p}
            {@const active = fxTicker === p.ticker}
            <button
              onclick={() => { fxTicker = p.ticker; loadFx(); }}
              class="flex items-center gap-2 px-3 py-2 rounded-lg border text-xs transition-colors
                     {active
                       ? 'text-white border-transparent'
                       : 'bg-[var(--color-card)] border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
              style={active ? `background:${p.color}; border-color:${p.color}` : ''}
            >
              <span
                class="w-2.5 h-2.5 rounded-full shrink-0"
                style="background:{p.color}; {active ? 'background:rgba(255,255,255,0.5)' : ''}"
              ></span>
              {p.label}
            </button>
          {/each}
        </div>

      <!-- Forex : select classique -->
      {:else}
        <div class="flex flex-wrap gap-3 items-end">
          <div class="flex flex-col gap-1">
            <label for="fx-ticker" class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">
              Paire de devises
            </label>
            <select id="fx-ticker" bind:value={fxTicker} onchange={loadFx}
              class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
                     text-sm text-[var(--color-text)] focus:outline-none focus:ring-2
                     focus:ring-[var(--color-primary)] min-w-[180px]"
            >
              {#each pairList as p}
                <option value={p.ticker}>{p.label}</option>
              {/each}
            </select>
          </div>
        </div>
      {/if}

      <!-- Période (commune forex + métaux) -->
      <div class="flex flex-col gap-1">
        <span class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">
          Période
        </span>
        <div class="flex gap-1">
          {#each fxPeriods as p}
            <button
              onclick={() => { fxPeriod = p.id; loadFx(); }}
              class="px-3 py-2 text-xs rounded-lg border transition-colors
                     {fxPeriod === p.id
                       ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-white'
                       : 'bg-[var(--color-card)] border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
            >{p.label}</button>
          {/each}
        </div>
      </div>

      {#if fxLoading}
        <div class="flex flex-col gap-4 animate-pulse">
          <div class="grid grid-cols-3 gap-3">
            {#each [1,2,3] as _}
              <div class="h-24 bg-[var(--color-card)] rounded-xl border border-[var(--color-border)]"></div>
            {/each}
          </div>
          <div class="h-72 bg-[var(--color-card)] rounded-xl border border-[var(--color-border)]"></div>
        </div>
      {:else if fxError}
        <div class="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <div class="w-12 h-12 rounded-full bg-[var(--color-danger)]/10 flex items-center justify-center">
            <AlertTriangle size={22} style="color:var(--color-danger)" />
          </div>
          <p class="text-sm text-[var(--color-text)]">Impossible de charger les données</p>
          <p class="text-xs text-[var(--color-muted)] max-w-xs">{fxError}</p>
          {#if !hasApiKey}
            <p class="text-xs text-[var(--color-warning)]">→ Configurez votre clé API dans les Paramètres</p>
          {:else}
            <button onclick={loadFx}
              class="mt-2 px-4 py-2 text-xs rounded-lg bg-[var(--color-primary)] text-white
                     hover:bg-[var(--color-primary-hover)] transition-colors"
            >Réessayer</button>
          {/if}
        </div>
      {:else if fxData}
        {@const activePair = fxData.pair}
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 flex flex-col gap-1"
               style="border-top:2px solid {activePair.color}">
            <span class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">
              {isMetalSource ? 'Cours actuel' : 'Cours actuel'}
            </span>
            <p class="text-3xl font-bold mt-1" style="color:{activePair.color}">
              {formatValue(fxData.latestValue, isMetalSource)}
            </p>
            <p class="text-xs text-[var(--color-muted)]">{activePair.unit} · {formatDate(fxData.latestDate)}</p>
          </div>
          <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 flex flex-col gap-1"
               style="border-top:2px solid {fxVarBorder}">
            <span class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">Variation période</span>
            {#if fxData.variation !== null}
              <p class="text-3xl font-bold mt-1 {fxVarColor}">
                {fxData.variation > 0 ? '+' : ''}{fxData.variation.toFixed(2)}%
              </p>
              <p class="text-xs text-[var(--color-muted)]">
                {fxData.variationAbs !== null
                  ? (fxData.variationAbs > 0 ? '+' : '') + formatValue(fxData.variationAbs, isMetalSource)
                  : ''} {activePair.unit}
              </p>
            {:else}
              <p class="text-3xl font-bold mt-1 text-[var(--color-muted)]">—</p>
            {/if}
          </div>
          <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 flex flex-col gap-1"
               style="border-top:2px solid var(--color-border2)">
            <span class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">Source</span>
            <p class="text-base font-semibold text-[var(--color-text)] mt-1">Massive.com</p>
            <p class="text-xs text-[var(--color-muted)]">
              {activePair.label} · {fxData.points.length} points
            </p>
          </div>
        </div>

        <div class="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-[var(--color-card)]
                    border border-[var(--color-border)] text-xs text-[var(--color-muted)]">
          <Info size={13} class="mt-0.5 shrink-0" style="color:{activePair.color}" />
          <span>{activePair.description}</span>
        </div>

        <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 flex flex-col gap-3">
          <p class="text-sm font-semibold text-[var(--color-text)]">{activePair.label}</p>
          <IndiceChart
            data={fxData.points}
            unit={activePair.unit}
            color={chartColor}
          />
        </div>
      {:else if !hasApiKey}
        <!-- already shown the warning above -->
      {:else}
        <div class="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <TrendingUp size={32} style="color:var(--color-muted2)" />
          <p class="text-sm text-[var(--color-muted)]">
            {source === 'metals' ? 'Sélectionnez un métal précieux' : 'Sélectionnez une paire de devises'}
          </p>
        </div>
      {/if}

      <div class="mt-auto pt-2 flex items-center gap-2 text-[10px] text-[var(--color-muted2)]">
        <span>Source : Massive.com (ex-Polygon.io)</span><span>·</span>
        <span>api.massive.com</span>
      </div>
    {/if}

  </div>
</div>
