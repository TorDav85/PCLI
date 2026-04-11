<script lang="ts">
  import { TrendingUp, TrendingDown, Minus } from "lucide-svelte";
  import type { ComponentType } from "svelte";

  interface Props {
    label: string;
    value: string | number;
    delta?: number;
    deltaLabel?: string;
    unit?: string;
    icon?: ComponentType;
    loading?: boolean;
  }

  let {
    label,
    value,
    delta,
    deltaLabel,
    unit,
    icon: Icon,
    loading = false,
  }: Props = $props();

  const deltaColor = $derived(
    delta === undefined || delta === 0
      ? "text-[var(--color-muted)]"
      : delta > 0
        ? "text-[var(--color-success)]"
        : "text-[var(--color-danger)]"
  );

  const DeltaIcon = $derived(
    delta === undefined || delta === 0 ? Minus : delta > 0 ? TrendingUp : TrendingDown
  );
</script>

<div
  class="relative bg-[var(--color-card)] border border-[var(--color-border)]
         rounded-xl p-5 flex flex-col gap-3
         hover:border-[var(--color-primary)]/40 transition-colors overflow-hidden"
  style="
    border-top: 2px solid var(--color-primary);
    box-shadow: inset 0 1px 0 0 color-mix(in srgb, var(--color-primary) 12%, transparent),
                0 4px 24px -4px color-mix(in srgb, var(--color-primary) 8%, transparent);
  "
>
  <!-- Subtle glow blob -->
  <div
    class="absolute -top-6 -right-6 w-24 h-24 rounded-full opacity-[0.07] pointer-events-none"
    style="background: radial-gradient(circle, var(--color-primary), transparent 70%);"
  ></div>

  <!-- Header: label + icon -->
  <div class="flex items-center justify-between">
    <span class="text-xs font-semibold text-[var(--color-muted)] uppercase tracking-wider">
      {label}
    </span>
    {#if Icon}
      <div
        class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
        style="background: color-mix(in srgb, var(--color-primary) 12%, transparent);
               color: var(--color-primary);"
      >
        <Icon size={15} />
      </div>
    {/if}
  </div>

  <!-- Value -->
  {#if loading}
    <div class="h-10 w-28 bg-[var(--color-surface)] rounded-lg animate-pulse"></div>
  {:else}
    <div class="flex items-baseline gap-2">
      <span class="text-4xl font-bold tracking-tight text-[var(--color-text)]">{value}</span>
      {#if unit}
        <span class="text-sm font-medium text-[var(--color-muted)]">{unit}</span>
      {/if}
    </div>
  {/if}

  <!-- Delta -->
  {#if delta !== undefined}
    <div class="flex items-center gap-1 {deltaColor}">
      <DeltaIcon size={12} />
      <span class="text-xs">
        {delta > 0 ? "+" : ""}{delta}
        {#if deltaLabel}
          <span class="text-[var(--color-muted)]">{deltaLabel}</span>
        {/if}
      </span>
    </div>
  {/if}
</div>
