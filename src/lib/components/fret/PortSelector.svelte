<script lang="ts">
  import { searchPorts, getPort, type PortEntry } from '../../services/freight';

  interface Props {
    value: string;
    label: string;
    placeholder?: string;
  }

  let { value = $bindable(''), label, placeholder = 'Port ou UNLOCODE…' }: Props = $props();

  let query = $state('');
  let results = $state<PortEntry[]>([]);
  let open = $state(false);

  $effect(() => {
    if (value) {
      const port = getPort(value);
      query = port ? `${port.name} (${port.code})` : value;
    } else {
      query = '';
    }
  });

  function handleInput(e: Event) {
    query = (e.target as HTMLInputElement).value;
    results = searchPorts(query);
    open = results.length > 0;
    if (!query) value = '';
  }

  function select(port: PortEntry) {
    value = port.code;
    query = `${port.name} (${port.code})`;
    results = [];
    open = false;
  }

  function handleBlur() {
    setTimeout(() => { open = false; }, 150);
  }
</script>

<div class="relative">
  <label for="port-input-{label}" class="block text-xs font-medium text-[var(--color-muted)] mb-1">{label}</label>
  <input
    id="port-input-{label}"
    bind:value={query}
    oninput={handleInput}
    onblur={handleBlur}
    onfocus={() => { if (results.length) open = true; }}
    {placeholder}
    autocomplete="off"
    class="w-full px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
           text-sm text-[var(--color-text)] placeholder-[var(--color-muted2)]
           focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent"
  />
  {#if open}
    <ul class="absolute z-20 mt-1 w-full bg-[var(--color-surface)] border border-[var(--color-border)]
               rounded-lg shadow-xl max-h-56 overflow-auto">
      {#each results as port (port.code)}
        <li>
          <button
            type="button"
            class="w-full text-left px-3 py-2 flex items-center gap-2
                   hover:bg-[var(--color-card)] transition-colors"
            onmousedown={() => select(port)}
          >
            <span class="font-mono text-[10px] bg-[var(--color-border)] px-1.5 py-0.5 rounded
                         text-[var(--color-muted)] shrink-0">{port.code}</span>
            <span class="text-xs text-[var(--color-text)] truncate">{port.name}</span>
            <span class="ml-auto text-[10px] text-[var(--color-muted2)] shrink-0">{port.country}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
