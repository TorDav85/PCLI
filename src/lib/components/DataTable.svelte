<script lang="ts" generics="T extends Record<string, unknown>">
  import { ChevronUp, ChevronDown, Search } from "lucide-svelte";
  import EmptyState from "./EmptyState.svelte";

  interface Column<Row> {
    key: keyof Row;
    label: string;
    sortable?: boolean;
    render?: (val: Row[keyof Row], row: Row) => string;
  }

  interface Props<Row> {
    columns: Column<Row>[];
    rows: Row[];
    loading?: boolean;
    searchable?: boolean;
    searchPlaceholder?: string;
    emptyTitle?: string;
    emptyDescription?: string;
    onRowClick?: (row: Row) => void;
  }

  let {
    columns,
    rows,
    loading = false,
    searchable = false,
    searchPlaceholder = "Rechercher…",
    emptyTitle = "Aucun élément",
    emptyDescription,
    onRowClick,
  }: Props<T> = $props();

  let searchQuery = $state("");
  let sortKey = $state<keyof T | null>(null);
  let sortDir = $state<"asc" | "desc">("asc");

  const filtered = $derived(
    searchQuery.trim()
      ? rows.filter((row) =>
          Object.values(row).some((v) =>
            String(v ?? "")
              .toLowerCase()
              .includes(searchQuery.toLowerCase())
          )
        )
      : rows
  );

  const sorted = $derived(
    sortKey
      ? [...filtered].sort((a, b) => {
          const va = a[sortKey!];
          const vb = b[sortKey!];
          const cmp = String(va ?? "") < String(vb ?? "") ? -1 : String(va ?? "") > String(vb ?? "") ? 1 : 0;
          return sortDir === "asc" ? cmp : -cmp;
        })
      : filtered
  );

  function toggleSort(key: keyof T) {
    if (sortKey === key) {
      sortDir = sortDir === "asc" ? "desc" : "asc";
    } else {
      sortKey = key;
      sortDir = "asc";
    }
  }
</script>

<div class="flex flex-col gap-3 h-full">
  {#if searchable}
    <div class="relative">
      <Search
        size={14}
        class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)] pointer-events-none"
      />
      <input
        type="search"
        bind:value={searchQuery}
        placeholder={searchPlaceholder}
        class="w-full pl-9 pr-3 py-2 text-sm bg-[var(--color-card)] border border-[var(--color-border)]
               rounded-lg text-[var(--color-text)] placeholder:text-[var(--color-muted2)]
               focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]
               focus:border-[var(--color-primary)]"
      />
    </div>
  {/if}

  <div class="overflow-auto rounded-lg border border-[var(--color-border)] flex-1">
    <table class="w-full text-sm border-collapse">
      <thead>
        <tr class="bg-[var(--color-card)] border-b border-[var(--color-border)]">
          {#each columns as col (String(col.key))}
            <th
              class="text-left px-4 py-3 text-xs font-medium text-[var(--color-muted)]
                     uppercase tracking-wider whitespace-nowrap
                     {col.sortable ? 'cursor-pointer hover:text-[var(--color-text)] select-none' : ''}"
              onclick={col.sortable ? () => toggleSort(col.key) : undefined}
            >
              <div class="flex items-center gap-1">
                {col.label}
                {#if col.sortable}
                  <span class="flex flex-col">
                    <ChevronUp
                      size={10}
                      class={sortKey === col.key && sortDir === "asc"
                        ? "text-[var(--color-primary)]"
                        : "text-[var(--color-muted2)]"}
                    />
                    <ChevronDown
                      size={10}
                      class={sortKey === col.key && sortDir === "desc"
                        ? "text-[var(--color-primary)]"
                        : "text-[var(--color-muted2)]"}
                    />
                  </span>
                {/if}
              </div>
            </th>
          {/each}
        </tr>
      </thead>

      <tbody>
        {#if loading}
          {#each { length: 5 } as _, i (i)}
            <tr class="border-b border-[var(--color-border)] last:border-0">
              {#each columns as col (String(col.key))}
                <td class="px-4 py-3">
                  <div class="h-4 bg-[var(--color-card)] rounded animate-pulse w-full"></div>
                </td>
              {/each}
            </tr>
          {/each}
        {:else if sorted.length === 0}
          <tr>
            <td colspan={columns.length}>
              <EmptyState title={emptyTitle} description={emptyDescription} />
            </td>
          </tr>
        {:else}
          {#each sorted as row, i (i)}
            <tr
              class="border-b border-[var(--color-border)] last:border-0
                     {i % 2 === 0 ? '' : 'bg-[rgba(255,255,255,0.02)]'}
                     {onRowClick ? 'cursor-pointer hover:bg-[rgba(37,99,235,0.06)]' : ''}"
              onclick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {#each columns as col (String(col.key))}
                <td class="px-4 py-3 text-[var(--color-text)]">
                  {col.render ? col.render(row[col.key], row) : String(row[col.key] ?? "—")}
                </td>
              {/each}
            </tr>
          {/each}
        {/if}
      </tbody>
    </table>
  </div>

  {#if !loading && sorted.length > 0}
    <p class="text-xs text-[var(--color-muted)]">
      {sorted.length} élément{sorted.length > 1 ? "s" : ""}
      {#if searchQuery}{" "}sur {rows.length}{/if}
    </p>
  {/if}
</div>
