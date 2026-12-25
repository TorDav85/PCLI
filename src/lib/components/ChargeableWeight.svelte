<script lang="ts">
  import { Package, AlertTriangle, TrendingDown, CheckCircle } from 'lucide-svelte';

  type Mode = 'air' | 'sea' | 'road';
  type CountryKey = 'France' | 'Germany' | 'Italy' | 'Spain' | 'Netherlands' | 'Luxembourg' | 'Poland' | 'Belgium';

  interface Props {
    /** When set, locks the transport mode and hides the toggle */
    fixedMode?: Mode;
  }
  let { fixedMode }: Props = $props();

  const COUNTRY_LABELS: Record<CountryKey, string> = {
    France:      'France',
    Germany:     'Allemagne',
    Italy:       'Italie',
    Spain:       'Espagne',
    Netherlands: 'Pays-Bas',
    Luxembourg:  'Luxembourg',
    Poland:      'Pologne',
    Belgium:     'Belgique',
  };

  const THRESHOLDS = [21, 45, 71, 100, 300, 500];

  const GRIDS: Record<CountryKey, number[]> = {
    France:      [45, 43, 41, 41, 41, 41],
    Germany:     [43, 41, 39, 39, 39, 39],
    Italy:       [46, 44, 42, 42, 42, 42],
    Spain:       [46, 44, 42, 42, 42, 42],
    Netherlands: [46, 44, 42, 42, 42, 42],
    Luxembourg:  [46, 44, 42, 42, 42, 42],
    Poland:      [46, 44, 42, 42, 42, 42],
    Belgium:     [46, 44, 42, 42, 42, 42],
  };

  let length     = $state<number | null>(null);
  let width      = $state<number | null>(null);
  let height     = $state<number | null>(null);
  let actualKg   = $state<number | null>(null);
  let nbCartons  = $state<number>(1);
  let mode       = $state<Mode>(fixedMode ?? 'air');
  let country    = $state<CountryKey>('France');
  let customRate = $state<number | null>(null);

  function getRate(total: number, dest: CountryKey): number {
    const rates = GRIDS[dest];
    let idx = 0;
    for (let i = 0; i < THRESHOLDS.length; i++) {
      if (total >= THRESHOLDS[i]) idx = i;
    }
    return rates[idx];
  }

  function parseNum(e: Event): number | null {
    const v = parseFloat((e.currentTarget as HTMLInputElement).value);
    return isNaN(v) || v < 0 ? null : v;
  }

  const divisor = $derived.by(() => mode === 'air' ? 6000 : mode === 'sea' ? 1000 : 6000);

  const volPerCarton = $derived.by(() =>
    length && width && height && length > 0 && width > 0 && height > 0
      ? (length * width * height) / divisor
      : null
  );

  const chargeablePerCarton = $derived.by(() =>
    volPerCarton !== null && actualKg !== null
      ? Math.max(actualKg, volPerCarton)
      : null
  );

  const totalChargeable = $derived.by(() =>
    chargeablePerCarton !== null && nbCartons > 0
      ? chargeablePerCarton * nbCartons
      : null
  );

  const isBilledOnVolume = $derived.by(() =>
    volPerCarton !== null && actualKg !== null ? volPerCarton > actualKg : false
  );

  const gridRate = $derived.by(() =>
    totalChargeable !== null && totalChargeable >= THRESHOLDS[0]
      ? getRate(totalChargeable, country)
      : null
  );

  /** Custom rate wins over grid rate */
  const effectiveRate = $derived.by(() => customRate ?? gridRate);

  const freightRmb = $derived.by(() =>
    totalChargeable !== null && effectiveRate !== null
      ? Math.round(totalChargeable * effectiveRate)
      : null
  );

  const over25kg = $derived.by(() => actualKg !== null && actualKg > 25);

  const optimization = $derived.by(() => {
    if (
      !isBilledOnVolume ||
      volPerCarton === null || volPerCarton <= 0 ||
      actualKg === null || actualKg <= 0 ||
      !length || !width || !height ||
      totalChargeable === null
    ) return null;

    const currentVol   = length * width * height;
    const targetVol    = actualKg * divisor;          // cm³ for vol weight = actual weight
    const factor       = targetVol / currentVol;      // < 1
    const dimFactor    = Math.cbrt(factor);
    const maxL         = Math.max(1, Math.floor(length * dimFactor));
    const maxW         = Math.max(1, Math.floor(width  * dimFactor));
    const maxH         = Math.max(1, Math.floor(height * dimFactor));
    const volRedPct    = Math.round((1 - factor) * 100);

    const optimTotal   = actualKg * nbCartons;
    const rate         = customRate ?? getRate(totalChargeable, country);
    const optRate      = customRate ?? (optimTotal >= THRESHOLDS[0] ? getRate(optimTotal, country) : rate);
    const curCost      = Math.round(totalChargeable * rate);
    const optCost      = Math.round(optimTotal * optRate);
    const savings      = curCost - optCost;

    return { maxL, maxW, maxH, volRedPct, savings: savings > 0 ? savings : 0 };
  });

  function fmt(n: number, dec = 2): string {
    return n.toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
</script>

<div class="grid grid-cols-1 lg:grid-cols-2 gap-5">

  <!-- ── Formulaire ──────────────────────────────────────────────────────── -->
  <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-5 space-y-4">

    <h2 class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">
      Paramètres du colis
    </h2>

    <!-- Mode de transport -->
    {#if !fixedMode}
      <div>
        <p class="text-xs font-medium text-[var(--color-muted)] mb-2">Mode de transport</p>
        <div class="flex gap-2">
          {#each [['air', 'Aérien / Express', '÷6000'], ['sea', 'Cargo maritime', '÷1000'], ['road', 'Route', '÷6000']] as [val, label, hint]}
            <button
              type="button"
              onclick={() => { mode = val as Mode; }}
              class="flex-1 py-2 px-3 rounded-lg text-xs font-medium transition-colors border text-left
                     {mode === val
                       ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-white'
                       : 'bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-primary)]'}"
            >
              <span class="block font-semibold">{label}</span>
              <span class="text-[10px] opacity-70 font-mono">{hint}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}

    <!-- Dimensions -->
    <div>
      <p class="text-xs font-medium text-[var(--color-muted)] mb-2">Dimensions du carton (cm)</p>
      <div class="grid grid-cols-3 gap-2">
        {#each [['Longueur', 'L', 'length'], ['Largeur', 'W', 'width'], ['Hauteur', 'H', 'height']] as [lbl, short, field]}
          <div>
            <label for="cw-{field}" class="block text-[10px] text-[var(--color-muted)] mb-1">{lbl}</label>
            <input
              id="cw-{field}"
              type="number"
              min="0"
              step="0.1"
              placeholder="{short} cm"
              value={field === 'length' ? (length ?? '') : field === 'width' ? (width ?? '') : (height ?? '')}
              oninput={(e) => {
                const v = parseNum(e);
                if (field === 'length') length = v;
                else if (field === 'width') width = v;
                else height = v;
              }}
              class="w-full px-2 py-2 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg
                     text-sm text-[var(--color-text)] font-mono
                     focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent"
            />
          </div>
        {/each}
      </div>
    </div>

    <!-- Poids réel + Nb cartons -->
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label for="cw-weight" class="block text-xs font-medium text-[var(--color-muted)] mb-1">
          Poids réel / carton (kg)
        </label>
        <input
          id="cw-weight"
          type="number"
          min="0"
          step="0.1"
          placeholder="kg"
          value={actualKg ?? ''}
          oninput={(e) => { actualKg = parseNum(e); }}
          class="w-full px-3 py-2 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg
                 text-sm text-[var(--color-text)] font-mono
                 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent"
        />
      </div>
      <div>
        <label for="cw-cartons" class="block text-xs font-medium text-[var(--color-muted)] mb-1">
          Nombre de cartons
        </label>
        <input
          id="cw-cartons"
          type="number"
          min="1"
          step="1"
          bind:value={nbCartons}
          class="w-full px-3 py-2 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg
                 text-sm text-[var(--color-text)] font-mono
                 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent"
        />
      </div>
    </div>

    <!-- Destination -->
    <div>
      <label for="cw-country" class="block text-xs font-medium text-[var(--color-muted)] mb-1">
        Destination
      </label>
      <select
        id="cw-country"
        value={country}
        onchange={(e) => { country = (e.currentTarget as HTMLSelectElement).value as CountryKey; }}
        class="w-full px-3 py-2 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg
               text-sm text-[var(--color-text)]
               focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent"
      >
        {#each Object.entries(COUNTRY_LABELS) as [key, label]}
          <option value={key}>{label}</option>
        {/each}
      </select>
    </div>

    <!-- Prix / kg personnalisé -->
    <div>
      <label for="cw-rate" class="block text-xs font-medium text-[var(--color-muted)] mb-1">
        Prix / kg (¥) <span class="text-[10px] opacity-60">— vide = grille auto</span>
      </label>
      <input
        id="cw-rate"
        type="number"
        min="0"
        step="0.5"
        placeholder={gridRate !== null ? `Auto : ${gridRate} ¥/kg` : '¥/kg'}
        value={customRate ?? ''}
        oninput={(e) => { customRate = parseNum(e); }}
        class="w-full px-3 py-2 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg
               text-sm text-[var(--color-text)] font-mono
               focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent
               {customRate !== null ? 'ring-1 ring-[var(--color-warning)]' : ''}"
      />
    </div>

    <!-- Rappel formule -->
    <div class="text-[10px] text-[var(--color-muted)] bg-[var(--color-bg)] rounded-lg px-3 py-2 font-mono space-y-0.5">
      <p>Poids vol. = L × l × H (cm) ÷ {divisor}</p>
      <p>Poids taxable = max(poids réel, poids vol.)</p>
    </div>

    <!-- Avertissement 25 kg -->
    {#if over25kg}
      <div class="flex items-start gap-2 p-3 rounded-lg
                  bg-[var(--color-warning)]/10 border border-[var(--color-warning)]/30
                  text-[var(--color-warning)]">
        <AlertTriangle size={14} class="mt-0.5 shrink-0" />
        <p class="text-xs leading-relaxed">
          <span class="font-semibold">Poids &gt; 25 kg</span> — manutention mécanique obligatoire
          pour les travailleuses
          <span class="text-[10px] opacity-70">(Code du travail, art. R4541-9)</span>
        </p>
      </div>
    {/if}
  </div>

  <!-- ── Résultats ─────────────────────────────────────────────────────── -->
  <div class="space-y-3">

    {#if chargeablePerCarton === null}
      <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-8
                  flex flex-col items-center justify-center gap-3 text-center text-[var(--color-muted)]
                  h-full min-h-48">
        <Package size={36} class="opacity-20" />
        <p class="text-sm">
          Renseignez les dimensions et le poids<br/>pour calculer le poids taxable.
        </p>
      </div>

    {:else}
      {@const metrics = [
        { label: 'Poids volumétrique / ctn', value: volPerCarton !== null ? fmt(volPerCarton) + ' kg' : '—', danger: isBilledOnVolume },
        { label: 'Poids réel / ctn',          value: actualKg !== null ? fmt(actualKg) + ' kg' : '—',       danger: false },
        { label: 'Poids taxable / ctn',        value: fmt(chargeablePerCarton) + ' kg',                     danger: isBilledOnVolume },
        { label: 'Poids taxable total',        value: totalChargeable !== null ? fmt(totalChargeable) + ' kg' : '—', danger: isBilledOnVolume },
      ]}

      <!-- Résultats principaux -->
      <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 space-y-3">

        <!-- Indicateur de facturation -->
        {#if isBilledOnVolume}
          <div class="flex items-center gap-2 p-3 rounded-lg
                      bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30">
            <AlertTriangle size={15} class="text-[var(--color-danger)] shrink-0" />
            <p class="text-xs font-medium text-[var(--color-danger)]">
              Facturation au <strong>poids volumétrique</strong> — le volume dépasse le poids réel
            </p>
          </div>
        {:else}
          <div class="flex items-center gap-2 p-3 rounded-lg
                      bg-[#16a34a]/10 border border-[#16a34a]/30">
            <CheckCircle size={15} class="text-[#16a34a] shrink-0" />
            <p class="text-xs font-medium text-[#16a34a]">
              Facturation au <strong>poids réel</strong> — le poids réel dépasse le poids volumétrique
            </p>
          </div>
        {/if}

        <!-- 4 métriques -->
        <div class="grid grid-cols-2 gap-2">
          {#each metrics as m}
            <div class="bg-[var(--color-bg)] rounded-lg p-3">
              <p class="text-[10px] text-[var(--color-muted)] mb-0.5">{m.label}</p>
              <p class="text-sm font-semibold font-mono
                         {m.danger ? 'text-[var(--color-danger)]' : 'text-[var(--color-text)]'}">
                {m.value}
              </p>
            </div>
          {/each}
        </div>

        <!-- Coût fret -->
        <div class="border-t border-[var(--color-border)] pt-3 flex items-center justify-between gap-3">
          <div>
            <p class="text-xs font-medium text-[var(--color-muted)]">
              Coût fret estimé · {COUNTRY_LABELS[country]}
            </p>
            <p class="text-[10px] text-[var(--color-muted)] mt-0.5">
              UPS/DPD · ~10 jours ouvrés
              {#if effectiveRate !== null}
                · taux <span class="font-mono">{effectiveRate} ¥/kg</span>
                {#if customRate !== null}
                  <span class="text-[var(--color-warning)]">(manuel)</span>
                {/if}
              {/if}
            </p>
          </div>
          <div class="text-right shrink-0">
            {#if freightRmb !== null}
              <p class="text-2xl font-bold font-mono text-[var(--color-primary)]">
                ¥{freightRmb.toLocaleString('fr-FR')}
              </p>
            {:else}
              <p class="text-xs text-[var(--color-muted)] italic">
                En dessous du seuil min. (21 kg)
              </p>
            {/if}
          </div>
        </div>

        <!-- Paliers tarifaires -->
        {#if totalChargeable !== null && totalChargeable > 0}
          <div class="flex gap-1 flex-wrap pt-1">
            {#each THRESHOLDS as thresh, i}
              {@const isActive = totalChargeable >= thresh && totalChargeable < (THRESHOLDS[i + 1] ?? Infinity)}
              <div class="flex flex-col items-center px-2 py-1 rounded text-center transition-colors
                           {isActive
                             ? 'bg-[var(--color-primary)] text-white'
                             : 'bg-[var(--color-bg)] text-[var(--color-muted)]'}">
                <span class="text-[9px] leading-tight">{thresh}kg+</span>
                <span class="text-[10px] font-mono font-bold leading-tight">{GRIDS[country][i]}¥</span>
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Suggestions d'optimisation -->
      {#if optimization}
        <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 space-y-3">
          <div class="flex items-center gap-2">
            <TrendingDown size={14} class="text-[var(--color-warning)]" />
            <h3 class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">
              Optimisation possible
            </h3>
          </div>

          <div class="space-y-2 text-xs">
            <div class="flex items-center justify-between bg-[var(--color-bg)] rounded-lg px-3 py-2">
              <span class="text-[var(--color-muted)]">Dimensions max. (poids vol. = poids réel)</span>
              <span class="font-mono font-semibold text-[var(--color-text)]">
                {optimization.maxL} × {optimization.maxW} × {optimization.maxH} cm
              </span>
            </div>

            <div class="flex items-center justify-between bg-[var(--color-bg)] rounded-lg px-3 py-2">
              <span class="text-[var(--color-muted)]">Réduction de volume nécessaire</span>
              <span class="font-mono font-semibold text-[var(--color-danger)]">
                -{optimization.volRedPct}%
              </span>
            </div>

            {#if optimization.savings > 0}
              <div class="flex items-center justify-between bg-[#16a34a]/10 border border-[#16a34a]/30 rounded-lg px-3 py-2">
                <span class="text-[var(--color-muted)]">Économie estimée si optimisé</span>
                <span class="font-mono font-semibold text-[#16a34a]">
                  ¥{optimization.savings.toLocaleString('fr-FR')}
                </span>
              </div>
            {/if}

            <p class="text-[10px] text-[var(--color-muted)] italic border-t border-[var(--color-border)] pt-2">
              💡 Une réduction de 10% sur chaque dimension = 27% de volume en moins = 27% d'économies sur le fret
            </p>
          </div>
        </div>
      {/if}

    {/if}
  </div>
</div>
