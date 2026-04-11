<script lang="ts">
  import { X } from "lucide-svelte";
  import type { Snippet } from "svelte";

  interface Props {
    open: boolean;
    title: string;
    onClose: () => void;
    onConfirm?: () => void;
    confirmLabel?: string;
    confirmDanger?: boolean;
    wide?: boolean;
    children?: Snippet;
  }

  let {
    open,
    title,
    onClose,
    onConfirm,
    confirmLabel = "Confirmer",
    confirmDanger = false,
    wide = false,
    children,
  }: Props = $props();

  function handleKeydown(e: KeyboardEvent) {
    if (open && e.key === "Escape") onClose();
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
  <!-- Backdrop -->
  <div
    class="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
    onclick={onClose}
    role="button"
    tabindex="-1"
    aria-label="Fermer la fenêtre"
    onkeydown={handleKeydown}
  ></div>

  <!-- Modal -->
  <div
    class="fixed inset-0 z-50 flex items-center justify-center p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="modal-title"
    tabindex="-1"
  >
    <div
      class="w-full bg-[var(--color-surface)] border border-[var(--color-border)]
             rounded-xl shadow-2xl overflow-hidden
             {wide ? 'max-w-lg' : 'max-w-md'}"
    >
      <!-- Header -->
      <div
        class="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]"
      >
        <h2
          id="modal-title"
          class="text-base font-semibold text-[var(--color-text)]"
        >
          {title}
        </h2>
        <button
          onclick={onClose}
          class="text-[var(--color-muted)] hover:text-[var(--color-text)]
                 transition-colors rounded focus-visible:outline-none
                 focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
          aria-label="Fermer"
        >
          <X size={18} />
        </button>
      </div>

      <!-- Body -->
      <div class="px-5 py-4">
        {@render children?.()}
      </div>

      <!-- Footer -->
      {#if onConfirm}
        <div
          class="flex justify-end gap-2 px-5 py-4 border-t border-[var(--color-border)]"
        >
          <button
            onclick={onClose}
            class="px-4 py-2 text-sm rounded-lg text-[var(--color-muted)]
                   hover:text-[var(--color-text)] hover:bg-[var(--color-card)]
                   transition-colors focus-visible:outline-none focus-visible:ring-2
                   focus-visible:ring-[var(--color-primary)]"
          >
            Annuler
          </button>
          <button
            onclick={onConfirm}
            class="px-4 py-2 text-sm font-medium rounded-lg text-white
                   transition-colors focus-visible:outline-none focus-visible:ring-2
                   focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg)]
                   {confirmDanger
              ? 'bg-[var(--color-danger)] hover:bg-red-700 focus-visible:ring-[var(--color-danger)]'
              : 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] focus-visible:ring-[var(--color-primary)]'}"
          >
            {confirmLabel}
          </button>
        </div>
      {/if}
    </div>
  </div>
{/if}
