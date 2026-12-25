<script lang="ts">
  import { Box, Container, Plane, Layers } from 'lucide-svelte';
  import TopBar from './TopBar.svelte';
  import AirCargoScene from './AirCargoScene.svelte';
  import CargoContainerScene from './CargoContainerScene.svelte';
  import type { ListePrix } from '../stores/produits.store';
  import { calculateCargoPreview, cartonsPerLayer, looseCargoLayout, volumeScale } from '../services/cargo-preview';
  import { calculatePalletPreview, CONTAINER_PRESETS, PALLET_PRESETS, type PalletPosition } from '../services/pallet-preview';

  interface Props {
    listes: ListePrix[];
    selectedListeId: string | null;
    onClose: () => void;
  }
  let { listes, selectedListeId = $bindable(null), onClose }: Props = $props();
  let productId = $state('');
  let length = $state<number | undefined>(60);
  let width = $state<number | undefined>(35);
  let height = $state<number | undefined>(50);
  let gross = $state<number | undefined>(44);
  let quantity = $state<number | undefined>(24);
  let increase = $state<number | undefined>(0);
  let containerCode = $state('20DV');
  let palletCode = $state('EUR1');
  let palletized = $state(true);
  let layers = $state<number | undefined>(2);
  let tare = $state<number | undefined>(25);
  let palletLength = $state<number | undefined>(1200);
  let palletWidth = $state<number | undefined>(800);
  let woodHeight = $state<number | undefined>(144);
  let palletCapacity = $state<number | undefined>(1500);
  let gap = $state<number | undefined>(0);
  let overhang = $state<number | undefined>(0);
  let resetSignal = $state(0);

  const products = $derived(listes.find(l => l.id === selectedListeId)?.produits ?? []);
  const container = $derived(CONTAINER_PRESETS[containerCode] ?? CONTAINER_PRESETS['20DV']);
  const pallet = $derived({ lengthMm: palletLength ?? 0, widthMm: palletWidth ?? 0,
    woodHeightMm: woodHeight ?? 0, capacityKg: palletCapacity ?? null });
  const input = $derived.by(() => {
    if (length === undefined || width === undefined || height === undefined || gross === undefined || quantity === undefined || increase === undefined
      || quantity > 10000 || increase > 500) return null;
    const result = calculateCargoPreview({ lengthCm: length, widthCm: width, heightCm: height }, gross, quantity, increase);
    if (!result) return null;
    return { length, width, height, gross, quantity, increase, result, scale: volumeScale(increase) };
  });

  const simulation = $derived.by(() => {
    if (!input) return null;
    const cartonL = input.length * 10 * input.scale;
    const cartonW = input.width * 10 * input.scale;
    const cartonH = input.height * 10 * input.scale;
    if (!palletized) {
      const loose = looseCargoLayout(container, { lengthMm: cartonL, widthMm: cartonW, heightMm: cartonH, grossKg: input.gross }, input.quantity);
      const loaded = Math.min(input.quantity, loose.capacity);
      return { positions: loose.positions as PalletPosition[], capacity: loose.capacity, loaded,
        volume: loaded * input.result.adjustedVolumeM3, weight: loaded * input.gross,
        cargoHeight: cartonH, palletHeight: 0, palletLength: cartonL, palletWidth: cartonW, perPallet: 1, units: loaded, error: '' };
    }
    if (layers === undefined || !Number.isInteger(layers) || layers < 1 || layers > 20 || (tare !== undefined && tare < 0)
      || pallet.lengthMm <= 0 || pallet.widthMm <= 0 || pallet.woodHeightMm <= 0 || (pallet.capacityKg !== null && pallet.capacityKg <= 0)
      || gap === undefined || gap < 0 || overhang === undefined || overhang < 0) return null;
    const perLayer = cartonsPerLayer(pallet.lengthMm, pallet.widthMm, cartonL, cartonW, overhang);
    if (perLayer === 0) return { positions: [] as PalletPosition[], capacity: 0, loaded: 0, volume: 0, weight: 0,
      cargoHeight: cartonH, palletHeight: pallet.woodHeightMm, palletLength: pallet.lengthMm, palletWidth: pallet.widthMm,
      perPallet: 0, units: 0, error: 'Le carton dépasse l’empreinte de la palette.' };
    const usedLayers = Math.min(layers, Math.ceil(input.quantity / perLayer));
    const perPallet = perLayer * usedLayers;
    const cargoHeight = cartonH * usedLayers;
    const effectiveTare = tare ?? 0;
    try {
      const plan = calculatePalletPreview({ container,
        pallet: { lengthMm: pallet.lengthMm, widthMm: pallet.widthMm, woodHeightMm: pallet.woodHeightMm, tareKg: effectiveTare, capacityKg: pallet.capacityKg },
        cargoHeightMm: cargoHeight, cargoKg: Math.min(input.quantity, perPallet) * input.gross,
        gapMm: gap, overhangMm: overhang, stackable: false, clearanceMm: 50 });
      const units = Math.min(Math.ceil(input.quantity / perPallet), plan.maxCount);
      const loaded = Math.min(input.quantity, units * perPallet);
      return { positions: plan.positions.slice(0, units), capacity: plan.maxCount * perPallet, loaded,
        volume: units * plan.volumePerPalletM3, weight: loaded * input.gross + units * effectiveTare,
        cargoHeight, palletHeight: pallet.woodHeightMm, palletLength: pallet.lengthMm, palletWidth: pallet.widthMm,
        perPallet, units, error: '' };
    } catch (error) {
      return { positions: [] as PalletPosition[], capacity: 0, loaded: 0, volume: 0, weight: 0,
        cargoHeight, palletHeight: pallet.woodHeightMm, palletLength: pallet.lengthMm, palletWidth: pallet.widthMm,
        perPallet, units: 0, error: error instanceof Error ? error.message : 'Plan indisponible.' };
    }
  });

  function chooseProduct(id: string) {
    productId = id;
    const p = products.find(item => item.id === id);
    if (!p) return;
    length = p.dim_l_cm ?? undefined;
    width = p.dim_l2_cm ?? undefined;
    height = p.dim_h_cm ?? undefined;
    gross = p.poids_brut_kg ?? undefined;
    quantity = Math.max(1, Math.round(p.qte_carton ?? 1));
  }
  function choosePallet(code: string) {
    palletCode = code;
    const preset = PALLET_PRESETS[code];
    if (!preset) return;
    tare = preset.tareKg ?? undefined;
    palletLength = preset.lengthMm;
    palletWidth = preset.widthMm;
    woodHeight = preset.woodHeightMm;
    palletCapacity = preset.capacityKg ?? undefined;
  }
  const fmt = (n: number, digits = 2) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
  const field = 'w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-2 text-sm text-[var(--color-text)]';
