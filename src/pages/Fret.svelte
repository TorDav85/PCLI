<script lang="ts">
  import { Ship, ArrowLeftRight, BarChart3, Plane, Truck } from 'lucide-svelte';
  import TopBar from '../lib/components/TopBar.svelte';
  import PortSelector from '../lib/components/fret/PortSelector.svelte';
  import ContainerPicker from '../lib/components/fret/ContainerPicker.svelte';
  import CargoDetails from '../lib/components/fret/CargoDetails.svelte';
  import ResultCard from '../lib/components/fret/ResultCard.svelte';
  import ChargeableWeight from '../lib/components/ChargeableWeight.svelte';
  import { estimateFreight, getPort, type EstimateResponse } from '../lib/services/freight';

  type Tab = 'maritime' | 'aerien' | 'routier';

  interface Props {
    onShowToast: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void;
  }

  let { onShowToast }: Props = $props();

  let tab = $state<Tab>('maritime');

  let pol           = $state('');
  let pod           = $state('');
  let containerType = $state<'20GP' | '40GP' | '40HC'>('20GP');
  let departureDate = $state(new Date().toISOString().split('T')[0]);
  let cbm           = $state<number | null>(null);
  let weight        = $state<number | null>(null);
  let result        = $state<EstimateResponse | null>(null);
  let loading       = $state(false);
  let error         = $state<string | null>(null);

  const canSubmit = $derived(
    pol.length === 5 && pod.length === 5 && pol !== pod && departureDate.length === 10
  );

  // Une estimation reste liée aux paramètres qui l'ont produite.
  $effect(() => {
    void [pol, pod, containerType, departureDate];
    result = null;
    error = null;
  });

  function useRoute(route: { pol: string; pod: string }) {
    pol = route.pol;
    pod = route.pod;
  }

  function swapPorts() {
    const tmp = pol;
    pol = pod;
    pod = tmp;
  }

  function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    loading = true;
    error   = null;
    result  = null;
    try {
      result = estimateFreight({
        pol,
        pod,
        container_type: containerType,
        departure_date: departureDate,
      });
      onShowToast('Estimation calculée', 'success');
    } catch (err) {
      error = err instanceof Error ? err.message : 'Erreur inconnue';
      onShowToast(error, 'error');
    } finally {
      loading = false;
    }
  }

  // ── Charts data ────────────────────────────────────────────────────────────

  /** Comparaison des 3 types de conteneur pour la même route */
  const containerComparison = $derived.by(() => {
    if (!result) return null;
    const types = ['20GP', '40GP', '40HC'] as const;
    return types.map((type) => {
      const r = estimateFreight({ pol, pod, container_type: type, departure_date: departureDate });
      return { type, total: r.total, base: r.base_rate, baf: r.surcharges.BAF };
    });
  });

  /** Répartition des coûts du résultat actif */
  const costBreakdown = $derived.by(() => {
    if (!result) return null;
    const { base_rate, surcharges, total } = result;
    return [
      { label: 'Fret de base', value: base_rate,          pct: Math.round((base_rate          / total) * 100), color: 'var(--color-primary)' },
      { label: 'BAF',          value: surcharges.BAF,      pct: Math.round((surcharges.BAF      / total) * 100), color: '#f59e0b' },
      { label: 'THC',          value: surcharges.THC,      pct: Math.round((surcharges.THC      / total) * 100), color: '#8b5cf6' },
      { label: 'ECA',          value: surcharges.ECA,      pct: Math.round((surcharges.ECA      / total) * 100), color: '#06b6d4' },
    ].filter(item => item.value > 0);
  });

  /** Tableau de références : routes majeures depuis l'Asie */
  const REFERENCE_ROUTES: Array<{ pol: string; pod: string; label: string }> = [
    { pol: 'CNSHA', pod: 'NLRTM', label: 'Shanghai → Rotterdam' },
    { pol: 'CNSHA', pod: 'FRLEH', label: 'Shanghai → Le Havre' },
    { pol: 'CNSHA', pod: 'USNYC', label: 'Shanghai → New York' },
    { pol: 'CNSHA', pod: 'USLAX', label: 'Shanghai → Los Angeles' },
    { pol: 'CNNGB', pod: 'NLRTM', label: 'Ningbo → Rotterdam' },
    { pol: 'HKHKG', pod: 'NLRTM', label: 'Hong Kong → Rotterdam' },
    { pol: 'SGSIN', pod: 'NLRTM', label: 'Singapore → Rotterdam' },
    { pol: 'KRPUS', pod: 'DEHAM', label: 'Busan → Hambourg' },
    { pol: 'JPYOK', pod: 'USLAX', label: 'Yokohama → Los Angeles' },
    { pol: 'CNSHA', pod: 'AEPSA', label: 'Shanghai → Jebel Ali' },
  ];

  const referenceRates = $derived.by(() => {
    const date = departureDate;
    return REFERENCE_ROUTES.map(({ pol: p, pod: d, label }) => {
      const r20 = estimateFreight({ pol: p, pod: d, container_type: '20GP', departure_date: date });
      const r40 = estimateFreight({ pol: p, pod: d, container_type: '40HC', departure_date: date });
      const isCurrentRoute = p === pol && d === pod;
      return { label, pol: p, pod: d, total20: r20.total, total40hc: r40.total, transit: r20.transit_days, isCurrentRoute };
    }).sort((a, b) => a.total20 - b.total20);
  });

  const refMax20     = $derived(Math.max(...referenceRates.map(r => r.total20)));
  const ctnMax = $derived(containerComparison ? Math.max(...containerComparison.map(c => c.total)) : 1);

  // Port names for display
  const polName = $derived(getPort(pol)?.name ?? pol);
  const podName = $derived(getPort(pod)?.name ?? pod);
