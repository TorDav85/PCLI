<script lang="ts">
  interface Props {
    value: '20GP' | '40GP' | '40HC';
  }

  let { value = $bindable('20GP' as '20GP' | '40GP' | '40HC') }: Props = $props();

  const options = [
    { code: '20GP' as const, label: '20ft Standard', cbm: '33 CBM' },
    { code: '40GP' as const, label: '40ft Standard', cbm: '67 CBM' },
    { code: '40HC' as const, label: '40ft High Cube', cbm: '76 CBM' },
  ];
</script>

<div>
  <p class="block text-xs font-medium text-[var(--color-muted)] mb-1">Type de container</p>
  <div class="flex gap-2" role="group" aria-label="Type de container">
    {#each options as opt (opt.code)}
      <button
        type="button"
        onclick={() => { value = opt.code; }}
        class="flex-1 py-2 px-3 border rounded-lg text-xs transition-colors
               {value === opt.code
                 ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-white'
                 : 'bg-[var(--color-card)] border-[var(--color-border)] text-[var(--color-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-text)]'}"
      >
        <div class="font-semibold">{opt.code}</div>
        <div class="opacity-75">{opt.label}</div>
        <div class="opacity-50">{opt.cbm}</div>
      </button>
    {/each}
  </div>
</div>
