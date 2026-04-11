<script lang="ts">
  import { Ship, ArrowLeftRight, Printer, Plane } from 'lucide-svelte';
  import PortSelector from '$lib/components/fret/PortSelector.svelte';
  import ResultCard from '$lib/components/fret/ResultCard.svelte';
  import ChargeableWeight from '$lib/components/ChargeableWeight.svelte';
  import { estimateFreight, getPort, type EstimateResponse } from '$lib/services/freight';
  import { printDocument, buildFretHTML } from '$lib/services/print';

  type PanelMode = 'maritime' | 'express';

  interface Props {
    cbmTotal: number;
    kgTotal: number;
    suggestedContainerType: '20GP' | '40GP' | '40HC';
  }

  let { cbmTotal, kgTotal, suggestedContainerType }: Props = $props();

  let pol           = $state('');
  let pod           = $state('');
  let containerType = $state<'20GP' | '40GP' | '40HC'>(suggestedContainerType);
  let departureDate = $state(new Date().toISOString().slice(0, 10));
  let cbm           = $state<number | null>(null);
  let weight        = $state<number | null>(null);
  let result        = $state<EstimateResponse | null>(null);
  let loading       = $state(false);
  let error         = $state<string | null>(null);

  // ── Routes mémorisées ─────────────────────────────────────────────
  function loadRecentRoutes(): Array<{ pol: string; pod: string; label: string }> {
    try {
      const raw = localStorage.getItem('anico-fret-recent');
      return raw ? (JSON.parse(raw) as Array<{ pol: string; pod: string; label: string }>) : [];
    } catch { return []; }
  }

  function saveRecentRoute(p: string, d: string) {
    const label = `${getPort(p)?.name ?? p} → ${getPort(d)?.name ?? d}`;
    let routes = loadRecentRoutes().filter(r => !(r.pol === p && r.pod === d));
    routes = [{ pol: p, pod: d, label }, ...routes].slice(0, 5);
    try { localStorage.setItem('anico-fret-recent', JSON.stringify(routes)); } catch { /* ignore */ }
    recentRoutes = routes;
  }

  let recentRoutes = $state(loadRecentRoutes());

  // ── Routes rapides (presets) ───────────────────────────────────────
  const QUICK_ROUTES = [
    { pol: 'CNSHA', pod: 'NLRTM', label: 'SHA→RTM' },
    { pol: 'CNSHA', pod: 'FRLEH', label: 'SHA→LHV' },
    { pol: 'CNNGB', pod: 'DEHAM', label: 'NGB→HAM' },
    { pol: 'HKHKG', pod: 'NLRTM', label: 'HKG→RTM' },
  ] as const;

  // Sync live depuis la liste active (se met à jour quand le user modifie les produits)
  $effect(() => { cbm    = cbmTotal > 0 ? Math.round(cbmTotal * 100) / 100 : null; });
  $effect(() => { weight = kgTotal  > 0 ? Math.round(kgTotal)              : null; });
  $effect(() => { containerType = suggestedContainerType; });

  const canSubmit = $derived(pol.length === 5 && pod.length === 5 && pol !== pod);

  function swapPorts() { const t = pol; pol = pod; pod = t; }

  function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    loading = true; error = null; result = null;
    try {
      result = estimateFreight({ pol, pod, container_type: containerType, departure_date: departureDate });
      if (result !== null) {
        saveRecentRoute(pol, pod);
      }
    } catch (err) {
      error = err instanceof Error ? err.message : 'Erreur inconnue';
    } finally {
      loading = false;
    }
  }

  function handlePrint() {
    if (!result) return;
    const html = buildFretHTML({
      polCode:       pol,
      polName:       getPort(pol)?.name ?? '',
      podCode:       pod,
      podName:       getPort(pod)?.name ?? '',
      containerType,
      departureDate,
      cbm,
      weightKg:      weight,
      baseRate:      result.base_rate,
      baf:           result.surcharges.BAF,
      thc:           result.surcharges.THC,
      eca:           result.surcharges.ECA,
      total:         result.total,
      minRate:       result.min_rate,
      maxRate:       result.max_rate,
      transitDays:   result.transit_days,
      currency:      result.currency,
    });
    printDocument(html);
  }

  const containerComparison = $derived.by(() => {
    if (!result) return null;
    return (['20GP', '40GP', '40HC'] as const).map((type) => {
      const r = estimateFreight({ pol, pod, container_type: type, departure_date: departureDate });
      return { type, total: r.total };
    });
  });
  const ctnMax = $derived(containerComparison ? Math.max(...containerComparison.map(c => c.total)) : 1);

  const CONTAINER_OPTIONS = [
    { code: '20GP' as const, label: '20GP', sub: '33 CBM' },
    { code: '40GP' as const, label: '40GP', sub: '67 CBM' },
    { code: '40HC' as const, label: '40HC', sub: '76 CBM' },
  ];

  let panelMode = $state<PanelMode>('maritime');
