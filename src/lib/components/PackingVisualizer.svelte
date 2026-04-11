<script lang="ts">
  /**
   * PackingVisualizer — panneau d'analyse de chargement maritime.
   *
   * Panneau gauche réutilisable qui, à partir d'une liste de cartons placés,
   * calcule et affiche :
   *  - Taux de remplissage volumique et pondéral
   *  - Bilan équilibre par quadrant (règle SOLAS ≤ 30%)
   *  - Centre de gravité (CoG) et alerte de décentrage
   *  - Sélecteur de mode d'empilement (6 modes)
   *  - Rapport complet JSON exportable (generateLoadReport)
   *
   * Usage :
   *  <PackingVisualizer
   *    {boxes}
   *    {containerDims}
   *    containerVolume={33.1}
   *    containerMaxKg={26000}
   *    {mode}
   *    onModeChange={(m) => (packingMode = m)}
   *  />
   */
  import {
    computeCoG,
    computeBalanceScore,
    generateLoadReport,
    type PlacedBox,
    type ContainerDims,
    type PackingMode,
  } from "../services/packing";

  // ─── Définition des 6 modes ──────────────────────────────────────────────────
  const MODES: Array<{ value: PackingMode; icon: string; label: string; desc: string }> = [
    { value: "optimal",  icon: "⚡", label: "Optimal",     desc: "Densité max — gravité + LVF + support 80%" },
    { value: "colonnes", icon: "⬆",  label: "Colonnes",    desc: "Colonnes stables — densité poids + support 99%" },
    { value: "couches",  icon: "≋",  label: "Couches",     desc: "Couche par couche — boîtes plates d'abord" },
    { value: "strates",  icon: "☰",  label: "Strates",     desc: "Tiers ±10 cm — strates visuelles nettes" },
    { value: "pack",     icon: "⊟",  label: "Par produit", desc: "Blocs groupés — lourds au fond" },
    { value: "manual",   icon: "≡",  label: "Manuel",      desc: "Ordre légende — fragiles en dernier" },
  ];

  // ─── Props ───────────────────────────────────────────────────────────────────
  interface Props {
    /** Cartons retournés par packBoxes() ou packMultiple() — placed + unplaced */
    boxes: PlacedBox[];
    /** Dimensions intérieures du conteneur (m) */
    containerDims: ContainerDims;
    /** Volume intérieur en m³ (défaut : 33.1 m³ — 20GP) */
    containerVolume?: number;
    /** Payload max en kg (défaut : 26 000 kg — 20GP) */
    containerMaxKg?: number;
    /** Mode d'empilement actif */
    mode?: PackingMode;
    /** Callback déclenché quand l'utilisateur change de mode */
    onModeChange?: (m: PackingMode) => void;
  }

  let {
    boxes          = [],
    containerDims,
    containerVolume = 33.1,
    containerMaxKg  = 26_000,
    mode            = "optimal",
    onModeChange,
  }: Props = $props();

  // ─── Calculs dérivés ─────────────────────────────────────────────────────────
  const placed  = $derived(boxes.filter((b) => b.placed));
  const cog     = $derived(computeCoG(placed));
  const balance = $derived(computeBalanceScore(placed, containerDims));
  const report  = $derived.by(() =>
    generateLoadReport(boxes, containerDims, mode, containerVolume, containerMaxKg)
  );

  const fillVolPct   = $derived(report.fillRateVolume * 100);
  const fillWeightPct = $derived(report.fillRateWeight * 100);

  function volColor(pct: number): string {
    if (pct >= 80) return "#16a34a";
    if (pct >= 60) return "#f59e0b";
    return "#dc2626";
  }
  function weightColor(pct: number): string {
    if (pct < 80)  return "#16a34a";
    if (pct <= 95) return "#f59e0b";
    return "#dc2626";
  }

  // JSON du rapport simplifié (arrondi pour lisibilité)
  const reportJson = $derived.by(() => JSON.stringify(
    {
      mode:           report.mode,
      cog: {
        x: +report.cog.x.toFixed(3),
        y: +report.cog.y.toFixed(3),
        z: +report.cog.z.toFixed(3),
      },
      cogOffsetPct: {
        x: +(report.cogOffsetPct.x * 100).toFixed(1) + "%",
        z: +(report.cogOffsetPct.z * 100).toFixed(1) + "%",
      },
      cogAlert:       report.cogAlert,
      balance: {
        score:      report.balance.score,
        ok:         report.balance.ok,
        quadrants:  Object.fromEntries(
          Object.entries(report.balance.quadrants).map(([k, v]) => [k, +(v * 100).toFixed(1) + "%"])
        ),
      },
      fillRateVolume: fillVolPct.toFixed(1) + "%",
      fillRateWeight: fillWeightPct.toFixed(1) + "%",
      overloadRisk:   report.overloadRisk,
      placedCount:    report.placedCount,
      totalCount:     report.totalCount,
    },
    null,
    2
  ));

  let showReport  = $state(false);
  let copiedJson  = $state(false);

  function copyReportJson() {
    navigator.clipboard.writeText(reportJson).then(() => {
      copiedJson = true;
      setTimeout(() => { copiedJson = false; }, 2000);
    }).catch(() => { /* clipboard non disponible */ });
  }

  function downloadReportJson() {
    const blob     = new Blob([reportJson], { type: 'application/json' });
    const url      = URL.createObjectURL(blob);
    const a        = document.createElement('a');
    a.href         = url;
    a.download     = `load_report_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

<!--
  Panneau gauche autonome — s'intègre dans n'importe quel layout flex/grid.
  Hauteur gérée par le parent ; overflow-y: auto géré en interne.
-->
<div
  class="flex flex-col gap-3 p-4 overflow-y-auto text-[var(--color-text)]
         bg-[var(--color-surface)] border-r border-[var(--color-border)]"
>

  <!-- ── Titre ──────────────────────────────────────────────────────────────── -->
  <p class="text-xs font-semibold uppercase tracking-widest text-[var(--color-muted)]">
    Analyse chargement
  </p>

  <!-- ── Remplissage volumique ──────────────────────────────────────────────── -->
  <div>
    <div class="flex items-baseline justify-between mb-1">
      <p class="text-xs text-[var(--color-muted)]">Volume CBM</p>
      <span class="text-xs font-medium text-[var(--color-text)]">
        {(report.fillRateVolume * containerVolume).toFixed(2)} / {containerVolume} m³
      </span>
    </div>
    <div class="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
      <div
        class="h-full rounded-full transition-all duration-500"
        style="width:{fillVolPct.toFixed(1)}%; background:{volColor(fillVolPct)};"
      ></div>
    </div>
    <p class="text-xs mt-0.5 font-medium" style="color:{volColor(fillVolPct)};">
      {fillVolPct.toFixed(1)}%
      {#if report.cogAlert}
        <span class="ml-1.5 text-amber-400">⚠ CoG décentré</span>
      {/if}
    </p>
  </div>

  <!-- ── Remplissage pondéral ───────────────────────────────────────────────── -->
  <div>
    <div class="flex items-baseline justify-between mb-1">
      <p class="text-xs text-[var(--color-muted)]">Poids</p>
      <span class="text-xs font-medium text-[var(--color-text)]">
        {(report.fillRateWeight * containerMaxKg).toFixed(0)} / {containerMaxKg.toLocaleString()} kg
      </span>
    </div>
    <div class="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
      <div
        class="h-full rounded-full transition-all duration-500"
        style="width:{fillWeightPct.toFixed(1)}%; background:{weightColor(fillWeightPct)};"
      ></div>
    </div>
    <p class="text-xs mt-0.5 font-medium" style="color:{weightColor(fillWeightPct)};">
      {fillWeightPct.toFixed(1)}%
      {#if report.overloadRisk}
        <span class="ml-1.5 text-red-400">⚠ Surcharge</span>
      {/if}
    </p>
  </div>

  <!-- ── Compteur cartons ───────────────────────────────────────────────────── -->
  <div class="flex items-center justify-between text-xs">
    <span class="text-[var(--color-muted)]">Cartons placés</span>
    <span
      class="font-semibold {report.placedCount < report.totalCount ? 'text-amber-400' : ''}"
      style={report.placedCount === report.totalCount && report.totalCount > 0
        ? "color:#16a34a;" : ""}
    >
      {report.placedCount} / {report.totalCount}
    </span>
  </div>

  <hr class="border-[var(--color-border)]" />

  <!-- ── Équilibre par quadrants ────────────────────────────────────────────── -->
  <div>
    <div class="flex items-center justify-between mb-1.5">
      <p class="text-xs text-[var(--color-muted)] uppercase tracking-wide">Équilibre</p>
      {#if placed.length > 0}
        {#if balance.ok}
          <span class="text-[9px] font-semibold" style="color:#16a34a;">
            ✓ OK · {balance.score}/100
          </span>
        {:else}
          <span class="text-[9px] font-semibold text-amber-400">
            ⚠ {balance.score}/100
          </span>
        {/if}
      {/if}
    </div>

    {#if placed.length > 0}
      {@const q = balance.quadrants}
      <!-- Grille 2×2 — AV = côté porte, AR = fond -->
      <div class="grid grid-cols-2 gap-px" role="table" aria-label="Répartition poids par quadrant">
        {#each [
          { label: "AV-G", pct: q.frontLeft  },
          { label: "AV-D", pct: q.frontRight },
          { label: "AR-G", pct: q.rearLeft   },
          { label: "AR-D", pct: q.rearRight  },
        ] as cell (cell.label)}
          {@const bad = cell.pct > 0.30}
          <div
            class="flex flex-col items-center py-1.5 rounded text-[9px]
                   {bad
                     ? 'bg-amber-500/15 text-amber-400'
                     : 'bg-[var(--color-card)] text-[var(--color-muted)]'}"
            role="cell"
          >
            <span class="leading-none mb-0.5">{cell.label}</span>
            <span
              class="font-semibold leading-none
                     {bad ? 'text-amber-400' : 'text-[var(--color-text)]'}"
            >
              {(cell.pct * 100).toFixed(0)}%
            </span>
          </div>
        {/each}
      </div>
      <p class="text-[9px] text-[var(--color-muted)] mt-0.5 text-center">
        AV = porte · AR = fond · G/D = gauche/droite
      </p>

      <!-- CoG -->
      <div
        class="mt-1.5 rounded-lg px-2.5 py-1.5 text-[9px]
               {report.cogAlert
                 ? 'bg-amber-500/10 border border-amber-500/40'
                 : 'bg-[var(--color-card)]'}"
      >
        <span class="font-semibold text-[var(--color-text)]">CoG</span>
        <span class="text-[var(--color-muted)]"> · </span>
        <span class="text-[var(--color-muted)]">X </span>
        <span class="tabular-nums font-medium text-[var(--color-text)]">{cog.x.toFixed(2)}</span>
        <span class="text-[var(--color-muted)]"> m · Y </span>
        <span class="tabular-nums font-medium text-[var(--color-text)]">{cog.y.toFixed(2)}</span>
        <span class="text-[var(--color-muted)]"> m · Z </span>
        <span class="tabular-nums font-medium text-[var(--color-text)]">{cog.z.toFixed(2)}</span>
        <span class="text-[var(--color-muted)]"> m</span>
        {#if report.cogAlert}
          <span class="ml-1 text-amber-400 font-medium">⚠ ±20%</span>
        {/if}
      </div>

    {:else}
      <p class="text-[10px] text-[var(--color-muted)]">Aucun carton placé</p>
    {/if}
  </div>

  <hr class="border-[var(--color-border)]" />

  <!-- ── Sélecteur de mode ──────────────────────────────────────────────────── -->
  <div>
    <p class="text-xs text-[var(--color-muted)] uppercase tracking-wide mb-1.5">Mode d'empilement</p>
    <div class="flex flex-col gap-1">
      {#each MODES as m (m.value)}
        {@const active = mode === m.value}
        <button
          type="button"
          onclick={() => onModeChange?.(m.value)}
          class="flex items-center gap-2.5 px-2.5 py-2 rounded-lg border text-left transition-colors
                 {active
                   ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                   : 'border-[var(--color-border)] hover:bg-[var(--color-card)]'}"
        >
          <span
            class="text-sm w-4 text-center shrink-0 leading-none
                   {active ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)]'}"
          >{m.icon}</span>
          <div class="flex-1 min-w-0">
            <p
              class="text-xs font-medium leading-none mb-0.5
                     {active ? 'text-[var(--color-primary)]' : 'text-[var(--color-text)]'}"
            >{m.label}</p>
            <p class="text-[10px] text-[var(--color-muted)] leading-snug">{m.desc}</p>
          </div>
          {#if active}
            <span class="text-[var(--color-primary)] text-xs shrink-0 leading-none">✓</span>
          {/if}
        </button>
      {/each}
    </div>
  </div>

  <hr class="border-[var(--color-border)]" />

  <!-- ── Rapport complet JSON ───────────────────────────────────────────────── -->
  <div>
    <button
      type="button"
      onclick={() => (showReport = !showReport)}
      class="w-full flex items-center justify-between text-xs
             text-[var(--color-muted)] hover:text-[var(--color-text)] transition-colors"
    >
      <span class="uppercase tracking-wide">Rapport LoadReport</span>
      <span class="text-[10px] ml-2">{showReport ? "▲" : "▼"}</span>
    </button>

    {#if showReport}
      <!-- Actions JSON -->
      <div class="mt-2 flex gap-1.5">
        <button
          type="button"
          onclick={copyReportJson}
          class="flex items-center gap-1 px-2 py-1 rounded text-[10px] border transition-colors
                 {copiedJson
                   ? 'border-[var(--color-success)]/50 bg-[var(--color-success)]/10 text-[var(--color-success)]'
                   : 'border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
        >
          {copiedJson ? '✓ Copié' : '⎘ Copier'}
        </button>
        <button
          type="button"
          onclick={downloadReportJson}
          class="flex items-center gap-1 px-2 py-1 rounded text-[10px] border
                 border-[var(--color-border)] text-[var(--color-muted)]
                 hover:text-[var(--color-text)] transition-colors"
        >
          ↓ .json
        </button>
      </div>
      <pre
        class="mt-1.5 p-2.5 rounded-lg bg-[var(--color-card)]
               text-[8.5px] text-[var(--color-muted)] font-mono
               overflow-x-auto leading-relaxed whitespace-pre-wrap break-all"
      >{reportJson}</pre>
    {/if}
  </div>

</div>
