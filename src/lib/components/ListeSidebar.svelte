<script lang="ts">
  import { Plus, Trash2, Copy, Search, Weight } from "lucide-svelte";
  import type { ListePrix } from "$lib/stores/produits.store";
  import { templateIcon } from "$lib/services/liste-template-data";

  interface Props {
    listes: ListePrix[];
    selectedListeId: string | null;
    liaisonsParListe: Map<string, { clientId: string; clientNom: string; projetSujet: string }[]>;
    onNouvelle: () => void;
    onDupliquer: (id: string) => void;
    onSupprimer: (id: string) => void;
    onNavigate?: (route: string, opts?: { clientId?: string }) => void;
    onRenommer?: (id: string, titre: string) => void;
  }

  let {
    listes,
    selectedListeId = $bindable(),
    liaisonsParListe,
    onNouvelle,
    onDupliquer,
    onSupprimer,
    onNavigate,
    onRenommer,
  }: Props = $props();

  let searchListe = $state('');
  let editingId = $state<string | null>(null);
  let editingTitle = $state('');

  const filteredListes = $derived(
    searchListe.trim()
      ? listes.filter((l) => l.titre.toLowerCase().includes(searchListe.trim().toLowerCase()))
      : listes,
  );

  function startEdit(liste: ListePrix) {
    editingId = liste.id;
    editingTitle = liste.titre;
  }

  function commitEdit(id: string) {
    const titre = editingTitle.trim();
    if (titre && titre !== listes.find((l) => l.id === id)?.titre) {
      onRenommer?.(id, titre);
    }
    editingId = null;
  }

  function cancelEdit() {
    editingId = null;
  }

  function autoFocus(node: HTMLInputElement) {
    node.focus();
    node.select();
  }
</script>