</script>

<div class="border-t border-[var(--color-border)] bg-[var(--color-surface)] flex-shrink-0">

  <!-- Header -->
  <div class="flex items-center gap-2 px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-card)]/30">
    <!-- Mode toggle -->
    <div class="flex rounded-md border border-[var(--color-border)] overflow-hidden shrink-0">
      <button
        type="button"
        onclick={() => { panelMode = 'maritime'; }}
        class="flex items-center gap-1 px-2.5 py-1 text-[10px] font-medium transition-colors
               {panelMode === 'maritime'
                 ? 'bg-[var(--color-primary)] text-white'
                 : 'bg-[var(--color-card)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
      >
        <Ship size={11} /> Maritime
      </button>
      <button
        type="button"
        onclick={() => { panelMode = 'express'; }}
        class="flex items-center gap-1 px-2.5 py-1 text-[10px] font-medium transition-colors border-l border-[var(--color-border)]
               {panelMode === 'express'
                 ? 'bg-[var(--color-primary)] text-white'
                 : 'bg-[var(--color-card)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
      >
        <Plane size={11} /> Express
      </button>
    </div>

    {#if cbmTotal > 0 || kgTotal > 0}
      <span class="text-[10px] text-[var(--color-muted)] ml-1">
        liste :
        {#if cbmTotal > 0}<strong class="text-[var(--color-text)]">{cbmTotal.toFixed(3)} m³</strong>{/if}
        {#if cbmTotal > 0 && kgTotal > 0} · {/if}
        {#if kgTotal > 0}<strong class="text-[var(--color-text)]">{Math.round(kgTotal)} kg</strong>{/if}
      </span>
    {/if}
    {#if panelMode === 'maritime' && result}
      <div class="ml-auto flex items-center gap-3 text-[10px]">
        <span class="font-mono font-semibold text-[var(--color-text)]">
          ${result.total.toLocaleString('fr-FR')} USD
        </span>
        {#if cbm && cbm > 0}
          <span class="text-[var(--color-muted)]">
            ${(result.total / cbm).toFixed(0)}/CBM
          </span>
        {/if}
        <span class="text-[var(--color-muted)]">{result.transit_days}j transit</span>
        <button
          type="button"
          onclick={handlePrint}
          title="Imprimer la fiche fret"
          class="flex items-center gap-1 px-2 py-1 rounded border border-[var(--color-border)]
                 text-[var(--color-muted)] hover:text-[var(--color-text)]
                 hover:border-[var(--color-primary)]/50 transition-colors"
        >
          <Printer size={11} /> Imprimer
        </button>
      </div>
    {/if}
  </div>

  {#if panelMode === 'express'}
    <!-- Express / Routier : ChargeableWeight -->
    <div class="p-4 overflow-y-auto" style="max-height: 480px;">
      <ChargeableWeight />
    </div>

  {:else}

  <!-- Routes rapides & récentes (hors <form>) -->
  {#if !pol && !pod}
    <div class="flex flex-wrap gap-1.5 px-4 py-2 border-b border-[var(--color-border)]">
      <span class="text-[10px] text-[var(--color-muted)] self-center">Rapides :</span>
      {#each QUICK_ROUTES as r}
        <button
          type="button"
          onclick={() => { pol = r.pol; pod = r.pod; }}
          class="px-2 py-0.5 rounded-full text-[10px] border border-[var(--color-border)]
                 text-[var(--color-muted)] hover:border-[var(--color-primary)]
                 hover:text-[var(--color-primary)] transition-colors bg-[var(--color-card)]"
        >{r.label}</button>
      {/each}
    </div>
  {/if}

  {#if recentRoutes.length > 0 && (!pol || !pod)}
    <div class="flex flex-wrap gap-1.5 px-4 py-2 border-b border-[var(--color-border)]">
      <span class="text-[10px] text-[var(--color-muted)] self-center">Récentes :</span>
      {#each recentRoutes as r}
        <button
          type="button"
          onclick={() => { pol = r.pol; pod = r.pod; }}
          class="px-2 py-0.5 rounded-full text-[10px] border border-[var(--color-border)]
                 text-[var(--color-muted)] hover:border-[var(--color-primary)]
                 hover:text-[var(--color-primary)] transition-colors bg-[var(--color-card)]"
        >⟳ {r.label}</button>
      {/each}
    </div>
  {/if}

  <!-- 2-col layout: form | results -->
  <div class="flex overflow-hidden" style="max-height: 480px;">

    <!-- ── Left : Formulaire ─────────────────────────────────────── -->
    <form
      onsubmit={handleSubmit}
      class="w-80 flex-shrink-0 flex flex-col gap-3 p-4 border-r border-[var(--color-border)] overflow-y-auto"
    >

      <!-- Ports -->
      <div class="relative grid grid-cols-2 gap-3">
        <PortSelector bind:value={pol} label="POL" placeholder="Shanghai, CNSHA…" />
        <PortSelector bind:value={pod} label="POD" placeholder="Rotterdam, NLRTM…" />
        <button
          type="button" onclick={swapPorts} title="Inverser les ports"
          class="absolute left-1/2 top-1/2 -translate-x-1/2 translate-y-1.5 z-10
                 w-6 h-6 flex items-center justify-center rounded-full
                 bg-[var(--color-surface)] border border-[var(--color-border)]
                 text-[var(--color-muted)] hover:border-[var(--color-primary)]
                 hover:text-[var(--color-primary)] transition-colors shadow-sm"
        >
          <ArrowLeftRight size={11} />
        </button>
      </div>

      {#if pol && pod && pol === pod}
        <p class="text-xs text-[var(--color-danger)]">POL et POD doivent être différents.</p>
      {/if}

      <!-- Container type — boutons compacts -->
      <div>
        <p class="text-xs font-medium text-[var(--color-muted)] mb-1">Conteneur</p>
        <div class="flex gap-1.5">
          {#each CONTAINER_OPTIONS as opt}
            <button
              type="button" onclick={() => { containerType = opt.code; }}
              class="flex-1 py-1.5 px-2 border rounded-lg text-[10px] transition-colors text-center leading-snug
                     {containerType === opt.code
                       ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-white'
                       : 'bg-[var(--color-card)] border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-primary)]'}"
            >
              <div class="font-semibold">{opt.label}</div>
              <div class="opacity-60">{opt.sub}</div>
            </button>
          {/each}
        </div>
      </div>

      <!-- Date + CBM + Poids -->
      <div>
        <label for="departure-date-input" class="block text-xs font-medium text-[var(--color-muted)] mb-1">Date de départ</label>
        <input
          id="departure-date-input"
          type="date" bind:value={departureDate}
          min={new Date().toISOString().split('T')[0]}
          class="w-full px-2 py-1.5 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
                 text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
        />
      </div>

      <div>
        <p class="text-xs font-medium text-[var(--color-muted)] mb-1">
          Cargo
          {#if cbmTotal > 0 || kgTotal > 0}
            <span class="font-normal text-[var(--color-primary)] ml-1">pré-rempli</span>
          {/if}
        </p>
        <div class="grid grid-cols-2 gap-2">
          <div class="relative">
            <input
              type="number" min="0.1" step="0.1"
              value={cbm ?? ''}
              oninput={(e) => { const v = parseFloat(e.currentTarget.value); cbm = isNaN(v) || v <= 0 ? null : v; }}
              placeholder="Volume"
              class="w-full pl-2 pr-10 py-1.5 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
                     text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
            />
            <span class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-[var(--color-muted)] pointer-events-none">CBM</span>
          </div>
          <div class="relative">
            <input
              type="number" min="1" step="1"
              value={weight ?? ''}
              oninput={(e) => { const v = parseFloat(e.currentTarget.value); weight = isNaN(v) || v <= 0 ? null : v; }}
              placeholder="Poids"
              class="w-full pl-2 pr-8 py-1.5 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
                     text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
            />
            <span class="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-[var(--color-muted)] pointer-events-none">kg</span>
          </div>
        </div>
      </div>

      <!-- Submit -->
      <button
        type="submit" disabled={!canSubmit || loading}
        class="w-full py-2 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-2
               {canSubmit && !loading
                 ? 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white'
                 : 'bg-[var(--color-border)] text-[var(--color-muted)] cursor-not-allowed'}"
      >
        {#if loading}
          <div class="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
          Calcul en cours…
        {:else}
          <Ship size={13} />
          Estimer le fret
        {/if}
      </button>

    </form>

    <!-- ── Right : Résultats ─────────────────────────────────────── -->
    <div class="flex-1 min-w-0 overflow-y-auto p-4">

      {#if !result && !loading && !error}
        <div class="flex flex-col items-center justify-center h-full text-center text-[var(--color-muted)] gap-3 py-10">
          <Ship size={32} class="opacity-20" />
          <p class="text-xs">Sélectionnez les ports et estimez le fret.<br/>Le CBM et le poids sont pré-remplis depuis la liste.</p>
        </div>

      {:else if error}
        <div class="p-3 bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30 rounded-lg text-xs text-[var(--color-danger)]">
          {error}
        </div>

      {:else if loading}
        <div class="flex items-center justify-center h-full gap-2 text-[var(--color-muted)] text-xs py-10">
          <div class="w-4 h-4 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin"></div>
          Calcul en cours…
        </div>

      {:else if result}
        <!-- ResultCard (sans le mt-4 de base, on wrapper) -->
        <div class="[&>div]:mt-0">
          <ResultCard {result} {loading} {error} {cbm} {weight} {containerType} />
        </div>

        <!-- Comparaison conteneurs -->
        {#if containerComparison}
          <div class="mt-4">
            <p class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)] mb-2">
              Comparaison — {getPort(pol)?.name ?? pol} → {getPort(pod)?.name ?? pod}
            </p>
            <div class="space-y-2">
              {#each containerComparison as c}
                {@const barW = ctnMax > 0 ? (c.total / ctnMax) * 100 : 0}
                {@const isActive = c.type === containerType}
                <div class="flex items-center gap-2 text-xs">
                  <span class="w-10 shrink-0 font-mono font-semibold {isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)]'}">{c.type}</span>
                  <div class="flex-1 h-4 bg-[var(--color-bg)] rounded overflow-hidden">
                    <div
                      class="h-full rounded transition-all duration-500"
                      style="width:{barW}%; background:{isActive ? 'var(--color-primary)' : 'var(--color-border)'}; opacity:{isActive ? 1 : 0.6}"
                    ></div>
                  </div>
                  <span class="w-20 text-right tabular-nums font-mono {isActive ? 'text-[var(--color-primary)] font-semibold' : 'text-[var(--color-muted)]'}">
                    ${c.total.toLocaleString('fr-FR')}
                  </span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      {/if}

    </div>
  </div>

  {/if}
</div>
