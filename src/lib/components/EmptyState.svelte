<script lang="ts">
  interface Props {
    title: string;
    description?: string;
    ctaLabel?: string;
    onCta?: () => void;
    icon?: "folder" | "list" | "users" | "box";
  }

  let { title, description, ctaLabel, onCta, icon = "box" }: Props = $props();

  const svgPaths: Record<string, string> = {
    folder: "M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z",
    list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
    users:
      "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75M9 7a4 4 0 110 8 4 4 0 010-8z",
    box: "M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z",
  };
</script>

<div
  class="flex flex-col items-center justify-center h-full min-h-[300px] gap-4
         text-center px-8"
>
  <div
    class="w-16 h-16 rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)]
           flex items-center justify-center"
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="w-8 h-8 text-[var(--color-muted)]"
      aria-hidden="true"
    >
      <path d={svgPaths[icon]} />
    </svg>
  </div>

  <div class="flex flex-col gap-1">
    <h3 class="text-base font-semibold text-[var(--color-text)]">{title}</h3>
    {#if description}
      <p class="text-sm text-[var(--color-muted)] max-w-xs">{description}</p>
    {/if}
  </div>

  {#if ctaLabel && onCta}
    <button
      onclick={onCta}
      class="px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-sm
             font-medium hover:bg-[var(--color-primary-hover)] transition-colors
             focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]
             focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg)]"
    >
      {ctaLabel}
    </button>
  {/if}
</div>