<aside class="w-56 flex-shrink-0 border-r border-[var(--color-border)] flex flex-col overflow-hidden bg-[var(--color-bg)]">
  <!-- Header + Search -->
  <div class="px-3 pt-3 pb-2">
    <div class="flex items-center justify-between mb-2">
      <p class="text-[10px] font-semibold uppercase tracking-widest text-[var(--color-muted)]">
        Listes
      </p>
      <span class="text-[10px] tabular-nums font-medium text-[var(--color-muted)] bg-[var(--color-card)] px-1.5 py-0.5 rounded-full">
        {listes.length}
      </span>
    </div>
    <div class="relative">
      <Search size={11} class="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--color-muted)] pointer-events-none" />
      <input
        type="text"
        bind:value={searchListe}
        placeholder="Rechercher..."
        class="w-full pl-6 pr-2 py-1.5 text-xs bg-[var(--color-card)] border border-[var(--color-border)]
               rounded-lg text-[var(--color-text)] placeholder-[var(--color-muted)]
               focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] focus:border-[var(--color-primary)]
               transition-all"
      />
    </div>
  </div>

  <!-- List items -->
  <div class="flex-1 overflow-y-auto px-1.5">
    {#each filteredListes as liste, i (liste.id)}
      {@const cbmTotal = liste.produits.reduce((s, p) => s + (p.cbm_carton ?? 0) * (p.qte_carton ?? 1), 0)}
      {@const poidsTotal = liste.produits.reduce((s, p) => s + (p.poids_brut_kg ?? 0) * (p.qte_carton ?? 1), 0)}
      {@const isSelected = selectedListeId === liste.id}

      {#if i > 0}
        <div class="mx-2 border-t border-[var(--color-border)]/40"></div>
      {/if}

      <div class="group relative">
        <button
          onclick={() => (selectedListeId = liste.id)}
          ondblclick={(e) => { e.preventDefault(); startEdit(liste); }}
          class="w-full text-left px-2.5 py-2.5 rounded-lg mx-auto transition-all
                 {isSelected
            ? 'bg-[var(--color-primary)]/10 border-l-[3px] border-l-[var(--color-primary)] pl-2'
            : 'border-l-[3px] border-l-transparent hover:bg-[var(--color-card)] pl-2'}"
        >
          {#if editingId === liste.id}
            <input
              type="text"
              bind:value={editingTitle}
              onclick={(e) => e.stopPropagation()}
              onblur={() => commitEdit(liste.id)}
              onkeydown={(e) => {
                if (e.key === 'Enter') { e.currentTarget.blur(); }
                else if (e.key === 'Escape') { cancelEdit(); }
              }}
              class="w-full bg-[var(--color-bg)] border border-[var(--color-primary)] rounded px-1.5 py-0.5
                     text-[var(--color-text)] text-sm font-medium focus:outline-none focus:ring-1
                     focus:ring-[var(--color-primary)] truncate pr-10"
              use:autoFocus
            />
          {:else}
            <div class="truncate pr-10 text-sm {isSelected ? 'text-[var(--color-primary)] font-semibold' : 'text-[var(--color-text)] font-medium'}">
              {templateIcon(liste.template)}{liste.titre}
            </div>
          {/if}

          <!-- Meta line: product count + currency -->
          <div class="flex items-center gap-1.5 mt-1 text-[10px] text-[var(--color-muted)]">
            <span>{liste.produits.length} produit{liste.produits.length !== 1 ? "s" : ""}</span>
            <span class="opacity-40">|</span>
            <span class="font-medium">{liste.devise}</span>
          </div>

          <!-- Volume + Weight badges -->
          {#if cbmTotal > 0 || poidsTotal > 0}
            <div class="flex items-center gap-1.5 mt-1">
              {#if cbmTotal > 0}
                <span class="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded-md
                             bg-[var(--color-primary)]/8 text-[var(--color-primary)]">
                  {cbmTotal.toFixed(2)} m³
                </span>
              {/if}
              {#if poidsTotal > 0}
                <span class="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded-md
                             bg-[var(--color-warning)]/10 text-[var(--color-warning)]">
                  <Weight size={8} />
                  {poidsTotal.toFixed(1)} kg
                </span>
              {/if}
            </div>
          {/if}
        </button>

        <!-- Liaisons -->
        {#if liaisonsParListe.get(liste.id)?.length}
          {@const liaisons = liaisonsParListe.get(liste.id) ?? []}
          <div class="px-3 pb-1.5 flex flex-col gap-0.5">
            {#each liaisons as lien (lien.clientId + lien.projetSujet)}
              <button
                onclick={() => onNavigate?.("clients", { clientId: lien.clientId })}
                class="text-[9px] px-1.5 py-0.5 rounded-md bg-[var(--color-primary)]/12
                       text-[var(--color-primary)] truncate leading-tight text-left
                       hover:bg-[var(--color-primary)]/25 transition-colors"
                title="Aller au client {lien.clientNom}"
              >
                {lien.clientNom} · {lien.projetSujet}
              </button>
            {/each}
          </div>
        {/if}

        <!-- Action buttons (hover) -->
        <div class="absolute right-2 top-3 flex items-center gap-0.5
                    opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onclick={() => onDupliquer(liste.id)}
            class="p-1 rounded-md text-[var(--color-muted)] hover:text-[var(--color-primary)]
                   hover:bg-[var(--color-primary)]/10 transition-colors"
            title="Dupliquer"
          >
            <Copy size={12} />
          </button>
          <button
            onclick={() => onSupprimer(liste.id)}
            class="p-1 rounded-md text-[var(--color-muted)] hover:text-[var(--color-danger)]
                   hover:bg-[var(--color-danger)]/10 transition-colors"
            title="Supprimer"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
    {/each}

    {#if filteredListes.length === 0 && searchListe.trim()}
      <p class="text-xs text-[var(--color-muted)] text-center py-8 px-3 italic">
        Aucune liste ne correspond
      </p>
    {/if}
  </div>

  <!-- New list button -->
  <div class="p-2 border-t border-[var(--color-border)]">
    <button
      onclick={onNouvelle}
      class="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium
             text-[var(--color-primary)] hover:text-[var(--color-text)]
             bg-[var(--color-primary)]/5 hover:bg-[var(--color-primary)]/15
             rounded-lg transition-all"
    >
      <Plus size={14} />
      Nouvelle liste
    </button>
  </div>
</aside>
