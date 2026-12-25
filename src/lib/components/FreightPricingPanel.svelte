<script lang="ts">
  import type { MultiCargoItem } from '../services/multi-cargo';
  import { calculateFreightPricing, type FreightPricing } from '../services/freight-pricing';

  interface Props {
    items: MultiCargoItem[];
    airRate: number | null;
    cargoRate: number | null;
    currency?: string;
  }
  let { items, airRate = $bindable(null), cargoRate = $bindable(null), currency = 'EUR' }: Props = $props();
  const pricing = $derived.by((): FreightPricing | null => {
    try { return calculateFreightPricing(items, airRate, cargoRate); }
    catch { return null; }
  });
  const number = (n: number, digits = 2) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
  const money = (n: number | null) => n === null ? '—' : `${number(n)} ${currency}`;
  function readRate(event: Event): number | null {
    const input = event.currentTarget as HTMLInputElement;
    const value = input.valueAsNumber;
    return input.value === '' || !Number.isFinite(value) || value < 0 ? null : value;
  }
</script>

<section class="pricing space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-[var(--color-text)]">
  <div>
    <h3 class="text-base font-semibold">Estimation du fret</h3>
    <p class="text-xs text-[var(--color-muted)]">Calcul sur l’ensemble de l’expédition, frais annexes exclus.</p>
  </div>
  {#if pricing}
    <div class="grid grid-cols-2 gap-2 text-sm">
      <div class="rounded-lg bg-[var(--color-card)] p-3">
        <div class="text-xs text-[var(--color-muted)]">Volume total</div>
        <strong>{number(pricing.volumeM3, 3)} m³</strong>
      </div>
      <div class="rounded-lg bg-[var(--color-card)] p-3">
        <div class="text-xs text-[var(--color-muted)]">Poids brut réel</div>
        <strong>{number(pricing.actualKg)} kg</strong>
      </div>
    </div>
    <div class="grid gap-3 lg:grid-cols-2">
      {#each [true, false] as air}
        {@const quote = air ? pricing.air : pricing.cargo}
        <div class="space-y-2 rounded-lg border border-[var(--color-border)] p-3">
          <h4 class="text-sm font-semibold">{air ? 'Fret aérien' : 'Cargo au volume · convention 1 m³ = 1 000 kg'}</h4>
          <p class="text-xs text-[var(--color-muted)]">
            {air ? 'Poids volumétrique = volume en cm³ / 6 000' : 'Poids volumétrique = volume en m³ × 1 000'}
          </p>
          <dl class="space-y-1 text-xs">
            <div class="flex justify-between gap-2"><dt>Volumétrique</dt><dd>{number(quote.volumetricKg)} kg</dd></div>
            <div class="flex justify-between gap-2"><dt>Taxable · max réel / volumétrique</dt><dd>{number(quote.taxableKg)} kg</dd></div>
            <div class="flex justify-between gap-2"><dt>Facturé · arrondi supérieur {air ? '0,5 kg' : '1 kg'}</dt><dd>{number(quote.billedKg)} kg</dd></div>
          </dl>
          <label class="block text-xs">
            Tarif ({currency}/kg)
            {#if air}
              <input type="number" min="0" step="any" placeholder="Saisir un tarif" value={airRate ?? ''}
                oninput={(e) => airRate = readRate(e)}
                class="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1.5" />
            {:else}
              <input type="number" min="0" step="any" placeholder="Saisir un tarif" value={cargoRate ?? ''}
                oninput={(e) => cargoRate = readRate(e)}
                class="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1.5" />
            {/if}
          </label>
          <div class="border-t border-[var(--color-border)] pt-2">
            <div class="text-xs text-[var(--color-muted)]">Coût estimé · kg facturés × tarif</div>
            <strong class="text-lg text-[var(--color-primary)]">{money(quote.cost)}</strong>
            {#if quote.effectiveRate !== null}
              <p class="text-xs text-[var(--color-muted)]">{money(quote.effectiveRate)} / kg réel</p>
            {/if}
          </div>
        </div>
      {/each}
    </div>
    <p class="text-xs text-[var(--color-muted)]">Le maritime FCL se chiffre au conteneur dans son module dédié. Confirmez les conventions et arrondis avec le transporteur.</p>
    {#if pricing.products.length}
      <details class="text-xs">
        <summary class="cursor-pointer">Détail par produit</summary>
        <div class="mt-2 overflow-auto">
          <table class="w-full text-left">
            <thead><tr class="text-[var(--color-muted)]"><th>Produit</th><th>m³</th><th>Réel kg</th><th>Air kg</th><th>Cargo kg</th></tr></thead>
            <tbody>
              {#each pricing.products as p}
                <tr class="border-t border-[var(--color-border)]">
                  <td class="py-1">{p.label}</td><td>{number(p.volumeM3, 3)}</td><td>{number(p.actualKg)}</td>
                  <td>{number(p.airVolumetricKg)}</td><td>{number(p.cargoVolumetricKg)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </details>
    {/if}
  {:else}
    <p class="text-sm text-[var(--color-warning)]">Vérifiez les dimensions, quantités, masses et tarifs saisis.</p>
  {/if}
</section>