</script>

<div class="flex flex-col h-full overflow-hidden">
  <TopBar
    title="Fret"
    subtitle={tab === 'maritime' ? 'Estimation fret maritime — conteneur FCL'
            : tab === 'aerien'   ? 'Estimation fret aérien / express — Chine → Europe'
            :                      'Estimation fret routier — Chine → Europe'}
  />

  <!-- Onglets -->
  <div class="flex gap-1 px-6 bg-[var(--color-surface)]">
    {#each [
      { id: 'maritime', label: 'Maritime', Icon: Ship },
      { id: 'aerien',   label: 'Aérien / Express', Icon: Plane },
      { id: 'routier',  label: 'Routier', Icon: Truck },
    ] as item (item.id)}
      {@const isActive = tab === item.id}
      <button
        type="button"
        onclick={() => { tab = item.id as Tab; }}
        class="relative flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium transition-colors
               {isActive
                 ? 'text-[var(--color-primary)]'
                 : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
      >
        <item.Icon size={14} />
        {item.label}
        {#if isActive}
          <span class="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-[var(--color-primary)]"></span>
        {/if}
      </button>
    {/each}
  </div>
  <div class="border-b border-[var(--color-border)]"></div>

  <div class="flex-1 overflow-auto p-6">
    <div class="max-w-5xl mx-auto space-y-5">

    <!-- ── Onglet Aérien / Routier ──────────────────────────────────── -->
    {#if tab === 'aerien'}
      <ChargeableWeight fixedMode="air" />
    {:else if tab === 'routier'}
      <ChargeableWeight fixedMode="road" />
    {:else}

      <section class="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4">
        <h2 class="text-sm font-semibold text-[var(--color-text)]">Trajets fréquents</h2>
        <p class="mt-1 text-xs text-[var(--color-muted)]">Choisissez une route pour préremplir les ports.</p>
        <div class="mt-3 flex flex-wrap gap-2">
          {#each REFERENCE_ROUTES.slice(0, 4) as route}
            <button type="button" onclick={() => useRoute(route)} aria-pressed={pol === route.pol && pod === route.pod}
              class="rounded-lg border px-3 py-1.5 text-xs transition-colors {pol === route.pol && pod === route.pod
                ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                : 'border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}">
              {route.label}
            </button>
          {/each}
        </div>
      </section>

      <!-- Top row: Form + Result -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">

        <!-- Form -->
        <form
          onsubmit={handleSubmit}
          class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-5 space-y-4"
        >
          <!-- Ports row -->
          <div class="relative grid grid-cols-2 gap-3">
            <PortSelector
              bind:value={pol}
              label="Port de chargement (POL)"
              placeholder="Ex. Shanghai, CNSHA…"
            />
            <PortSelector
              bind:value={pod}
              label="Port de déchargement (POD)"
              placeholder="Ex. Rotterdam, NLRTM…"
            />
            <!-- Swap button -->
            <button
              type="button"
              onclick={swapPorts}
              title="Inverser les ports"
              class="absolute left-1/2 top-1/2 -translate-x-1/2 translate-y-1.5 z-10
                     w-7 h-7 flex items-center justify-center rounded-full
                     bg-[var(--color-surface)] border border-[var(--color-border)]
                     text-[var(--color-muted)] hover:border-[var(--color-primary)]
                     hover:text-[var(--color-primary)] transition-colors shadow-sm"
            >
              <ArrowLeftRight size={13} />
            </button>
          </div>

          {#if pol && pod && pol === pod}
            <p class="text-xs text-[var(--color-danger)]">POL et POD doivent être différents.</p>
          {/if}

          <ContainerPicker bind:value={containerType} />

          <!-- Date -->
          <div>
            <label for="fret-departure-date" class="block text-xs font-medium text-[var(--color-muted)] mb-1">
              Date de départ estimée
            </label>
            <input
              id="fret-departure-date"
              type="date"
              bind:value={departureDate}
              min={new Date().toISOString().split('T')[0]}
              class="w-full px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
                     text-sm text-[var(--color-text)]
                     focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent"
            />
          </div>

          <CargoDetails bind:cbm bind:weight />

          <button
            type="submit"
            disabled={!canSubmit || loading}
            class="w-full py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2
                   {canSubmit && !loading
                     ? 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white'
                     : 'bg-[var(--color-border)] text-[var(--color-muted)] cursor-not-allowed'}"
          >
            {#if loading}
              <div class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              Calcul en cours…
            {:else}
              <Ship size={15} />
              Estimer le fret
            {/if}
          </button>
        </form>

        <!-- Result -->
        <div>
          <ResultCard {result} {loading} {error} {cbm} {weight} {containerType} />
          {#if !result && !loading && !error}
            <div class="flex flex-col items-center justify-center h-48 text-center text-[var(--color-muted)] gap-3">
              <BarChart3 size={36} class="opacity-30" />
              <p class="text-sm">Sélectionnez un port de chargement et de déchargement<br/>puis estimez le fret pour voir l'analyse.</p>
            </div>
          {/if}
        </div>
      </div>

      <!-- ── Charts (visible only after estimation) ─────────────────────── -->
      {#if result && containerComparison && costBreakdown}

        <!-- Charts row: Comparaison conteneurs + Répartition coûts -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">

          <!-- Comparaison des 3 conteneurs -->
          <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4">
            <h2 class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)] mb-4">
              Comparaison conteneurs — {polName} → {podName}
            </h2>
            <div class="space-y-3">
              {#each containerComparison as c}
                {@const barW = ctnMax > 0 ? (c.total / ctnMax) * 100 : 0}
                {@const isActive = c.type === containerType}
                <div>
                  <div class="flex items-center justify-between text-xs mb-1">
                    <span class="font-mono font-semibold {isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text)]'}">{c.type}</span>
                    <span class="tabular-nums {isActive ? 'text-[var(--color-primary)] font-semibold' : 'text-[var(--color-muted)]'}">
                      ${c.total.toLocaleString('fr-FR')}
                    </span>
                  </div>
                  <div class="h-5 bg-[var(--color-bg)] rounded-md overflow-hidden">
                    <div
                      class="h-full rounded-md transition-all duration-500 flex items-center justify-end pr-2"
                      style="width: {barW}%; background: {isActive ? 'var(--color-primary)' : 'var(--color-border)'};
                             opacity: {isActive ? 1 : 0.6}"
                    >
                      {#if barW > 25}
                        <span class="text-[10px] font-medium text-white opacity-90">
                          {c.type === '20GP' ? '×1' : c.type === '40GP' ? '×1.75' : '×1.9'}
                        </span>
                      {/if}
                    </div>
                  </div>
                </div>
              {/each}
            </div>
            <p class="text-[10px] text-[var(--color-muted)] mt-3 italic">
              Multiplicateurs indicatifs : 20GP ×1 / 40GP ×1.75 / 40HC ×1.9
            </p>
          </div>

          <!-- Répartition des coûts -->
          <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4">
            <h2 class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)] mb-4">
              Répartition des coûts — {result.container_type}
            </h2>

            <!-- Stacked bar -->
            <div class="h-7 rounded-lg overflow-hidden flex mb-3" role="img" aria-label="Répartition des coûts">
              {#each costBreakdown as item}
                <div
                  class="h-full flex items-center justify-center text-[9px] font-bold text-white transition-all"
                  style="width: {item.pct}%; background: {item.color};"
                  title="{item.label} : ${item.value} ({item.pct}%)"
                >
                  {#if item.pct >= 8}{item.pct}%{/if}
                </div>
              {/each}
            </div>

            <!-- Legend -->
            <div class="space-y-2">
              {#each costBreakdown as item}
                <div class="flex items-center justify-between text-xs">
                  <div class="flex items-center gap-2">
                    <span class="w-3 h-3 rounded-sm shrink-0" style="background:{item.color}"></span>
                    <span class="text-[var(--color-muted)]">{item.label}</span>
                  </div>
                  <div class="flex items-center gap-2 tabular-nums">
                    <span class="text-[var(--color-muted)] text-[10px]">{item.pct}%</span>
                    <span class="font-semibold text-[var(--color-text)] font-mono">${item.value.toLocaleString('fr-FR')}</span>
                  </div>
                </div>
              {/each}
              <div class="border-t border-[var(--color-border)] pt-2 flex items-center justify-between text-xs font-semibold">
                <span class="text-[var(--color-muted)]">Total</span>
                <span class="font-mono text-[var(--color-text)]">${result.total.toLocaleString('fr-FR')} USD</span>
              </div>
            </div>
          </div>
        </div>
      {/if}

      <!-- ── Tableau de références marché ──────────────────────────────────── -->
      <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">
            Références marché — grandes routes {departureDate ? `(${new Date(departureDate + 'T00:00:00').toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })})` : ''}
          </h2>
          <span class="text-[10px] text-[var(--color-muted)]">Simulation · USD</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b border-[var(--color-border)]">
                <th class="text-left pb-2 font-semibold text-[var(--color-muted)] pr-3">Route</th>
                <th class="text-right pb-2 font-semibold text-[var(--color-muted)] pr-3 w-24">20GP</th>
                <th class="text-right pb-2 font-semibold text-[var(--color-muted)] pr-3 w-24">40HC</th>
                <th class="text-right pb-2 font-semibold text-[var(--color-muted)] w-16">Transit</th>
                <th class="pb-2 pl-3 w-32"></th>
              </tr>
            </thead>
            <tbody>
              {#each referenceRates as route}
                <tr
                  class="border-b border-[var(--color-border)]/40 transition-colors
                         {route.isCurrentRoute
                           ? 'bg-[var(--color-primary)]/8'
                           : 'hover:bg-[var(--color-bg)]/60'}"
                >
                  <td class="py-2 pr-3">
                    <span class="text-[var(--color-text)] {route.isCurrentRoute ? 'font-semibold text-[var(--color-primary)]' : ''}">
                      {route.label}
                    </span>
                    {#if route.isCurrentRoute}
                      <span class="ml-1.5 text-[9px] px-1.5 py-0.5 rounded
                                   bg-[var(--color-primary)]/20 text-[var(--color-primary)] font-medium">
                        votre route
                      </span>
                    {/if}
                  </td>
                  <td class="py-2 pr-3 text-right font-mono tabular-nums text-[var(--color-text)]">
                    ${route.total20.toLocaleString('fr-FR')}
                  </td>
                  <td class="py-2 pr-3 text-right font-mono tabular-nums text-[var(--color-muted)]">
                    ${route.total40hc.toLocaleString('fr-FR')}
                  </td>
                  <td class="py-2 text-right tabular-nums text-[var(--color-muted)]">
                    {route.transit}j
                  </td>
                  <td class="py-2 pl-3">
                    <!-- Mini bar -->
                    <div class="h-2 bg-[var(--color-bg)] rounded-full overflow-hidden">
                      <div
                        class="h-full rounded-full"
                        style="width:{refMax20 > 0 ? Math.round((route.total20 / refMax20) * 100) : 0}%;
                               background:{route.isCurrentRoute ? 'var(--color-primary)' : 'var(--color-border)'}"
                      ></div>
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <p class="text-[10px] text-[var(--color-muted)] mt-3 italic">
          Simulation indicative à partir de barèmes internes. Demandez un devis au transitaire pour un tarif ferme.
        </p>
      </div>

    {/if}
    </div>
  </div>
</div>
