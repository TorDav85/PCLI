<script lang="ts">
  import {
    LayoutDashboard,
    List,
    Users,
    Box,
    TrendingUp,
    Ship,
    Factory,
    Settings,
  } from "lucide-svelte";

  type RouteId = "dashboard" | "listes" | "clients" | "fournisseurs" | "visualisation" | "indices" | "fret";

  interface NavItem {
    id: RouteId;
    label: string;
    icon: typeof LayoutDashboard;
    group?: string;
  }

  interface Props {
    activeRoute: RouteId;
    onNavigate: (route: RouteId) => void;
    onSettings: () => void;
  }

  let { activeRoute, onNavigate, onSettings }: Props = $props();

  let expanded = $state(false);

  const navItems: NavItem[] = [
    { id: "dashboard",     label: "Dashboard",        icon: LayoutDashboard, group: "main" },
    { id: "listes",        label: "Listes de prix",   icon: List,            group: "main" },
    { id: "clients",       label: "Clients",          icon: Users,           group: "main" },
    { id: "fournisseurs",  label: "Fournisseurs",     icon: Factory,         group: "main" },
    { id: "visualisation", label: "Visualisation 3D", icon: Box,             group: "tools" },
    { id: "fret",          label: "Fret",             icon: Ship,            group: "tools" },
    { id: "indices",       label: "Indices",           icon: TrendingUp,      group: "tools" },
  ];

  const mainItems = navItems.filter(i => i.group === "main");
  const toolItems = navItems.filter(i => i.group === "tools");
</script>

<nav
  class="flex flex-col shrink-0 bg-[var(--color-surface)] border-r border-[var(--color-border)]
         h-screen sticky top-0 overflow-hidden transition-[width] duration-200
         {expanded ? 'w-48' : 'w-14'}"
  onmouseenter={() => expanded = true}
  onmouseleave={() => expanded = false}
  aria-label="Navigation principale"
>
  <!-- Logo -->
  <div
    class="h-14 flex items-center border-b border-[var(--color-border)] shrink-0
           {expanded ? 'justify-start px-3 gap-3' : 'justify-center px-0'}"
  >
    <div
      class="w-8 h-8 rounded-lg bg-[var(--color-primary)] flex items-center justify-center
             text-white text-xs font-bold select-none shrink-0"
      aria-hidden="true"
    >
      PC
    </div>
    <span
      class="text-sm font-bold text-[var(--color-text)] whitespace-nowrap overflow-hidden
             transition-opacity duration-150
             {expanded ? 'opacity-100 w-auto' : 'opacity-0 w-0'}"
    >
      PCLI
    </span>
  </div>

  <!-- Main nav items -->
  <div class="flex flex-col gap-0.5 p-2 flex-1">
    {#each mainItems as item (item.id)}
      {@const isActive = activeRoute === item.id}
      <button
        onclick={() => onNavigate(item.id)}
        class="w-full flex items-center rounded-lg transition-all
               focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]
               {expanded ? 'justify-start gap-3 px-2.5 py-2' : 'justify-center p-2.5'}
               {isActive
          ? 'bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-l-[3px] border-l-[var(--color-primary)]'
          : 'text-[var(--color-muted)] hover:bg-[var(--color-card)] hover:text-[var(--color-text)] border-l-[3px] border-l-transparent'}"
        aria-label={item.label}
        aria-current={isActive ? "page" : undefined}
        title={!expanded ? item.label : undefined}
      >
        <item.icon size={18} class="shrink-0" />
        <span
          class="text-sm whitespace-nowrap overflow-hidden transition-opacity duration-150
                 {isActive ? 'font-semibold' : ''}
                 {expanded ? 'opacity-100 w-auto' : 'opacity-0 w-0'}"
        >{item.label}</span>
      </button>
    {/each}

    <!-- Section separator -->
    <div class="my-1.5 mx-2 border-t border-[var(--color-border)]/50"></div>

    <!-- Tool items -->
    {#if expanded}
      <p class="text-[9px] uppercase tracking-widest text-[var(--color-muted)] px-3 mb-0.5">Outils</p>
    {/if}
    {#each toolItems as item (item.id)}
      {@const isActive = activeRoute === item.id}
      <button
        onclick={() => onNavigate(item.id)}
        class="w-full flex items-center rounded-lg transition-all
               focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]
               {expanded ? 'justify-start gap-3 px-2.5 py-2' : 'justify-center p-2.5'}
               {isActive
          ? 'bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-l-[3px] border-l-[var(--color-primary)]'
          : 'text-[var(--color-muted)] hover:bg-[var(--color-card)] hover:text-[var(--color-text)] border-l-[3px] border-l-transparent'}"
        aria-label={item.label}
        aria-current={isActive ? "page" : undefined}
        title={!expanded ? item.label : undefined}
      >
        <item.icon size={18} class="shrink-0" />
        <span
          class="text-sm whitespace-nowrap overflow-hidden transition-opacity duration-150
                 {isActive ? 'font-semibold' : ''}
                 {expanded ? 'opacity-100 w-auto' : 'opacity-0 w-0'}"
        >{item.label}</span>
      </button>
    {/each}
  </div>

  <!-- Settings -->
  <div class="p-2 border-t border-[var(--color-border)] shrink-0">
    <button
      onclick={onSettings}
      class="w-full flex items-center rounded-lg
             text-[var(--color-muted)] hover:bg-[var(--color-card)] hover:text-[var(--color-text)]
             transition-colors focus-visible:outline-none focus-visible:ring-2
             focus-visible:ring-[var(--color-primary)]
             {expanded ? 'justify-start gap-3 px-2.5 py-2' : 'justify-center p-2.5'}"
      aria-label="Paramètres"
      title={!expanded ? "Paramètres" : undefined}
    >
      <Settings size={18} class="shrink-0" />
      <span
        class="text-sm whitespace-nowrap overflow-hidden
               transition-opacity duration-150
               {expanded ? 'opacity-100 w-auto' : 'opacity-0 w-0'}"
      >Paramètres</span>
    </button>
  </div>
</nav>
