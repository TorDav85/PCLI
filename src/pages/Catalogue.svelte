<script lang="ts">
  import TopBar from '../lib/components/TopBar.svelte';
  import { onMount } from 'svelte';
  import catalogueUrl from '../lib/data/catalogue.json?url';
  import { cataloguePrice, catalogueToProduit, searchCatalogue, type CatalogueItem, type CatalogueCurrency } from '../lib/services/catalogue';
  import { produitsStore } from '../lib/stores/produits.store';

  interface Props { onNavigate: (route: string, opts?: { listeId?: string; clientId?: string }) => void; initialQuery?: string | null }
  let { onNavigate, initialQuery = null }: Props = $props();
  let items = $state<CatalogueItem[]>([]);
  let loading = $state(true);
  let loadError = $state(false);
  let query = $state('');
  let imagesOnly = $state(false);
  let currency = $state<CatalogueCurrency>('EUR');
  let pricedOnly = $state(false);
  let selected = $state<string[]>([]);
  let page = $state(0);
  let title = $state('Catalogue importé');
  let confirmDimensions = $state(false);
  let importing = $state(false);
  let message = $state('');
  const pageSize = 24;
  const filtered = $derived(searchCatalogue(items, query, imagesOnly, pricedOnly ? currency : ''));
  const visible = $derived(filtered.slice(page * pageSize, (page + 1) * pageSize));
  const chosen = $derived(items.filter(i => selected.includes(i.id)));
  const eligible = $derived(chosen.filter(i => cataloguePrice(i, currency) !== null));
  const money = (n: number | null) => n === null ? 'Prix absent' : n.toLocaleString('fr-FR', { maximumFractionDigits: 3 }) + ' ' + currency;
  const field = 'rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)]';
  async function loadItems() {
    loading = true;
    loadError = false;
    try {
      const response = await fetch(catalogueUrl);
      if (!response.ok) throw new Error('Catalogue indisponible');
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error('Catalogue invalide');
      items = data as CatalogueItem[];
    } catch { loadError = true; }
    finally { loading = false; }
  }
  onMount(() => { void loadItems(); });
  function toggle(id: string) {
    selected = selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id];
  }
  function selectPricedResults() {
    selected = [...new Set([...selected, ...filtered.filter(i => cataloguePrice(i, currency) !== null).map(i => i.id)])];
  }
  function importSelection() {
    if (!title.trim() || !eligible.length) return;
    const list = produitsStore.addListe({ titre: title.trim(), template: 'standard', devise: currency,
      marge_globale: 0, fournisseur_id: null, produits: [] });
    produitsStore.addProduits(list.id, eligible.map(i => catalogueToProduit(i, currency, confirmDimensions)));
    importing = false;
    selected = [];
    message = '';
    onNavigate('listes', { listeId: list.id });
  }
  $effect(() => { void query; void imagesOnly; void pricedOnly; void currency; page = 0; });
  $effect(() => { if (initialQuery !== null) query = initialQuery; });
</script>

