<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { Plus, Trash2, Eye, Pencil, Printer, Save, Plane, Container, Package } from 'lucide-svelte';
  import TopBar from './TopBar.svelte';
  import AirCargoScene from './AirCargoScene.svelte';
  import CargoContainerScene from './CargoContainerScene.svelte';
  import type { ListePrix } from '../stores/produits.store';
  import { type MultiCargoPlan } from '../services/multi-cargo';
  import { AIRCRAFT_PRESETS, planAirCargo } from '../services/air-transport';
  import { CONTAINER_MODELS, planSeaCargo, type SeaContainerCode } from '../services/sea-transport';
  import { calculateFreightPricing } from '../services/freight-pricing';
  import { estimateTransportCapacity } from '../services/transport-capacity';
  import FreightPricingPanel from './FreightPricingPanel.svelte';
  import { newStudioDraft, loadStudioDraft, keepStudioDraft, saveStudioDraft, listStudioDrafts, STUDIO_COLORS,
    type StudioDraft, type StudioItem, type SavedStudioDraft } from '../stores/cargo-studio.store';

  interface Props {
    listes: ListePrix[];
    selectedListeId: string | null;
    onAdvanced: () => void;
    onClose: () => void;
    onCatalog: () => void;
  }
  let { listes, selectedListeId = $bindable(null), onAdvanced, onClose, onCatalog }: Props = $props();
  let draft = $state<StudioDraft>(newStudioDraft());
  let savedDrafts = $state<SavedStudioDraft[]>([]);
  let clientView = $state(false);
  let sourceProductId = $state('');
  let expandedId = $state<string | null>(null);
  let airPlan = $state<MultiCargoPlan | null>(null);
  let seaPlan = $state<MultiCargoPlan | null>(null);
  let planning = $state(false);
  let planError = $state('');
  let saveMessage = $state('');
  let airScene = $state<{ exportPng: () => string | null } | null>(null);
  let seaScene = $state<{ exportPng: () => string | null } | null>(null);
  let printImages = $state<{ air: string; sea: string } | null>(null);
  let resetSignal = $state(0);

  onMount(() => {
    draft = loadStudioDraft();
    savedDrafts = listStudioDrafts();
    return () => keepStudioDraft(draft);
  });

  const products = $derived(listes.find(l => l.id === selectedListeId)?.produits ?? []);
  function containerCode(code: string): SeaContainerCode {
    return code === '40DV' || code === '40HC' ? code : '20DV';
  }
  const container = $derived(CONTAINER_MODELS[containerCode(draft.containerCode)]);
  const aircraft = AIRCRAFT_PRESETS.b777f;
  const entries = $derived(draft.items.map(i => ({ id: i.id, label: i.label, lengthCm: i.lengthCm, widthCm: i.widthCm,
    heightCm: i.heightCm, grossKg: i.grossKg, quantity: i.quantity, color: i.color })));
  const hasExamples = $derived(draft.items.some(i => i.example));
  const valid = $derived(draft.items.length > 0 && draft.items.every(i => i.label.trim().length > 0
    && [i.lengthCm, i.widthCm, i.heightCm].every(n => Number.isFinite(n) && n > 0)
    && Number.isFinite(i.grossKg) && i.grossKg >= 0 && Number.isSafeInteger(i.quantity) && i.quantity > 0));
  const freight = $derived.by(() => {
    if (!valid) return null;
    try { return calculateFreightPricing(entries, draft.airRate, draft.cargoRate); }
    catch { return null; }
  });
  const envelopeM3 = (model: { lengthMm: number; widthMm: number; heightMm: number }) =>
    model.lengthMm * model.widthMm * model.heightMm / 1e9;
  const capacities = $derived.by(() => {
    if (!valid) return [];
    return entries.map(item => ({ id: item.id, label: item.label,
      air: estimateTransportCapacity(item, aircraft), sea: estimateTransportCapacity(item, container) }));
  });
  const limitLabels = { space: 'dimensions', weight: 'charge utile', door: 'porte', floor: 'charge au sol' };
  const totals = $derived.by(() => {
    const result = { quantity: 0, volume: 0, weight: 0, price: 0, completePrices: true };
    if (!valid) return result;
    for (const i of draft.items) {
      const cm3 = i.lengthCm * i.widthCm * i.heightCm;
      result.quantity += i.quantity;
      result.volume += cm3 / 1e6 * i.quantity;
      result.weight += i.grossKg * i.quantity;
      if (i.salePrice === null || !Number.isFinite(i.salePrice) || i.salePrice < 0) result.completePrices = false;
      else result.price += i.salePrice * i.quantity;
    }
    return result;
  });

  $effect(() => {
    const cargo = entries;
    const code = containerCode(draft.containerCode);
    if (!valid) { airPlan = null; seaPlan = null; planning = false; planError = ''; return; }
    planning = true;
    const timer = setTimeout(() => {
      try {
        airPlan = planAirCargo(cargo);
        seaPlan = planSeaCargo(cargo, code);
        planError = '';
      } catch (error) {
        airPlan = null; seaPlan = null;
        planError = error instanceof Error ? error.message : 'Calcul indisponible.';
      } finally { planning = false; }
    }, 180);
    return () => clearTimeout(timer);
  });

  const fmt = (n: number, digits = 2) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
  const euros = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  const field = 'rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)]';
  const primary = 'rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-40';
  const secondary = 'rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-text)] disabled:opacity-40';

  function removeExamples() { draft.items = draft.items.filter(i => !i.example); }
  function colorFor(index: number) { return STUDIO_COLORS[index % STUDIO_COLORS.length]; }
  function addManual() {
    removeExamples();
    const id = crypto.randomUUID();
    draft.items.push({ id, label: 'Nouveau produit', lengthCm: 60, widthCm: 35, heightCm: 50,
      grossKg: 0, quantity: 1, color: colorFor(draft.items.length), salePrice: null });
    expandedId = id;
  }
  function addSource(all = false) {
    const selected = all ? products : products.filter(p => p.id === sourceProductId);
    if (!selected.length || !selectedListeId) return;
    removeExamples();
    for (const p of selected) {
      const sourceKey = `${selectedListeId}:${p.id}`;
      if (draft.items.some(i => i.sourceKey === sourceKey)) continue;
      const item: StudioItem = { id: crypto.randomUUID(), sourceKey, label: p.description || p.ref || 'Produit',
        lengthCm: p.dim_l_cm ?? 0, widthCm: p.dim_l2_cm ?? 0, heightCm: p.dim_h_cm ?? 0,
        grossKg: p.poids_brut_kg ?? 0, quantity: Math.max(1, Math.round(p.qte_carton ?? 1)),
        color: colorFor(draft.items.length), salePrice: null };
      draft.items.push(item);
      if (!item.lengthCm || !item.widthCm || !item.heightCm) expandedId = item.id;
    }
    sourceProductId = '';
  }
  function save() {
    saveMessage = saveStudioDraft(draft) ? 'Brouillon enregistré sur cet appareil.' : 'Enregistrement local indisponible.';
    savedDrafts = listStudioDrafts();
  }
  function canReplaceDraft() {
    const saved = savedDrafts.some(entry => JSON.stringify(entry.draft) === JSON.stringify(draft));
    return saved || (draft.items.every(i => i.example) && !draft.client && !draft.note)
      || confirm('Remplacer le brouillon actuel ? Les modifications non enregistrées seront perdues.');
  }
  function newProposal() {
    if (!canReplaceDraft()) return;
    draft = newStudioDraft(false);
    expandedId = null;
    saveMessage = '';
  }
  function openProposal(id: string) {
    const entry = savedDrafts.find(e => e.draft.id === id);
    if (!entry || id === draft.id || !canReplaceDraft()) return;
    draft = JSON.parse(JSON.stringify(entry.draft)) as StudioDraft;
    expandedId = null;
    saveMessage = 'Proposition chargée.';
  }
  function printPortal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }
  async function printPresentation() {
    if (!valid || planning || !airPlan || !seaPlan) return;
    clientView = true;
    await tick();
    const air = airScene?.exportPng();
    const sea = seaScene?.exportPng();
    if (!air || !sea) { saveMessage = 'Les vues 3D doivent être disponibles pour imprimer.'; return; }
    printImages = { air, sea };
    await tick();
    window.print();
    printImages = null;
  }
