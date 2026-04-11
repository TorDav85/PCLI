<script lang="ts">
  interface Props {
    cbm: number | null;
    weight: number | null;
  }

  let { cbm = $bindable(null), weight = $bindable(null) }: Props = $props();

  function handleCbm(e: Event) {
    const v = parseFloat((e.target as HTMLInputElement).value);
    cbm = isNaN(v) || v <= 0 ? null : v;
  }

  function handleWeight(e: Event) {
    const v = parseFloat((e.target as HTMLInputElement).value);
    weight = isNaN(v) || v <= 0 ? null : v;
  }
</script>

<div>
  <p class="block text-xs font-medium text-[var(--color-muted)] mb-1">
    Détails cargo <span class="text-[var(--color-muted2)] font-normal">(optionnel)</span>
  </p>
  <div class="grid grid-cols-2 gap-3">
    <div class="relative">
      <label for="cargo-cbm" class="sr-only">Volume en CBM</label>
      <input
        id="cargo-cbm"
        type="number"
        min="0.1"
        step="0.1"
        value={cbm ?? ''}
        placeholder="Volume"
        oninput={handleCbm}
        class="w-full pl-3 pr-12 py-2 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
               text-sm text-[var(--color-text)] placeholder-[var(--color-muted2)]
               focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent"
      />
      <span class="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--color-muted2)] pointer-events-none">CBM</span>
    </div>
    <div class="relative">
      <label for="cargo-weight" class="sr-only">Poids en kg</label>
      <input
        id="cargo-weight"
        type="number"
        min="1"
        step="1"
        value={weight ?? ''}
        placeholder="Poids"
        oninput={handleWeight}
        class="w-full pl-3 pr-10 py-2 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
               text-sm text-[var(--color-text)] placeholder-[var(--color-muted2)]
               focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent"
      />
      <span class="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--color-muted2)] pointer-events-none">kg</span>
    </div>
  </div>
</div>