<div class="flex h-full flex-col overflow-hidden">
  <TopBar title="Catalogue" subtitle="Produits recensés et import vers les listes" />
  <div class="flex-1 overflow-y-auto p-4 lg:p-6">
    <div class="mx-auto max-w-[1500px] space-y-4">
      {#if loading}<p role="status" class="text-sm text-[var(--color-muted)]">Chargement du catalogue…</p>{/if}
      {#if loadError}
        <div role="alert" class="rounded-lg bg-[var(--color-card)] p-3 text-sm text-[var(--color-text)]">
          Le catalogue est indisponible.
          <button class="ml-2 text-[var(--color-primary)]" onclick={() => void loadItems()}>Réessayer</button>
        </div>
      {/if}
      <section class="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <div class="flex flex-wrap items-center gap-3">
          <input class="{field} min-w-48 flex-1" placeholder="Rechercher un produit, une référence, un fournisseur…" aria-label="Rechercher dans le catalogue" bind:value={query} />
          <select class={field} aria-label="Devise de travail" bind:value={currency}>
            <option>EUR</option><option>USD</option><option>CNY</option>
          </select>
          <label class="text-sm text-[var(--color-text)]"><input type="checkbox" bind:checked={imagesOnly} /> Avec image</label>
          <label class="text-sm text-[var(--color-text)]"><input type="checkbox" bind:checked={pricedOnly} /> Avec prix en {currency}</label>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span class="text-[var(--color-muted)]">{filtered.length} lignes · {selected.length} sélectionnées</span>
          <div class="flex gap-2">
            <button class={field} disabled={!filtered.some(i => cataloguePrice(i, currency) !== null)} onclick={selectPricedResults}>Ajouter les résultats avec prix</button>
            {#if selected.length}<button class={field} onclick={() => selected = []}>Effacer la sélection</button>{/if}
            <button class="rounded-lg bg-[var(--color-primary)] px-4 py-2 font-semibold text-white disabled:opacity-40"
              disabled={!eligible.length} onclick={() => { importing = true; message = ''; }}>Créer une liste</button>
          </div>
        </div>
        <p class="text-xs text-[var(--color-muted)]">Les lignes proviennent de documents sources et peuvent correspondre à plusieurs versions d’un devis. Vérifiez les unités et les images avant import.</p>
        {#if importing}
          <div class="space-y-2 rounded-lg bg-[var(--color-card)] p-3 text-sm text-[var(--color-text)]">
            <label class="block">Nom de la liste <input class={field} bind:value={title} /></label>
            <p>{eligible.length} lignes avec prix en {currency}. {chosen.length - eligible.length} seront ignorées faute de prix.</p>
            <label class="block"><input type="checkbox" bind:checked={confirmDimensions} /> Les dimensions en cm correspondent aux cartons</label>
            <p class="text-xs text-[var(--color-muted)]">Les quantités et poids sources restent en notes. Vérifiez les unités, prix et images avant utilisation.</p>
            <button class={field} onclick={() => importing = false}>Annuler</button>
            <button class="rounded-lg bg-[var(--color-primary)] px-3 py-2 text-white disabled:opacity-40" disabled={!title.trim() || !eligible.length} onclick={importSelection}>Confirmer l’import</button>
          </div>
        {/if}
        {#if message}<p role="status">{message}</p>{/if}
      </section>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {#each visible as item (item.id)}
          <article class="flex flex-col overflow-hidden rounded-xl border bg-[var(--color-surface)] text-[var(--color-text)]"
            style:border-color={selected.includes(item.id) ? 'var(--color-primary)' : 'var(--color-border)'}>
            <div class="flex h-36 items-center justify-center bg-[var(--color-card)]">
              {#if item.image}<img src={item.image} alt={item.description_fr || item.description || 'Produit'} loading="lazy" class="h-full w-full object-contain" />
              {:else}<span class="text-xs text-[var(--color-muted)]">Sans image</span>{/if}
            </div>
            <div class="flex flex-1 flex-col gap-2 p-3">
              <strong class="line-clamp-3 text-sm">{item.description_fr || item.description || item.reference || 'Produit'}</strong>
              <span class="text-xs text-[var(--color-muted)]">{item.reference || 'Sans référence'} · {item.source}</span>
              <span class="font-semibold">{money(cataloguePrice(item, currency))}</span>
              <span class="text-xs text-[var(--color-muted)]">Qté {item.quantity ?? '—'} · Cartons {item.cartons ?? '—'}</span>
              <span class="text-xs text-[var(--color-muted)]">Dimensions {item.length_cm ?? '—'} × {item.width_cm ?? '—'} × {item.height_cm ?? '—'} cm</span>
              <span class="text-xs text-[var(--color-muted)]">Brut {item.gross_weight_kg ?? '—'} kg · CBM/carton {item.volume_carton_calc_m3?.toFixed(4) ?? '—'}</span>
              <details class="text-xs text-[var(--color-muted)]">
                <summary class="cursor-pointer">Données sources</summary>
                <p>{item.sheet} · ligne {item.row}</p>
                <p>Fournisseur {item.supplier ?? '—'} · SH {item.hs_code ?? '—'}</p>
                <p>Prix unitaires EUR {item.unit_price_eur ?? '—'} · USD {item.unit_price_usd ?? '—'} · CNY {item.unit_price_rmb ?? '—'}</p>
                <p>Poids net {item.net_weight_kg ?? '—'} kg · CBM total calculé {item.volume_total_calc_m3 ?? '—'}</p>
              </details>
              <label class="mt-auto text-sm"><input type="checkbox" checked={selected.includes(item.id)} onchange={() => toggle(item.id)} /> Sélectionner</label>
            </div>
          </article>
        {/each}
      </div>
      <div class="flex items-center justify-center gap-3 text-sm text-[var(--color-text)]">
        <button class={field} disabled={page === 0} onclick={() => page--}>Précédent</button>
        <span>Page {page + 1} / {Math.max(1, Math.ceil(filtered.length / pageSize))}</span>
        <button class={field} disabled={(page + 1) * pageSize >= filtered.length} onclick={() => page++}>Suivant</button>
      </div>
    </div>
  </div>
</div>