</script>

<div class="flex h-full flex-col overflow-hidden studio-ui">
  <TopBar title={clientView ? 'Présentation client' : 'Studio client'} subtitle={clientView ? draft.title : 'Préparez une proposition avec plusieurs produits'}>
    {#snippet actions()}
      {#if clientView}
        <button class={secondary} onclick={() => { clientView = false; saveMessage = ''; }}><Pencil size={14} /> Modifier</button>
        <button class={primary} onclick={printPresentation} disabled={planning || !airPlan || !seaPlan}><Printer size={14} /> Imprimer / PDF</button>
      {:else}
        <button class={secondary} onclick={save}><Save size={14} /> Enregistrer</button>
        <button class={primary} onclick={() => { clientView = true; saveMessage = ''; }} disabled={!valid || planning || !airPlan || !seaPlan}>
          <Eye size={14} /> Aperçu client
        </button>
      {/if}
    {/snippet}
  </TopBar>

  <div class="flex-1 overflow-y-auto p-4 lg:p-6">
    <div class="mx-auto max-w-[1500px] space-y-5">
      {#if saveMessage}<p role="status" class="text-sm text-[var(--color-muted)]">{saveMessage}</p>{/if}

      {#if !clientView}
        <div class="flex flex-wrap items-center gap-2">
          {#if savedDrafts.length > 0}
            <select class={field} aria-label="Propositions enregistrées" value={savedDrafts.some(e => e.draft.id === draft.id) ? draft.id : ''}
              onchange={(e) => { openProposal(e.currentTarget.value); e.currentTarget.value = savedDrafts.some(entry => entry.draft.id === draft.id) ? draft.id : ''; }}>
              <option value="" disabled>Propositions enregistrées</option>
              {#each savedDrafts as entry (entry.draft.id)}<option value={entry.draft.id}>{entry.draft.client || 'Sans client'} · {entry.draft.title}</option>{/each}
            </select>
          {/if}
          <button class={secondary} onclick={newProposal}><Plus size={14} /> Nouvelle proposition</button>
        </div>
        <section class="panel space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="section-title">1. Produits à présenter</h2>
            <div class="flex flex-wrap gap-2">
              <button class={secondary} onclick={addManual}><Plus size={14} /> Produit libre</button>
              <button class={secondary} onclick={onCatalog}>Catalogue</button>
              <button class="text-xs text-[var(--color-muted)] hover:underline" onclick={onAdvanced}>Réglages avancés</button>
            </div>
          </div>
          {#if listes.length > 0}
            <div class="flex flex-wrap items-center gap-2">
              <select aria-label="Liste source" class={field} value={selectedListeId ?? ''} onchange={(e) => { selectedListeId = e.currentTarget.value || null; sourceProductId = ''; }}>
                <option value="" disabled>Choisir une liste</option>
                {#each listes as liste (liste.id)}<option value={liste.id}>{liste.titre}</option>{/each}
              </select>
              {#if products.length > 0}
                <select aria-label="Produit source" class={field} bind:value={sourceProductId}>
                  <option value="">Choisir un produit</option>
                  {#each products as p (p.id)}<option value={p.id}>{p.ref} · {p.description}</option>{/each}
                </select>
                <button class={secondary} disabled={!sourceProductId} onclick={() => addSource()}>Ajouter</button>
                <button class={secondary} onclick={() => addSource(true)}>Toute la liste</button>
              {/if}
            </div>
          {/if}
          {#if hasExamples}
            <div class="flex flex-wrap items-center gap-3 text-xs text-[var(--color-muted)]">
              <span>Deux produits d’exemple sont affichés pour essayer le studio.</span>
              <button class="text-[var(--color-primary)] hover:underline" onclick={removeExamples}>Retirer les exemples</button>
            </div>
          {/if}
          {#each draft.items as item (item.id)}
            <div class="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-3">
              <div class="flex flex-wrap items-center gap-3">
                <span class="h-3 w-3 shrink-0 rounded-sm" style:background={item.color}></span>
                <button class="min-w-0 flex-1 text-left" onclick={() => (expandedId = expandedId === item.id ? null : item.id)} aria-expanded={expandedId === item.id}>
                  <span class="block font-semibold text-[var(--color-text)]">{item.label || 'Produit sans nom'}</span>
                  <span class="text-xs text-[var(--color-muted)]">{item.lengthCm} × {item.widthCm} × {item.heightCm} cm · {item.grossKg} kg / carton</span>
                </button>
                <label class="text-xs text-[var(--color-muted)]">Cartons <input class="{field} ml-1 w-20" type="number" min="1" step="1" bind:value={item.quantity} /></label>
                <button class="text-xs text-[var(--color-primary)]" onclick={() => (expandedId = expandedId === item.id ? null : item.id)}>Modifier</button>
                <button aria-label="Retirer {item.label}" class="text-[var(--color-muted)] hover:text-[var(--color-danger)]" onclick={() => (draft.items = draft.items.filter(i => i.id !== item.id))}><Trash2 size={16} /></button>
              </div>
              {#if expandedId === item.id}
                <div class="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                  <label class="text-xs text-[var(--color-muted)]">Nom du produit<input class="{field} mt-1 w-full" bind:value={item.label} /></label>
                  <label class="text-xs text-[var(--color-muted)]">Longueur (cm)<input class="{field} mt-1 w-full" type="number" min="0.01" step="any" bind:value={item.lengthCm} /></label>
                  <label class="text-xs text-[var(--color-muted)]">Largeur (cm)<input class="{field} mt-1 w-full" type="number" min="0.01" step="any" bind:value={item.widthCm} /></label>
                  <label class="text-xs text-[var(--color-muted)]">Hauteur (cm)<input class="{field} mt-1 w-full" type="number" min="0.01" step="any" bind:value={item.heightCm} /></label>
                  <label class="text-xs text-[var(--color-muted)]">Poids brut / carton (kg)<input class="{field} mt-1 w-full" type="number" min="0" step="any" bind:value={item.grossKg} /></label>
                  <label class="text-xs text-[var(--color-muted)]">Prix de vente / carton (€)<input class="{field} mt-1 w-full" type="number" min="0" step="0.01" placeholder="Facultatif" bind:value={item.salePrice} /></label>
                </div>
              {/if}
            </div>
          {:else}
            <p class="text-sm text-[var(--color-muted)]">Ajoutez des produits depuis une liste ou créez un produit libre.</p>
          {/each}
          {#if draft.items.length > 0 && !valid}<p class="text-xs text-[var(--color-warning)]">Chaque produit doit avoir un nom, des dimensions positives et une quantité entière.</p>{/if}
        </section>

        <section class="panel space-y-3">
          <h2 class="section-title">2. Proposition commerciale</h2>
          <div class="grid gap-3 md:grid-cols-3">
            <label class="text-xs text-[var(--color-muted)]">Client<input class="{field} mt-1 w-full" placeholder="Nom du client" bind:value={draft.client} /></label>
            <label class="text-xs text-[var(--color-muted)]">Titre<input class="{field} mt-1 w-full" bind:value={draft.title} /></label>
            <label class="text-xs text-[var(--color-muted)]">Conteneur<select class="{field} mt-1 w-full" bind:value={draft.containerCode}>
              {#each Object.entries(CONTAINER_MODELS) as [code, preset]}<option value={code}>{preset.label}</option>{/each}
            </select></label>
          </div>
          <label class="text-xs text-[var(--color-muted)]">Commentaire destiné au client<input class="{field} mt-1 w-full" placeholder="Facultatif" bind:value={draft.note} /></label>
          <label class="flex items-center gap-2 text-sm text-[var(--color-text)]"><input type="checkbox" bind:checked={draft.showPrices} /> Afficher les prix de vente saisis</label>
        </section>
        {#if valid}
          <FreightPricingPanel items={entries} bind:airRate={draft.airRate} bind:cargoRate={draft.cargoRate} />
          <label class="flex items-center gap-2 text-sm text-[var(--color-text)]"><input type="checkbox" bind:checked={draft.showFreight} /> Afficher les estimations de fret au client</label>
        {/if}
      {:else}
        <section class="rounded-xl bg-[var(--color-surface)] p-5 text-[var(--color-text)]">
          <p class="text-xs uppercase tracking-widest text-[var(--color-primary)]">PCLI · Proposition de transport</p>
          <h2 class="mt-1 text-2xl font-bold">{draft.title || 'Proposition de transport'}</h2>
          {#if draft.client}<p class="text-sm text-[var(--color-muted)]">Préparé pour {draft.client}</p>{/if}
          {#if draft.note}<p class="mt-3 text-sm">{draft.note}</p>{/if}
        </section>
      {/if}

      {#if valid && airPlan && seaPlan}
        <section class="panel">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 class="section-title">{clientView ? 'Comparaison des solutions' : '3. Prévisualisation 3D'}</h2>
            <button class="text-xs text-[var(--color-primary)]" onclick={() => resetSignal++}>Recentrer les vues</button>
          </div>
          <div class="mb-3 grid grid-cols-3 gap-2 text-sm">
            <div class="metric"><span>Cartons</span><strong>{fmt(totals.quantity, 0)}</strong></div>
            <div class="metric"><span>Volume total</span><strong>{fmt(totals.volume, 4)} m³</strong></div>
            <div class="metric"><span>Poids brut</span><strong>{fmt(totals.weight)} kg</strong></div>
          </div>
          <div class="grid gap-3 lg:grid-cols-2">
            <article class="min-w-0 space-y-2">
              <h3 class="flex items-center gap-2 font-semibold text-[var(--color-text)]"><Plane size={18} /> Transport aérien · {aircraft.label}</h3>
              <AirCargoScene bind:this={airScene} longueurCm={1} largeurCm={1} hauteurCm={1} poidsKg={totals.weight / Math.max(1, totals.quantity)}
                quantite={totals.quantity} placements={airPlan.placements} {resetSignal} presentation />
              <p class="text-xs text-[var(--color-muted)]">{airPlan.placedCount}/{totals.quantity} cartons placés · {fmt(airPlan.volumeM3, 3)} m³ chargés</p>
              <p class="text-xs text-[var(--color-muted)]">Enveloppe indicative {fmt(aircraft.lengthMm / 10, 0)} × {fmt(aircraft.widthMm / 10, 0)} × {fmt(aircraft.heightMm / 10, 0)} cm · {fmt(envelopeM3(aircraft), 1)} m³ · porte {aircraft.doorWidthMm / 10} × {aircraft.doorHeightMm / 10} cm</p>
              {#if freight}<p class="text-xs text-[var(--color-muted)]">Taxable estimé · <strong>{fmt(freight.air.taxableKg)} kg</strong> · volume / 6 000</p>{/if}
            </article>
            <article class="min-w-0 space-y-2">
              <h3 class="flex items-center gap-2 font-semibold text-[var(--color-text)]"><Container size={18} /> Transport maritime · {container.label}</h3>
              <div class="sea-scene"><CargoContainerScene bind:this={seaScene} dimensions={container} positions={[]} cargoHeightMm={1}
                palletHeightMm={0} palletLengthMm={1} palletWidthMm={1} cargoPlacements={seaPlan.placements} {resetSignal} /></div>
              <p class="text-xs text-[var(--color-muted)]">{seaPlan.placedCount}/{totals.quantity} cartons placés · {fmt(seaPlan.volumeM3, 4)} m³ chargés</p>
              <p class="text-xs text-[var(--color-muted)]">Intérieur {fmt(container.lengthMm / 10, 1)} × {fmt(container.widthMm / 10, 1)} × {fmt(container.heightMm / 10, 1)} cm · {fmt(envelopeM3(container), 1)} m³ · porte {container.doorWidthMm / 10} × {container.doorHeightMm / 10} cm</p>
              {#if freight}<p class="text-xs text-[var(--color-muted)]">Cargo au volume · <strong>{fmt(freight.cargo.taxableKg)} kg</strong> · volume / 1 000</p>{/if}
            </article>
          </div>
          <div class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-muted)]">
            {#each draft.items as item (item.id)}<span class="flex items-center gap-1.5"><i class="h-2.5 w-2.5 rounded-sm" style:background={item.color}></i>{item.label}</span>{/each}
          </div>
          <p class="mt-2 text-xs text-[var(--color-muted)]">Placement indicatif, limité à 500 cartons par vue. L’enveloppe avion exclut les contours, les palettes et le centrage. Les capacités et le chargement doivent être confirmés par le transporteur. Glissez pour tourner et utilisez la molette pour zoomer.</p>
          {#if airPlan.unplacedCount > 0 || seaPlan.unplacedCount > 0}
            <p class="mt-1 text-xs text-[var(--color-warning)]">Certains cartons restent hors du plan affiché. Vérifiez la capacité et la limite de simulation.</p>
          {/if}
          {#if !clientView}
            <details class="mt-3 text-sm text-[var(--color-text)]">
              <summary class="cursor-pointer">Capacité estimée par produit</summary>
              <p class="my-2 text-xs text-[var(--color-muted)]">Grille homogène avec un seul type de carton, orientations horizontales. Le chargement mixte peut différer.</p>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs">
                  <thead><tr class="text-[var(--color-muted)]"><th>Produit</th><th>Avion</th><th>Conteneur</th></tr></thead>
                  <tbody>
                    {#each capacities as capacity (capacity.id)}
                      <tr class="border-t border-[var(--color-border)]">
                        <td class="py-2">{capacity.label}</td>
                        <td>{fmt(capacity.air.count, 0)} cartons · {fmt(capacity.air.volumeM3, 3)} m³ · {limitLabels[capacity.air.limit]}</td>
                        <td>{fmt(capacity.sea.count, 0)} cartons · {fmt(capacity.sea.volumeM3, 3)} m³ · {limitLabels[capacity.sea.limit]}</td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            </details>
          {/if}
        </section>
        {#if clientView}
          {#if draft.showFreight && freight}
            <section class="panel space-y-2">
              <h2 class="section-title">Estimations de fret</h2>
              <p class="text-sm text-[var(--color-text)]">Aérien · {freight.air.cost === null ? 'Sur demande' : euros(freight.air.cost)} · {fmt(freight.air.billedKg)} kg facturés</p>
              <p class="text-sm text-[var(--color-text)]">Cargo au volume · {freight.cargo.cost === null ? 'Sur demande' : euros(freight.cargo.cost)} · {fmt(freight.cargo.billedKg)} kg facturés</p>
              <p class="text-xs text-[var(--color-muted)]">Estimations hors frais annexes, sous réserve de confirmation du transporteur.</p>
            </section>
          {/if}
          <section class="panel space-y-3">
            <h2 class="section-title">Détail des produits</h2>
            {#each draft.items as item (item.id)}
              <div class="flex flex-wrap items-center gap-3 border-b border-[var(--color-border)] pb-2 text-sm text-[var(--color-text)]">
                <i class="h-3 w-3 rounded-sm" style:background={item.color}></i>
                <strong class="flex-1">{item.label}</strong>
                <span>{item.quantity} cartons</span><span class="text-[var(--color-muted)]">{item.lengthCm} × {item.widthCm} × {item.heightCm} cm</span>
                {#if draft.showPrices}<span>{item.salePrice == null ? 'Prix sur demande' : euros(item.salePrice) + ' / carton'}</span>{/if}
              </div>
            {/each}
            {#if draft.showPrices && totals.completePrices}<p class="text-right font-semibold text-[var(--color-text)]">Total vente · {euros(totals.price)}</p>{/if}
            {#if hasExamples}<p class="text-xs text-[var(--color-warning)]">Présentation de démonstration · contient des produits d’exemple.</p>{/if}
          </section>
        {/if}
      {:else if planning}
        <p class="text-sm text-[var(--color-muted)]">Calcul du placement…</p>
      {:else if planError}
        <p class="text-sm text-[var(--color-warning)]">{planError}</p>
      {:else if !draft.items.length}
        <div class="panel flex items-center gap-2 text-sm text-[var(--color-muted)]"><Package size={18} /> Ajoutez un produit pour afficher les vues 3D.</div>
      {/if}
      {#if !clientView}<button class="text-xs text-[var(--color-muted)] hover:underline" onclick={onClose}>Ouvrir le chargement conteneur détaillé</button>{/if}
    </div>
  </div>
</div>

{#if printImages}
  <div class="client-print" use:printPortal>
    <p>PCLI · Proposition de transport</p>
    <h1>{draft.title || 'Proposition de transport'}</h1>
    {#if draft.client}<p>Préparé pour {draft.client}</p>{/if}
    {#if draft.note}<p>{draft.note}</p>{/if}
    <p>{totals.quantity} cartons · {fmt(totals.volume, 4)} m³ · {fmt(totals.weight)} kg</p>
    <div class="print-views"><div><h2>Transport aérien · {aircraft.label}</h2><img src={printImages.air} alt="Vue avion" /><p>Taxable estimé {fmt(freight?.air.taxableKg ?? 0)} kg</p></div>
      <div><h2>Transport maritime · {container.label}</h2><img src={printImages.sea} alt="Vue conteneur" /></div></div>
    {#each draft.items as item (item.id)}
      <p>{item.label} · {item.quantity} cartons · {item.lengthCm} × {item.widthCm} × {item.heightCm} cm
        {#if draft.showPrices} · {item.salePrice == null ? 'Prix sur demande' : euros(item.salePrice) + ' / carton'}{/if}</p>
    {/each}
    {#if draft.showPrices && totals.completePrices}<p>Total vente · {euros(totals.price)}</p>{/if}
    {#if draft.showFreight && freight}
      <p>Fret aérien · {freight.air.cost === null ? 'Sur demande' : euros(freight.air.cost)}</p>
      <p>Cargo au volume · {freight.cargo.cost === null ? 'Sur demande' : euros(freight.cargo.cost)}</p>
    {/if}
    <p>Placement indicatif. {hasExamples ? 'Présentation de démonstration.' : ''}</p>
  </div>
{/if}

<style>
  .panel { border: 1px solid var(--color-border); background: var(--color-surface); border-radius: 0.9rem; padding: 1rem; }
  .section-title { font-weight: 650; color: var(--color-text); }
  .metric { display: flex; flex-direction: column; gap: .15rem; background: var(--color-card); border-radius: .6rem; padding: .65rem .8rem; color: var(--color-text); }
  .metric span { font-size: .72rem; color: var(--color-muted); }
  .sea-scene { height: clamp(280px, 48vh, 620px); }
  .client-print { display: none; }
  button :global(svg) { display: inline-block; vertical-align: middle; margin-right: .25rem; }
  @media print {
    :global(html), :global(body) { height: auto !important; overflow: visible !important; }
    :global(#app) { display: none !important; }
    :global(body *) { visibility: hidden; }
    .client-print, .client-print * { visibility: visible; }
    .client-print { display: block; position: absolute; top: 0; left: 0; width: 100%; color: #172033; background: white; font: 12pt Arial, sans-serif; }
    .client-print h1 { font-size: 24pt; font-weight: bold; margin: 8pt 0; }
    .client-print h2 { font-size: 14pt; font-weight: bold; margin: 8pt 0; }
    .client-print p { margin: 5pt 0; }
    .print-views { display: grid; grid-template-columns: 1fr 1fr; gap: 12pt; }
    .print-views img { width: 100%; }
  }
</style>
