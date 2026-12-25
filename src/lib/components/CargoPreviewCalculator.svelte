<script lang="ts">
  import type { Produit } from '../stores/produits.store';
  import { calculateCargoPreview } from '../services/cargo-preview';

  interface Props {
    produits: Produit[];
    percentage: number;
    applyToScene: boolean;
  }

  let { produits, percentage = $bindable(0), applyToScene = $bindable(false) }: Props = $props();
  let productId = $state('');
  let length = $state<number | undefined>(60);
  let width = $state<number | undefined>(35);
  let height = $state<number | undefined>(50);
  let gross = $state<number | undefined>(44);
  let quantity = $state<number | undefined>(1);

  const result = $derived.by(() => {
    if (length === undefined || width === undefined || height === undefined || gross === undefined || quantity === undefined) return null;
    return calculateCargoPreview({ lengthCm: length, widthCm: width, heightCm: height }, gross, quantity, percentage);
  });

  function selectProduct(id: string) {
    productId = id;
    const product = produits.find(p => p.id === id);
    if (!product) return;
    length = product.dim_l_cm ?? undefined;
    width = product.dim_l2_cm ?? undefined;
    height = product.dim_h_cm ?? undefined;
    gross = product.poids_brut_kg ?? undefined;
    quantity = Math.max(1, Math.round(product.qte_carton ?? 1));
  }

  function format(value: number, decimals = 2) {
    return value.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }

  const fieldClass = 'w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1.5 text-sm text-[var(--color-text)]';
</script>

<div class="space-y-4 text-[var(--color-text)]">
  {#if produits.length > 0}
    <label class="block text-xs text-[var(--color-muted)]">
      Charger un produit de la liste
      <select class="{fieldClass} mt-1" value={productId} onchange={(e) => selectProduct(e.currentTarget.value)}>
        <option value="">Saisie libre</option>
        {#each produits as product (product.id)}
          <option value={product.id}>{product.ref} · {product.description}</option>
        {/each}
      </select>
    </label>
  {/if}

  <div class="grid grid-cols-3 gap-2">
    <label class="text-xs text-[var(--color-muted)]">Longueur (cm)<input class="{fieldClass} mt-1" type="number" min="0.01" step="any" bind:value={length} /></label>
    <label class="text-xs text-[var(--color-muted)]">Largeur (cm)<input class="{fieldClass} mt-1" type="number" min="0.01" step="any" bind:value={width} /></label>
    <label class="text-xs text-[var(--color-muted)]">Hauteur (cm)<input class="{fieldClass} mt-1" type="number" min="0.01" step="any" bind:value={height} /></label>
    <label class="text-xs text-[var(--color-muted)]">Poids brut / carton (kg)<input class="{fieldClass} mt-1" type="number" min="0" step="any" bind:value={gross} /></label>
    <label class="text-xs text-[var(--color-muted)]">Nombre de cartons<input class="{fieldClass} mt-1" type="number" min="1" step="1" bind:value={quantity} /></label>
    <label class="text-xs text-[var(--color-muted)]">Majoration volume (%)
      <input class="{fieldClass} mt-1" type="number" min="0" max="500" step="0.5" value={percentage}
        oninput={(e) => { percentage = Math.min(500, Math.max(0, e.currentTarget.valueAsNumber || 0)); }} />
    </label>
  </div>

  {#if result}
    <div class="rounded-lg border border-[var(--color-border)] p-3 space-y-2 text-sm">
      <p>Volume / carton <strong class="float-right">{format(result.volumeM3, 4)} m³</strong></p>
      <p>Volume majoré / carton <strong class="float-right">{format(result.adjustedVolumeM3, 4)} m³</strong></p>
      <p>Volume total majoré <strong class="float-right">{format(result.totalVolumeM3, 4)} m³</strong></p>
      <p>Poids brut total <strong class="float-right">{format(result.totalGrossKg)} kg</strong></p>
      <p class="text-xs text-[var(--color-muted)]">
        Dimensions majorées / carton · {format(result.adjustedDimensions.lengthCm)} × {format(result.adjustedDimensions.widthCm)} × {format(result.adjustedDimensions.heightCm)} cm
      </p>
    </div>
    <div class="grid grid-cols-2 gap-3 text-sm">
      {#each [
        { label: 'Aérien', divisor: '6 000', raw: result.airKg, adjusted: result.adjustedAirKg, total: result.totalAirChargeableKg },
        { label: 'Cargo', divisor: '1 000', raw: result.cargoKg, adjusted: result.adjustedCargoKg, total: result.totalCargoChargeableKg },
      ] as mode}
        <div class="rounded-lg bg-[var(--color-card)] p-3 space-y-1">
          <h3 class="font-semibold">{mode.label} ÷ {mode.divisor}</h3>
          <p class="text-xs text-[var(--color-muted)]">Volumétrique / carton</p>
          <p class="text-xs text-[var(--color-muted)]">{(length ?? 0).toLocaleString('fr-FR')} × {(width ?? 0).toLocaleString('fr-FR')} × {(height ?? 0).toLocaleString('fr-FR')} ÷ {mode.divisor}</p>
          <p>{format(mode.raw)} kg</p>
          <p class="text-xs text-[var(--color-muted)]">Après majoration</p>
          <p>{format(mode.adjusted)} kg</p>
          <p class="border-t border-[var(--color-border)] pt-1 font-semibold text-[var(--color-primary)]">Taxable total : {format(mode.total)} kg</p>
        </div>
      {/each}
    </div>
    <p class="text-xs text-[var(--color-muted)]">Poids taxable = maximum du poids brut et du poids volumétrique majoré, par carton.</p>
  {:else}
    <p class="text-xs text-[var(--color-warning)]">Renseignez des dimensions positives, un poids valide et un nombre entier de cartons.</p>
  {/if}

  <label class="flex items-start gap-2 text-xs">
    <input type="checkbox" bind:checked={applyToScene} class="mt-0.5" />
    <span>Appliquer la majoration de volume au placement 3D de toute la liste.
      <span class="block text-[var(--color-muted)]">Les trois dimensions sont agrandies proportionnellement. Les données enregistrées restent inchangées.</span>
    </span>
  </label>
</div>