</script>

<div class="flex h-full flex-col overflow-hidden">
  <TopBar title="Comparaison des transports" subtitle="Simulation 3D · aérien et maritime">
    {#snippet actions()}
      <button onclick={onClose} class="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-1.5 text-sm text-[var(--color-text)]">Chargement conteneur</button>
    {/snippet}
  </TopBar>
  <div class="flex-1 overflow-y-auto p-4 lg:p-6">
    <div class="mx-auto max-w-[1600px] space-y-5">
      <section class="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="font-semibold text-[var(--color-text)]">Dimensions du chargement</h2>
            <p class="text-xs text-[var(--color-muted)]">Modifiez les valeurs pour actualiser les deux scènes.</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <select aria-label="Liste de prix" class={field} value={selectedListeId ?? ''}
              onchange={(e) => { selectedListeId = e.currentTarget.value || null; productId = ''; }}>
              <option value="" disabled={listes.length > 0}>Liste de prix</option>
              {#each listes as liste (liste.id)}<option value={liste.id}>{liste.titre}</option>{/each}
            </select>
            {#if products.length > 0}
              <select aria-label="Produit de la liste" class={field} value={productId} onchange={(e) => chooseProduct(e.currentTarget.value)}>
                <option value="">Saisie libre</option>
                {#each products as p (p.id)}<option value={p.id}>{p.ref} · {p.description}</option>{/each}
              </select>
            {/if}
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3 md:grid-cols-6">
          <label class="text-xs text-[var(--color-muted)]">Longueur (cm)<input class="{field} mt-1" type="number" min="0.01" step="any" bind:value={length} /></label>
          <label class="text-xs text-[var(--color-muted)]">Largeur (cm)<input class="{field} mt-1" type="number" min="0.01" step="any" bind:value={width} /></label>
          <label class="text-xs text-[var(--color-muted)]">Hauteur (cm)<input class="{field} mt-1" type="number" min="0.01" step="any" bind:value={height} /></label>
          <label class="text-xs text-[var(--color-muted)]">Poids / carton (kg)<input class="{field} mt-1" type="number" min="0" step="any" bind:value={gross} /></label>
          <label class="text-xs text-[var(--color-muted)]">Cartons<input class="{field} mt-1" type="number" min="1" max="10000" step="1" bind:value={quantity} /></label>
          <label class="text-xs text-[var(--color-muted)]">Majoration volume (%)<input class="{field} mt-1" type="number" min="0" max="500" step="any" bind:value={increase} /></label>
        </div>
      </section>

      <section class="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 text-[var(--color-text)]"><Layers size={17} /><h2 class="font-semibold">Configuration maritime</h2></div>
          <div class="flex gap-2">
            <button onclick={() => (palletized = true)} aria-pressed={palletized} class="rounded-lg border px-3 py-1.5 text-xs {palletized ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-[var(--color-border)] text-[var(--color-muted)]'}">Palettes</button>
            <button onclick={() => (palletized = false)} aria-pressed={!palletized} class="rounded-lg border px-3 py-1.5 text-xs {!palletized ? 'border-[var(--color-primary)] text-[var(--color-primary)]' : 'border-[var(--color-border)] text-[var(--color-muted)]'}">Cartons libres</button>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <label class="text-xs text-[var(--color-muted)]">Conteneur<select class="{field} mt-1" bind:value={containerCode}>
            {#each Object.entries(CONTAINER_PRESETS) as [code, preset]}<option value={code}>{preset.label}</option>{/each}
          </select></label>
          {#if palletized}
            <label class="text-xs text-[var(--color-muted)]">Palette<select class="{field} mt-1" value={palletCode} onchange={(e) => choosePallet(e.currentTarget.value)}>
              {#each Object.entries(PALLET_PRESETS) as [code, preset]}<option value={code}>{preset.label}</option>{/each}
            </select></label>
          {/if}
        </div>
        {#if palletized}
          <details class="rounded-lg border border-[var(--color-border)] p-3">
            <summary class="cursor-pointer text-xs text-[var(--color-text)]">Réglages de la palette et du placement</summary>
            <div class="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              <label class="text-xs text-[var(--color-muted)]">Couches de cartons<input class="{field} mt-1" type="number" min="1" max="20" step="1" bind:value={layers} /></label>
              <label class="text-xs text-[var(--color-muted)]">Tare palette (kg)<input class="{field} mt-1" type="number" min="0" step="any" bind:value={tare} /></label>
              <label class="text-xs text-[var(--color-muted)]">Jeu au sol (mm)<input class="{field} mt-1" type="number" min="0" step="any" bind:value={gap} /></label>
              <label class="text-xs text-[var(--color-muted)]">Débord / côté (mm)<input class="{field} mt-1" type="number" min="0" step="any" bind:value={overhang} /></label>
              <label class="text-xs text-[var(--color-muted)]">Longueur (mm)<input class="{field} mt-1" type="number" min="1" bind:value={palletLength} /></label>
              <label class="text-xs text-[var(--color-muted)]">Largeur (mm)<input class="{field} mt-1" type="number" min="1" bind:value={palletWidth} /></label>
              <label class="text-xs text-[var(--color-muted)]">Hauteur bois (mm)<input class="{field} mt-1" type="number" min="1" bind:value={woodHeight} /></label>
              <label class="text-xs text-[var(--color-muted)]">Charge max. (kg, facultatif)<input class="{field} mt-1" type="number" min="1" placeholder="Non renseignée" bind:value={palletCapacity} /></label>
            </div>
          </details>
        {/if}
        <p class="text-xs text-[var(--color-muted)]">Intérieur {container.lengthMm} × {container.widthMm} × {container.heightMm} mm · charge utile indicative {fmt(container.payloadKg, 0)} kg.
          {#if palletized}Palette {pallet.lengthMm} × {pallet.widthMm} × {pallet.woodHeightMm} mm · jeu vertical 50 mm. Les palettes chargées ne sont pas empilées.{/if}
        </p>
      </section>

      {#if input && simulation}
        <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section class="min-w-0 space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
            <div class="flex items-center gap-2 px-1 text-[var(--color-text)]"><Plane size={19} class="text-[var(--color-primary)]" /><h2 class="font-semibold">Avion cargo</h2></div>
            <AirCargoScene longueurCm={input.length} largeurCm={input.width} hauteurCm={input.height} poidsKg={input.gross} quantite={input.quantity} majorationPct={input.increase} {resetSignal} />
            <div class="grid grid-cols-2 gap-2 text-sm">
              <div class="rounded-lg bg-[var(--color-card)] p-3"><p class="text-xs text-[var(--color-muted)]">Volume total majoré</p><strong class="text-[var(--color-text)]">{fmt(input.result.totalVolumeM3, 4)} m³</strong></div>
              <div class="rounded-lg bg-[var(--color-card)] p-3"><p class="text-xs text-[var(--color-muted)]">Taxable aérien total</p><strong class="text-[var(--color-primary)]">{fmt(input.result.totalAirChargeableKg)} kg</strong></div>
            </div>
            <p class="text-xs text-[var(--color-muted)]">Poids brut {fmt(input.result.totalGrossKg)} kg · volumétrique {fmt(input.result.adjustedAirKg)} kg / carton (÷ 6 000).</p>
          </section>
          <section class="min-w-0 space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
            <div class="flex items-center gap-2 px-1 text-[var(--color-text)]"><Container size={19} class="text-[var(--color-primary)]" /><h2 class="font-semibold">Conteneur maritime</h2></div>
            <div class="scene-height">
              <CargoContainerScene dimensions={container} positions={simulation.positions} cargoHeightMm={simulation.cargoHeight}
                palletHeightMm={simulation.palletHeight} palletLengthMm={simulation.palletLength} palletWidthMm={simulation.palletWidth} {resetSignal} />
            </div>
            <div class="grid grid-cols-2 gap-2 text-sm">
              <div class="rounded-lg bg-[var(--color-card)] p-3"><p class="text-xs text-[var(--color-muted)]">Volume chargé</p><strong class="text-[var(--color-text)]">{fmt(simulation.volume, 4)} m³</strong></div>
              <div class="rounded-lg bg-[var(--color-card)] p-3"><p class="text-xs text-[var(--color-muted)]">Poids chargé</p><strong class="text-[var(--color-text)]">{fmt(simulation.weight)} kg</strong></div>
            </div>
            <p class="text-xs text-[var(--color-muted)]">{simulation.loaded} / {input.quantity} cartons chargés · {simulation.units} {palletized ? 'palette(s)' : 'carton(s)'} · capacité estimée {simulation.capacity} cartons.</p>
            <p class="text-xs text-[var(--color-muted)]">Équivalent volumétrique {fmt(simulation.volume * 1000)} kg (1 000 kg/m³). En FCL, le tarif dépend du conteneur.</p>
            {#if palletized && tare === undefined}
              <p class="text-xs text-[var(--color-warning)]">Tare inconnue. Le poids et la capacité estimés excluent la masse des palettes.</p>
            {/if}
            {#if simulation.error || simulation.loaded < input.quantity}
              <p class="text-xs text-[var(--color-warning)]">{simulation.error || 'Une partie du chargement ne tient pas dans ce conteneur.'}</p>
            {/if}
            {#if palletized}<p class="text-xs text-[var(--color-muted)]">{simulation.perPallet} cartons / palette pleine. Les blocs de cartons affichés sont représentatifs.</p>{/if}
          </section>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
          <span>Glissez pour tourner · molette pour zoomer · placements indicatifs.</span>
          <button onclick={() => resetSignal++} class="rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-[var(--color-text)]">Recentrer les deux vues</button>
        </div>
      {:else}
        <p class="flex items-center gap-2 rounded-lg border border-[var(--color-border)] p-4 text-sm text-[var(--color-warning)]"><Box size={16} /> Vérifiez les dimensions, le poids, la quantité et les paramètres de palette.</p>
      {/if}
    </div>
  </div>
</div>

<style>
  .scene-height { height: clamp(280px, 48vh, 620px); }
</style>
