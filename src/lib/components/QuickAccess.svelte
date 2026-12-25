<script lang="ts">
  import { onMount } from 'svelte';
  import { Search, ArrowRight, X } from 'lucide-svelte';
  import type { RouteId } from '../navigation';

  interface Props {
    onNavigate: (route: RouteId, opts?: { query?: string }) => void;
    onClose: () => void;
  }
  let { onNavigate, onClose }: Props = $props();
  let dialog: HTMLDialogElement;
  let input: HTMLInputElement;
  let query = $state('');
  let selected = $state(0);
  const destinations: { id: RouteId; label: string; keywords: string }[] = [
    { id: 'dashboard', label: 'Vue d’ensemble', keywords: 'dashboard accueil indicateurs' },
    { id: 'catalogue', label: 'Catalogue', keywords: 'produits articles images prix' },
    { id: 'listes', label: 'Listes de prix', keywords: 'produits devis import export' },
    { id: 'clients', label: 'Clients', keywords: 'projets contacts' },
    { id: 'fournisseurs', label: 'Fournisseurs', keywords: 'contacts fournisseurs' },
    { id: 'visualisation', label: 'Visualisation 3D', keywords: 'studio avion conteneur chargement' },
    { id: 'fret', label: 'Fret', keywords: 'transport aérien maritime coûts' },
    { id: 'indices', label: 'Indices', keywords: 'cours prix indices' },
  ];
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const results = $derived(destinations.filter(d => normalize(d.label + ' ' + d.keywords).includes(normalize(query.trim()))));
  onMount(() => { dialog.showModal(); input.focus(); });
  function choose(index: number) {
    const destination = results[index];
    if (destination) onNavigate(destination.id);
    else if (query.trim()) onNavigate('catalogue', { query: query.trim() });
    onClose();
  }
  function handleKey(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const count = Math.max(1, results.length + (query.trim() ? 1 : 0));
      selected = (selected + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
    }
  }
</script>

<svelte:window onkeydown={handleKey} />

<dialog bind:this={dialog} onclose={onClose}
  class="quick-dialog w-[min(92vw,480px)] rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-[var(--color-text)] shadow-xl"
  aria-label="Accès rapide">
  <div class="mb-3 flex items-center justify-between">
    <h2 class="font-semibold">Accès rapide</h2>
    <button onclick={onClose} aria-label="Fermer" class="rounded p-1 text-[var(--color-muted)]"><X size={17} /></button>
  </div>
  <form onsubmit={(event) => { event.preventDefault(); choose(selected); }}>
    <label class="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2">
      <Search size={17} class="text-[var(--color-muted)]" />
      <input bind:this={input} bind:value={query} oninput={() => selected = 0}
        placeholder="Chercher une page ou un produit" aria-label="Recherche rapide"
        class="min-w-0 flex-1 bg-transparent outline-none" />
    </label>
  </form>
  <div class="mt-3 space-y-1">
    {#each results as destination, index (destination.id)}
      <button onclick={() => choose(index)}
        class="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm"
        style:background={selected === index ? 'var(--color-card)' : 'transparent'}>
        {destination.label}<ArrowRight size={14} class="text-[var(--color-muted)]" />
      </button>
    {/each}
    {#if query.trim()}
      <button onclick={() => choose(results.length)} class="w-full rounded-lg px-3 py-2 text-left text-sm"
        style:background={selected === results.length ? 'var(--color-card)' : 'transparent'}>
        Chercher « {query} » dans le catalogue
      </button>
    {/if}
  </div>
  <p class="mt-3 text-xs text-[var(--color-muted)]">↑ ↓ naviguer · Entrée ouvrir · Échap fermer</p>
</dialog>

<style>
  .quick-dialog { position: fixed; inset: 12vh 0 auto; margin: 0 auto; max-height: 75vh; }
  .quick-dialog::backdrop { background: rgb(0 0 0 / 45%); }
</style>
