<script lang="ts">
  import Modal from './Modal.svelte';
  import type { ListePrix } from '../stores/produits.store';
  import { comparerProduits, type StatutComparaison } from '../services/comparaison-listes';

  interface Props {
    open: boolean;
    liste: ListePrix | null;
    listes: ListePrix[];
    onClose: () => void;
  }
  let { open, liste, listes, onClose }: Props = $props();
  let referenceId = $state('');
  let uniquementEcarts = $state(false);
  const autres = $derived(listes.filter(l => l.id !== liste?.id));
  const reference = $derived(autres.find(l => l.id === referenceId) ?? autres[0] ?? null);
  const lignes = $derived.by(() => reference && liste ? comparerProduits(reference.produits, liste.produits) : []);
  const affichees = $derived(uniquementEcarts ? lignes.filter(l => l.statut !== 'identique') : lignes);
  const sansReference = $derived([...(reference?.produits ?? []), ...(liste?.produits ?? [])].filter(p => !p.ref.trim()).length);
  const labels: Record<StatutComparaison, string> = {
    ajoute: 'Ajouté', retire: 'Retiré', modifie: 'Prix modifié', identique: 'Identique', ambigu: 'Réf. multiple',
  };
  const prix = (p: { pa_devise: number; devise: string } | null) =>
    p ? `${p.pa_devise.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} ${p.devise}` : '—';
</script>

<Modal {open} title="Comparer deux listes" {onClose} wide>
  {#if liste && reference}
    <div class="space-y-4">
      <label class="block text-sm text-[var(--color-text)]">
        Liste de référence
        <select class="mt-1 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-2"
          value={reference.id} onchange={(e) => referenceId = e.currentTarget.value}>
          {#each autres as autre}
            <option value={autre.id}>{autre.titre}</option>
          {/each}
        </select>
      </label>
      <p class="text-sm text-[var(--color-muted)]">Comparaison vers « {liste.titre} » par référence produit.</p>
      <div class="flex flex-wrap gap-2 text-xs text-[var(--color-muted)]">
        {#each Object.entries(labels) as [statut, label]}
          <span class="rounded bg-[var(--color-card)] px-2 py-1">{label} {lignes.filter(l => l.statut === statut).length}</span>
        {/each}
      </div>
      <label class="flex items-center gap-2 text-sm text-[var(--color-text)]">
        <input type="checkbox" bind:checked={uniquementEcarts} /> Masquer les prix identiques
      </label>
      {#if sansReference > 0}
        <p class="text-xs text-[var(--color-muted)]">{sansReference} produit(s) sans référence exclu(s).</p>
      {/if}
      <div class="max-h-[45vh] overflow-auto">
        <table class="w-full text-left text-xs text-[var(--color-text)]">
          <thead class="sticky top-0 bg-[var(--color-surface)]">
            <tr><th class="p-2">Réf.</th><th class="p-2">Avant</th><th class="p-2">Après</th><th class="p-2">Écart</th><th class="p-2">Statut</th></tr>
          </thead>
          <tbody>
            {#each affichees as ligne}
              <tr class="border-t border-[var(--color-border)]">
                <td class="p-2" title={ligne.description}>{ligne.ref}</td>
                <td class="p-2">{prix(ligne.avant)}</td><td class="p-2">{prix(ligne.apres)}</td>
                <td class="p-2">{ligne.variation === null ? '—' : `${ligne.variation > 0 ? '+' : ''}${ligne.variation.toFixed(1)} %`}</td>
                <td class="p-2">{labels[ligne.statut]}</td>
              </tr>
            {:else}
              <tr><td class="p-3 text-[var(--color-muted)]" colspan="5">Aucune ligne à afficher.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {:else}
    <p class="text-sm text-[var(--color-muted)]">Créez une deuxième liste pour lancer une comparaison.</p>
  {/if}
</Modal>
