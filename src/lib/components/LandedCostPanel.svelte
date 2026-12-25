<script lang="ts">
  import type { ListePrix } from '$lib/stores/produits.store';
  import type { TauxChange } from '$lib/services/pricing';
  import type { LandedCostResult } from '$lib/services/landed-cost';
  import { computeLandedCost } from '$lib/services/landed-cost';
  import type { EstimateResponse } from '$lib/services/freight';
  import { estimateFreight } from '$lib/services/freight';
  import { writeLandedCostExcel, saveExcelFile } from '$lib/services/excel';
  import PortSelector from '$lib/components/fret/PortSelector.svelte';
  import ContainerPicker from '$lib/components/fret/ContainerPicker.svelte';

  interface Props {
    liste: ListePrix;
    taux: TauxChange;
    suggestedContainerType: '20GP' | '40GP' | '40HC';
    onShowToast: (msg: string, type: string) => void;
  }

  let { liste, taux, suggestedContainerType, onShowToast }: Props = $props();

  let pol           = $state('');
  let pod           = $state('');
  let containerType = $state<'20GP' | '40GP' | '40HC'>(suggestedContainerType);
  let departureDate = $state(new Date().toISOString().slice(0, 10));
  let result        = $state<LandedCostResult | null>(null);

  // ── Override taux douane ───────────────────────────────────────────────────
  /** Taux de droit manuel par produit id (%). Override le taux MFN du code HS. */
  let tauxOverrides  = $state<Record<string, number>>({});
  let antidumpingTaux = $state<Record<string, number>>({});
  /** Dernier freight calculé — permet de recomputer quand les overrides changent. */
  let lastFreight    = $state<EstimateResponse | null>(null);

  // ── Export ─────────────────────────────────────────────────────────────────
  let exportingXlsx  = $state(false);

  // ── Simulation marge (Ph13) ────────────────────────────────────────────────
  let pvCible       = $state<number | null>(null); // PV cible par CTN (EUR)
  let margeCible    = $state<number | null>(null);  // Marge cible %

  // Reset result when list changes
  $effect(() => {
    void liste.id;
    result = null;
    pvCible = null;
    margeCible = null;
    tauxOverrides = {};
    antidumpingTaux = {};
    lastFreight = null;
  });

  $effect(() => {
    if (containerType !== suggestedContainerType) {
      containerType = suggestedContainerType;
    }
  });

  // ── Simulation marge dérivée ──────────────────────────────────────────────
  /** Coût moyen total (avec droits) par CTN toutes lignes confondues */
  const coutMoyenParCtn = $derived.by(() => {
    if (!result || result.lines.length === 0) return null;
    const totalQte = result.lines.reduce((s, l) => s + (l.produit.qte_carton ?? 0), 0);
    return totalQte > 0 ? result.total_final_eur / totalQte : null;
  });

  const margeSimulee = $derived.by(() => {
    const cout = coutMoyenParCtn;
    if (!cout || !pvCible || pvCible <= 0) return null;
    return ((pvCible - cout) / pvCible) * 100;
  });

  const pvMinimum = $derived.by(() => {
    const cout = coutMoyenParCtn;
    if (!cout || !margeCible || margeCible >= 100) return null;
    return cout / (1 - margeCible / 100);
  });

  // ── Helpers ────────────────────────────────────────────────────────────────
  function fmt(n: number) {
    return n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtPct(n: number) {
    return n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  function handleCalculer() {
    if (!pol || !pod) {
      onShowToast('Veuillez saisir un port de départ (POL) et d\'arrivée (POD).', 'error');
      return;
    }
    const freight = estimateFreight({ pol, pod, container_type: containerType, departure_date: departureDate });
    lastFreight   = freight;
    tauxOverrides = {}; // reset overrides à chaque nouveau calcul
    antidumpingTaux = {};
    result        = computeLandedCost(liste.produits, freight, taux, {});
  }

  function setOverride(produitId: string, val: string) {
    const n = parseFloat(val.replace(',', '.'));
    if (!isNaN(n) && n >= 0) {
      tauxOverrides = { ...tauxOverrides, [produitId]: n };
    } else {
      const { [produitId]: _, ...rest } = tauxOverrides;
      tauxOverrides = rest;
    }
    if (lastFreight) {
      result = computeLandedCost(liste.produits, lastFreight, taux, tauxOverrides, antidumpingTaux);
    }
  }

  function setAntidumping(produitId: string, value: string) {
    const tauxAdditionnel = Number(value.replace(',', '.'));
    antidumpingTaux = { ...antidumpingTaux, [produitId]: Number.isFinite(tauxAdditionnel) && tauxAdditionnel > 0 ? tauxAdditionnel : 0 };
    if (lastFreight) {
      result = computeLandedCost(liste.produits, lastFreight, taux, tauxOverrides, antidumpingTaux);
    }
  }

  async function handleExportXlsx() {
    if (!result) return;
    exportingXlsx = true;
    try {
      const bytes = writeLandedCostExcel(liste.titre, result, { pol, pod, container: containerType });
      const slug  = liste.titre.replace(/[^a-z0-9]/gi, '_').toLowerCase().slice(0, 30);
      const path  = await saveExcelFile(bytes, `landed_cost_${slug}.xlsx`);
      onShowToast(`Export enregistré : ${path}`, 'success');
    } catch (e) {
      onShowToast('Erreur export Excel', 'error');
    } finally {
      exportingXlsx = false;
    }
  }
</script>

<div class="border-t border-[var(--color-border)] bg-[var(--color-surface)]/50">

  <!-- Header -->
  <div class="px-6 py-4 border-b border-[var(--color-border)]">
    <h3 class="text-sm font-semibold text-[var(--color-text)]">Coût débarqué</h3>
    <p class="text-xs text-[var(--color-muted)] mt-0.5">
      Répartition du fret au prorata du CBM, droits de douane et antidumping manuel par produit
    </p>
  </div>

  <!-- Configuration fret -->
  <div class="px-6 py-4 space-y-4">
    <div class="grid grid-cols-2 gap-4">
      <PortSelector bind:value={pol} label="Port de départ (POL)" />
      <PortSelector bind:value={pod} label="Port d'arrivée (POD)" />
    </div>

    <div class="flex flex-wrap items-end gap-4">
      <div class="flex-1 min-w-[260px]">
        <p class="text-[10px] font-medium text-[var(--color-muted2)] uppercase tracking-wide mb-1.5">
          Type de conteneur
        </p>
        <ContainerPicker bind:value={containerType} />
      </div>

      <div>
        <label for="lc-departure-date" class="block text-[10px] font-medium text-[var(--color-muted2)] uppercase tracking-wide mb-1.5">
          Date de départ
        </label>
        <input
          id="lc-departure-date"
          type="date"
          bind:value={departureDate}
          class="px-3 py-2 text-sm bg-[var(--color-card)] border border-[var(--color-border)]
                 rounded text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
        />
      </div>

      <button
        onclick={handleCalculer}
        class="px-4 py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)]
               text-white text-sm font-medium rounded transition-colors"
      >
        Calculer
      </button>
    </div>
  </div>

  <!-- Résultats -->
  {#if result}

    <!-- ── Barre actions résultats ────────────────────────────────────────── -->
    <div class="mx-6 mb-3 flex items-center justify-between">
      <p class="text-[10px] text-[var(--color-muted)]">
        {result.lines.length} produit{result.lines.length > 1 ? 's' : ''} inclus
        {#if result.skipped.length > 0}
          · <span style="color: var(--color-warning)">{result.skipped.length} exclu{result.skipped.length > 1 ? 's' : ''}</span>
        {/if}
      </p>
      <button
        onclick={handleExportXlsx}
        disabled={exportingXlsx}
        class="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors
               bg-[var(--color-success)]/10 border border-[var(--color-success)]/30
               hover:bg-[var(--color-success)]/20 disabled:opacity-50"
        style="color: var(--color-success)"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
          <line x1="12" y1="18" x2="12" y2="12"/><polyline points="9 15 12 18 15 15"/>
        </svg>
        {exportingXlsx ? 'Export…' : 'Export .xlsx'}
      </button>
    </div>

    <!-- ── Résumé global (5 KPI) ─────────────────────────────────────────── -->
    <div class="mx-6 mb-4 grid grid-cols-5 gap-3">
      <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg px-3 py-3">
        <p class="text-[9px] text-[var(--color-muted2)] uppercase tracking-wide">Marchandise</p>
        <p class="text-base font-bold text-[var(--color-text)] mt-0.5">€{fmt(result.pa_total_eur)}</p>
      </div>
      <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg px-3 py-3">
        <p class="text-[9px] text-[var(--color-muted2)] uppercase tracking-wide">Fret total</p>
        <p class="text-base font-bold text-[var(--color-text)] mt-0.5">€{fmt(result.freight_eur)}</p>
        <p class="text-[9px] text-[var(--color-muted)]">${result.freight_usd.toLocaleString('fr-FR')}</p>
      </div>
      <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg px-3 py-3">
        <p class="text-[9px] text-[var(--color-muted2)] uppercase tracking-wide">Droits et antidumping</p>
        <p class="text-base font-bold mt-0.5"
           style="color: {result.has_droits ? 'var(--color-danger)' : 'var(--color-muted)'}">
          €{fmt(result.droits_total_eur + result.antidumping_total_eur)}
        </p>
        {#if !result.has_droits && result.antidumping_total_eur === 0}
          <p class="text-[9px]" style="color: var(--color-muted)">Ajoutez codes HS</p>
        {/if}
      </div>
      <div class="bg-[var(--color-card)] border border-[var(--color-primary)]/30 rounded-lg px-3 py-3">
        <p class="text-[9px] text-[var(--color-muted2)] uppercase tracking-wide">Coût total</p>
        <p class="text-base font-bold mt-0.5" style="color: var(--color-primary)">
          €{fmt(result.total_final_eur)}
        </p>
        <p class="text-[9px]" style="color: var(--color-muted)">PA+fret+droits</p>
      </div>
      <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg px-3 py-3">
        <p class="text-[9px] text-[var(--color-muted2)] uppercase tracking-wide">Part fret</p>
        <p class="text-base font-bold mt-0.5" style="color: var(--color-warning)">
          {fmtPct(result.pct_fret_global)}%
        </p>
        <p class="text-[9px]" style="color: var(--color-muted)">{fmt(result.cbm_total)} CBM</p>
      </div>
    </div>

    <!-- ── Table détail par produit ───────────────────────────────────────── -->
    {#if result.lines.length > 0}
      <div class="mx-6 mb-4 border border-[var(--color-border)] rounded-lg overflow-hidden">
        <table class="w-full text-xs">
          <thead>
            <tr class="bg-[var(--color-surface)] border-b border-[var(--color-border)]">
              <th class="text-left px-3 py-2 font-medium text-[var(--color-muted2)] uppercase tracking-wide">Réf</th>
              <th class="text-left px-3 py-2 font-medium text-[var(--color-muted2)] uppercase tracking-wide">Description</th>
              <th class="text-right px-3 py-2 font-medium text-[var(--color-muted2)] uppercase tracking-wide">PA EUR×qté</th>
              <th class="text-right px-3 py-2 font-medium text-[var(--color-muted2)] uppercase tracking-wide">CBM</th>
              <th class="text-right px-3 py-2 font-medium text-[var(--color-muted2)] uppercase tracking-wide">Fret</th>
              <th class="text-right px-3 py-2 font-medium text-[var(--color-muted2)] uppercase tracking-wide">HS / Droits</th>
              <th class="text-right px-3 py-2 font-medium text-[var(--color-muted2)] uppercase tracking-wide">Antidumping</th>
              <th class="text-right px-3 py-2 font-medium text-[var(--color-muted2)] uppercase tracking-wide">Coût total</th>
              <th class="text-right px-3 py-2 font-medium text-[var(--color-muted2)] uppercase tracking-wide">/CTN</th>
              <th class="text-right px-3 py-2 font-medium text-[var(--color-muted2)] uppercase tracking-wide">% Fret</th>
            </tr>
          </thead>
          <tbody>
            {#each result.lines as line}
              <tr class="border-b border-[var(--color-border)]/50 hover:bg-[var(--color-card)] transition-colors">
                <td class="px-3 py-2 font-mono text-[var(--color-muted)]">{line.produit.ref || '—'}</td>
                <td class="px-3 py-2 text-[var(--color-text)] max-w-[140px] truncate">
                  {line.produit.description || '—'}
                </td>
                <td class="px-3 py-2 text-right font-mono text-[var(--color-text)]">
                  €{fmt(line.pa_eur)} × {line.produit.qte_carton}
                </td>
                <td class="px-3 py-2 text-right font-mono text-[var(--color-muted)]">
                  {line.cbm_produit.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} m³
                </td>
                <td class="px-3 py-2 text-right font-mono" style="color: var(--color-warning)">
                  €{fmt(line.fret_alloue_eur)}
                </td>
                <td class="px-3 py-2 text-right">
                  {#each [tauxOverrides[line.produit.id] !== undefined] as isOverride}
                    <div class="flex flex-col items-end gap-0.5">
                      <span class="text-[9px]" style="color: var(--color-muted2)">
                        {line.produit.hs_code ?? '—'}
                      </span>
                      <div class="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.1"
                          value={line.droits_taux}
                          onchange={(e) => setOverride(line.produit.id, (e.target as HTMLInputElement).value)}
                          title="Taux douane % — modifiable (override MFN)"
                          class="w-14 px-1.5 py-0.5 text-[11px] font-mono text-right rounded
                                 border focus:outline-none transition-colors
                                 {isOverride
                                   ? 'border-[var(--color-warning)]/60 bg-[var(--color-warning)]/10'
                                   : 'border-[var(--color-border)] bg-[var(--color-card)]'}"
                          style="color: {line.droits_taux > 0 ? 'var(--color-danger)' : 'var(--color-muted)'}"
                        />
                        <span class="text-[10px]" style="color: {line.droits_taux > 0 ? 'var(--color-danger)' : 'var(--color-muted)'}">%</span>
                      </div>
                      {#if line.droits_taux > 0}
                        <span class="font-mono text-[10px]" style="color: var(--color-danger)">
                          €{fmt(line.droits_eur)}
                        </span>
                      {/if}
                      {#if isOverride}
                        <span class="text-[9px]" style="color: var(--color-warning)">override</span>
                      {/if}
                    </div>
                  {/each}
                </td>
                <td class="px-3 py-2 text-right">
                  <div class="flex flex-col items-end gap-0.5">
                    <div class="flex items-center gap-1">
                      <input type="number" min="0" step="0.1" value={line.antidumping_taux}
                        aria-label="Taux antidumping pour {line.produit.ref}"
                        onchange={(e) => setAntidumping(line.produit.id, (e.target as HTMLInputElement).value)}
                        class="w-16 px-1.5 py-0.5 text-[11px] font-mono text-right rounded border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-text)]" />
                      <span class="text-[10px] text-[var(--color-muted)]">%</span>
                    </div>
                    {#if line.antidumping_eur > 0}
                      <span class="font-mono text-[10px]" style="color: var(--color-danger)">€{fmt(line.antidumping_eur)}</span>
                    {/if}
                  </div>
                </td>
                <td class="px-3 py-2 text-right font-mono font-semibold" style="color: var(--color-primary)">
                  €{fmt(line.cout_total_eur)}
                </td>
                <td class="px-3 py-2 text-right font-mono" style="color: var(--color-primary)">
                  €{fmt(line.cout_total_par_carton)}
                </td>
                <td class="px-3 py-2 text-right">
                  <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold
                    {line.pct_fret > 30 ? 'bg-[var(--color-danger)]/20 text-[var(--color-danger)]'
                    : line.pct_fret > 20 ? 'bg-[var(--color-warning)]/20 text-[var(--color-warning)]'
                    : 'bg-[var(--color-success)]/20 text-[var(--color-success)]'}">
                    {fmtPct(line.pct_fret)}%
                  </span>
                </td>
              </tr>
            {/each}
            <!-- Total row -->
            <tr class="bg-[var(--color-surface)] font-semibold text-[var(--color-text)] border-t border-[var(--color-border)]">
              <td class="px-3 py-2" colspan="2">Total</td>
              <td class="px-3 py-2 text-right font-mono">€{fmt(result.pa_total_eur)}</td>
              <td class="px-3 py-2 text-right font-mono text-[var(--color-muted)]">
                {result.cbm_total.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} m³
              </td>
              <td class="px-3 py-2 text-right font-mono" style="color: var(--color-warning)">
                €{fmt(result.freight_eur)}
              </td>
              <td class="px-3 py-2 text-right font-mono text-xs" style="color: var(--color-danger)">
                {#if result.has_droits}€{fmt(result.droits_total_eur)}{:else}—{/if}
              </td>
              <td class="px-3 py-2 text-right font-mono text-xs" style="color: var(--color-danger)">
                €{fmt(result.antidumping_total_eur)}
              </td>
              <td class="px-3 py-2 text-right font-mono font-bold" style="color: var(--color-primary)">
                €{fmt(result.total_final_eur)}
              </td>
              <td class="px-3 py-2"></td>
              <td class="px-3 py-2 text-right">
                <span class="text-[10px]" style="color: var(--color-muted)">{fmtPct(result.pct_fret_global)}%</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    {/if}

    <!-- ── Simulation marge (Ph13) ────────────────────────────────────────── -->
    {#if coutMoyenParCtn !== null}
      <div class="mx-6 mb-4 p-4 rounded-xl border border-[var(--color-primary)]/20
                  bg-[var(--color-primary)]/5">
        <p class="text-xs font-semibold text-[var(--color-text)] mb-3">
          📊 Simulation de marge
          <span class="font-normal text-[var(--color-muted)] ml-1">
            — coût total moyen : <strong>€{fmt(coutMoyenParCtn)}</strong>/CTN (PA+fret{result.has_droits ? '+droits' : ''})
          </span>
        </p>

        <div class="grid grid-cols-2 gap-6">
          <!-- Colonne A : entrer PV → voir marge -->
          <div class="space-y-2">
            <p class="text-[10px] font-semibold text-[var(--color-muted2)] uppercase tracking-wide">
              PV cible → Marge
            </p>
            <div class="flex items-center gap-2">
              <span class="text-xs text-[var(--color-muted)]">PV/CTN €</span>
              <input
                type="number"
                min="0"
                step="0.01"
                bind:value={pvCible}
                placeholder="ex: 25.00"
                class="flex-1 px-2.5 py-1.5 text-sm font-mono bg-[var(--color-card)]
                       border border-[var(--color-border)] rounded-lg text-[var(--color-text)]
                       focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
            {#if margeSimulee !== null}
              <div class="flex items-center gap-2 px-3 py-2 rounded-lg
                          {margeSimulee < 0 ? 'bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30'
                           : margeSimulee < 20 ? 'bg-[var(--color-warning)]/10 border border-[var(--color-warning)]/30'
                           : 'bg-[var(--color-success)]/10 border border-[var(--color-success)]/30'}">
                <span class="text-xs text-[var(--color-muted)]">Marge :</span>
                <span class="text-sm font-bold font-mono"
                      style="color: {margeSimulee < 0 ? 'var(--color-danger)'
                                      : margeSimulee < 20 ? 'var(--color-warning)'
                                      : 'var(--color-success)'}">
                  {fmtPct(margeSimulee)}%
                </span>
                <span class="text-[10px] text-[var(--color-muted)] ml-auto">
                  (€{fmt(pvCible! - coutMoyenParCtn)} brut/CTN)
                </span>
              </div>
            {/if}
          </div>

          <!-- Colonne B : entrer marge → voir PV minimum -->
          <div class="space-y-2">
            <p class="text-[10px] font-semibold text-[var(--color-muted2)] uppercase tracking-wide">
              Marge cible → PV minimum
            </p>
            <div class="flex items-center gap-2">
              <span class="text-xs text-[var(--color-muted)]">Marge %</span>
              <input
                type="number"
                min="0"
                max="99"
                step="0.5"
                bind:value={margeCible}
                placeholder="ex: 30"
                class="flex-1 px-2.5 py-1.5 text-sm font-mono bg-[var(--color-card)]
                       border border-[var(--color-border)] rounded-lg text-[var(--color-text)]
                       focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
            {#if pvMinimum !== null}
              <div class="flex items-center gap-2 px-3 py-2 rounded-lg
                          bg-[var(--color-success)]/10 border border-[var(--color-success)]/30">
                <span class="text-xs text-[var(--color-muted)]">PV min :</span>
                <span class="text-sm font-bold font-mono" style="color: var(--color-success)">
                  €{fmt(pvMinimum)}/CTN
                </span>
              </div>
            {/if}
          </div>
        </div>

        {#if !result.has_droits}
          <p class="mt-3 text-[10px]" style="color: var(--color-warning)">
            ⚠ Aucun code HS renseigné — les droits de douane ne sont pas inclus dans ce calcul.
            Ajoutez les codes HS dans vos produits pour plus de précision.
          </p>
        {/if}
      </div>
    {/if}

    <!-- Avertissement produits exclus -->
    {#if result.skipped.length > 0}
      <div class="mx-6 mb-4 px-4 py-2 bg-[var(--color-warning)]/10 border border-[var(--color-warning)]/30
                  rounded text-[10px] text-[var(--color-warning)]">
        {result.skipped.length} produit{result.skipped.length > 1 ? 's' : ''} exclu{result.skipped.length > 1 ? 's' : ''}
        (CBM ou quantité manquant{result.skipped.length > 1 ? 's' : ''}) :
        {result.skipped.map(p => p.ref || p.description || 'sans nom').join(', ')}
      </div>
    {/if}

    <div class="mx-6 mb-4 text-[10px]" style="color: var(--color-muted2)">
      Estimation snapshot — fret et droits indicatifs. Consultez un freight forwarder et un agent en douane pour des tarifs fermes.
    </div>
  {/if}

</div>
