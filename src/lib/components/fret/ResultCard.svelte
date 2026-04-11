<script lang="ts">
  import type { EstimateResponse } from '../../services/freight';

  interface Props {
    result: EstimateResponse | null;
    loading: boolean;
    error: string | null;
    cbm: number | null;
    weight: number | null;
    containerType: '20GP' | '40GP' | '40HC';
  }

  let { result, loading, error, cbm, weight, containerType }: Props = $props();

  const CAPACITY: Record<string, { cbm: number; kg: number }> = {
    '20GP': { cbm: 33,  kg: 28000 },
    '40GP': { cbm: 67,  kg: 26500 },
    '40HC': { cbm: 76,  kg: 26500 },
  };

  function fmt(n: number) {
    return n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  }
  function fmtDec(n: number) {
    return n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  const cap         = $derived(CAPACITY[containerType] ?? CAPACITY['20GP']);
  const cbmPct      = $derived(cbm    ? Math.min(100, Math.round((cbm    / cap.cbm) * 100)) : null);
  const wgtPct      = $derived(weight ? Math.min(100, Math.round((weight / cap.kg)  * 100)) : null);
  const costPerCbm  = $derived(result && cbm    ? result.total / cbm              : null);
  const costPerTon  = $derived(result && weight ? (result.total / weight) * 1000  : null);
  const showCargo   = $derived(cbm !== null || weight !== null);
</script>

{#if loading}
  <div class="mt-4 p-5 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
              flex items-center gap-3 text-[var(--color-muted)] text-sm">
    <div class="w-4 h-4 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin shrink-0"></div>
    Calcul en cours…
  </div>

{:else if error}
  <div class="mt-4 p-4 bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30 rounded-lg">
    <p class="text-sm font-medium text-[var(--color-danger)]">Erreur</p>
    <p class="text-xs mt-1 text-[var(--color-muted)]">{error}</p>
  </div>

{:else if result}
  <div class="mt-4 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg overflow-hidden">

    <!-- Header -->
    <div class="px-4 py-3 bg-[var(--color-surface)] border-b border-[var(--color-border)]
                flex items-center justify-between">
      <span class="text-sm font-semibold text-[var(--color-text)]">{result.pol} → {result.pod}</span>
      <div class="flex items-center gap-2">
        <span class="text-[10px] font-mono bg-[var(--color-primary)]/20 text-[var(--color-primary)]
                     px-2 py-0.5 rounded">{result.container_type}</span>
        <span class="text-[10px] px-2 py-0.5 rounded
                     {result.data_source === 'live'
                       ? 'bg-[var(--color-success)]/20 text-[var(--color-success)]'
                       : 'bg-[var(--color-warning)]/20 text-[var(--color-warning)]'}">
          {result.data_source === 'live' ? 'Live' : 'Snapshot'}
        </span>
      </div>
    </div>

    <!-- Price band -->
    <div class="px-4 py-4">
      <p class="text-[10px] text-[var(--color-muted2)] uppercase tracking-wide mb-1">Fourchette estimée</p>
      <p class="text-2xl font-bold text-[var(--color-text)]">
        ${fmt(result.min_rate)} – ${fmt(result.max_rate)}
        <span class="text-sm font-normal text-[var(--color-muted)]">USD</span>
      </p>
      <p class="text-xs text-[var(--color-muted)] mt-1">
        Estimation médiane : <span class="font-semibold text-[var(--color-text)]">${fmt(result.total)}</span>
        &nbsp;·&nbsp; {result.transit_days} jours de transit
      </p>
    </div>

    <!-- Breakdown -->
    <div class="border-t border-[var(--color-border)] px-4 py-3">
      <p class="text-[10px] font-medium text-[var(--color-muted2)] uppercase tracking-wide mb-2">
        Détail des coûts
      </p>
      <table class="w-full text-xs">
        <tbody>
          <tr class="text-[var(--color-muted)]">
            <td class="py-0.5">Fret de base ({result.container_type})</td>
            <td class="text-right font-mono text-[var(--color-text)]">${fmt(result.base_rate)}</td>
          </tr>
          <tr class="text-[var(--color-muted)]">
            <td class="py-0.5">BAF <span class="text-[var(--color-muted2)]">(Bunker Adjustment)</span></td>
            <td class="text-right font-mono text-[var(--color-text)]">${fmt(result.surcharges.BAF)}</td>
          </tr>
          <tr class="text-[var(--color-muted)]">
            <td class="py-0.5">THC <span class="text-[var(--color-muted2)]">(Terminal Handling)</span></td>
            <td class="text-right font-mono text-[var(--color-text)]">${fmt(result.surcharges.THC)}</td>
          </tr>
          <tr class="text-[var(--color-muted)]">
            <td class="py-0.5">ECA <span class="text-[var(--color-muted2)]">(Émissions)</span></td>
            <td class="text-right font-mono text-[var(--color-text)]">${fmt(result.surcharges.ECA)}</td>
          </tr>
          <tr class="border-t border-[var(--color-border)] font-semibold text-[var(--color-text)]">
            <td class="pt-2">Total</td>
            <td class="pt-2 text-right font-mono">${fmt(result.total)}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Cargo utilisation -->
    {#if showCargo}
      <div class="border-t border-[var(--color-border)] px-4 py-3 space-y-3">
        <p class="text-[10px] font-medium text-[var(--color-muted2)] uppercase tracking-wide">
          Utilisation cargo
        </p>

        {#if cbm !== null && cbmPct !== null}
          <div>
            <div class="flex justify-between text-[10px] text-[var(--color-muted)] mb-1">
              <span>Volume — <span class="font-medium text-[var(--color-text)]">{cbm} CBM</span> / {cap.cbm} CBM</span>
              <span class="font-semibold {cbmPct > 100 ? 'text-[var(--color-danger)]' : 'text-[var(--color-text)]'}">
                {cbmPct}%
                {#if costPerCbm !== null}
                  &nbsp;·&nbsp;<span class="text-[var(--color-primary)]">${fmtDec(costPerCbm)}/CBM</span>
                {/if}
              </span>
            </div>
            <div class="h-1.5 bg-[var(--color-border)] rounded-full overflow-hidden">
              <div
                class="h-1.5 rounded-full transition-all
                       {cbmPct > 100 ? 'bg-[var(--color-danger)]' : cbmPct > 80 ? 'bg-[var(--color-warning)]' : 'bg-[var(--color-primary)]'}"
                style="width: {Math.min(cbmPct, 100)}%"
              ></div>
            </div>
          </div>
        {/if}

        {#if weight !== null && wgtPct !== null}
          <div>
            <div class="flex justify-between text-[10px] text-[var(--color-muted)] mb-1">
              <span>Poids — <span class="font-medium text-[var(--color-text)]">{weight.toLocaleString('fr-FR')} kg</span> / {cap.kg.toLocaleString('fr-FR')} kg</span>
              <span class="font-semibold {wgtPct > 100 ? 'text-[var(--color-danger)]' : 'text-[var(--color-text)]'}">
                {wgtPct}%
                {#if costPerTon !== null}
                  &nbsp;·&nbsp;<span class="text-[var(--color-success)]">${fmtDec(costPerTon)}/t</span>
                {/if}
              </span>
            </div>
            <div class="h-1.5 bg-[var(--color-border)] rounded-full overflow-hidden">
              <div
                class="h-1.5 rounded-full transition-all
                       {wgtPct > 100 ? 'bg-[var(--color-danger)]' : wgtPct > 80 ? 'bg-[var(--color-warning)]' : 'bg-[var(--color-success)]'}"
                style="width: {Math.min(wgtPct, 100)}%"
              ></div>
            </div>
          </div>
        {/if}

        {#if costPerCbm !== null || costPerTon !== null}
          <div class="flex gap-4 pt-1 border-t border-[var(--color-border)] text-[10px] text-[var(--color-muted)]">
            {#if costPerCbm !== null}
              <span>Coût/CBM <span class="font-semibold text-[var(--color-text)]">${fmtDec(costPerCbm)}</span></span>
            {/if}
            {#if costPerTon !== null}
              <span>Coût/tonne <span class="font-semibold text-[var(--color-text)]">${fmtDec(costPerTon)}</span></span>
            {/if}
          </div>
        {/if}
      </div>
    {/if}

    <!-- Notices -->
    {#if result.proxy_route}
      <div class="border-t border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10 px-4 py-2 text-[10px] text-[var(--color-warning)]">
        Route {result.pol}→{result.pod} non trouvée — estimation basée sur
        <span class="font-mono font-semibold">{result.proxy_route}</span>
      </div>
    {:else if result.data_source === 'snapshot'}
      <div class="border-t border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-[10px] text-[var(--color-muted2)]">
        Données snapshot — peut ne pas refléter les conditions actuelles du marché
      </div>
    {/if}

  </div>
{/if}
