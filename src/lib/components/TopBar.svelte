<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    title: string;
    subtitle?: string;
    actions?: Snippet;
  }

  let { title, subtitle, actions }: Props = $props();
</script>

<header
  class="min-h-14 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 lg:px-6 bg-[var(--color-surface)]
         border-b border-[var(--color-border)] shrink-0 sticky top-0 z-10"
>
  <div class="flex min-w-0 items-center gap-3">
    <div class="w-1 h-7 rounded-full bg-[var(--color-primary)]"></div>
    <div class="flex flex-col justify-center">
      <h1 class="text-lg font-bold text-[var(--color-text)] leading-tight">
        {title}
      </h1>
      {#if subtitle}
        <p class="text-[11px] text-[var(--color-muted)] leading-tight">{subtitle}</p>
      {/if}
    </div>
  </div>

  {#if actions}
    <div class="flex flex-wrap items-center justify-end gap-2">
      {@render actions()}
    </div>
  {/if}
</header>
