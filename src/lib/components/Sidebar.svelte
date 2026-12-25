<script lang="ts">
  import { onMount } from 'svelte';
  import { LayoutDashboard, Library, List, Users, Box, TrendingUp, Ship, Factory, Settings,
    PanelLeftClose, PanelLeftOpen, Search } from 'lucide-svelte';
  import type { RouteId } from '../navigation';

  interface Props {
    activeRoute: RouteId;
    onNavigate: (route: RouteId) => void;
    onSettings: () => void;
    onQuickAccess: () => void;
  }
  let { activeRoute, onNavigate, onSettings, onQuickAccess }: Props = $props();
  let expanded = $state(true);
  const sections = [
    { label: 'Gestion', items: [
      { id: 'dashboard', label: 'Vue d’ensemble', icon: LayoutDashboard },
      { id: 'catalogue', label: 'Catalogue', icon: Library },
      { id: 'listes', label: 'Listes de prix', icon: List },
      { id: 'clients', label: 'Clients', icon: Users },
      { id: 'fournisseurs', label: 'Fournisseurs', icon: Factory },
    ] },
    { label: 'Outils', items: [
      { id: 'visualisation', label: 'Visualisation 3D', icon: Box },
      { id: 'fret', label: 'Fret', icon: Ship },
      { id: 'indices', label: 'Indices', icon: TrendingUp },
    ] },
  ] satisfies { label: string; items: { id: RouteId; label: string; icon: typeof LayoutDashboard }[] }[];

  onMount(() => {
    try {
      const saved = localStorage.getItem('pcli-sidebar-expanded');
      expanded = saved === null ? window.innerWidth >= 900 : saved === 'true';
    } catch { expanded = window.innerWidth >= 900; }
  });
  function toggle() {
    expanded = !expanded;
    try { localStorage.setItem('pcli-sidebar-expanded', String(expanded)); } catch { /* Préférence facultative. */ }
  }
</script>

<nav aria-label="Navigation principale"
  class="sticky top-0 flex h-screen shrink-0 flex-col overflow-hidden border-r border-[var(--color-border)] bg-[var(--color-surface)] transition-[width] duration-200"
  class:w-52={expanded} class:w-14={!expanded}>
  <div class="flex h-14 shrink-0 items-center gap-2 border-b border-[var(--color-border)] px-3" class:justify-center={!expanded}>
    <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary)] text-xs font-bold text-white" aria-hidden="true">PC</span>
    {#if expanded}<span class="flex-1 text-sm font-bold text-[var(--color-text)]">PCLI</span>{/if}
    {#if expanded}
      <button onclick={toggle} class="rounded p-1 text-[var(--color-muted)] hover:bg-[var(--color-card)]" aria-label="Réduire le menu" title="Réduire le menu"><PanelLeftClose size={16} /></button>
    {/if}
  </div>
  {#if !expanded}
    <button onclick={toggle} class="mx-auto mt-2 rounded p-2 text-[var(--color-muted)] hover:bg-[var(--color-card)]" aria-label="Développer le menu" title="Développer le menu"><PanelLeftOpen size={17} /></button>
  {/if}
  <div class="px-2 pt-2">
    <button onclick={onQuickAccess} aria-label="Accès rapide, Ctrl K" title="Accès rapide · Ctrl K"
      class="flex w-full items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] py-2 text-[var(--color-muted)]"
      class:justify-center={!expanded} class:gap-2={expanded} class:px-2={expanded}>
      <Search size={16} class="shrink-0" />
      {#if expanded}<span class="flex-1 text-left text-xs">Recherche rapide</span><kbd class="text-[10px]">Ctrl K</kbd>{/if}
    </button>
  </div>
  <div class="flex-1 overflow-y-auto p-2">
    {#each sections as section}
      <div class="mb-3">
        {#if expanded}<p class="px-2 py-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">{section.label}</p>{/if}
        <div class="space-y-1">
          {#each section.items as item (item.id)}
            <button onclick={() => onNavigate(item.id)} aria-label={item.label} aria-current={activeRoute === item.id ? 'page' : undefined}
              title={expanded ? undefined : item.label}
              class="flex w-full items-center rounded-lg border-l-2 py-2.5 transition-colors"
              class:justify-center={!expanded} class:gap-3={expanded} class:px-2={expanded}
              style:background={activeRoute === item.id ? 'var(--color-card)' : 'transparent'}
              style:color={activeRoute === item.id ? 'var(--color-primary)' : 'var(--color-muted)'}
              style:border-color={activeRoute === item.id ? 'var(--color-primary)' : 'transparent'}>
              <item.icon size={18} class="shrink-0" />
              {#if expanded}<span class="whitespace-nowrap text-sm" class:font-semibold={activeRoute === item.id}>{item.label}</span>{/if}
            </button>
          {/each}
        </div>
      </div>
    {/each}
  </div>
  <div class="border-t border-[var(--color-border)] p-2">
    <button onclick={onSettings} aria-label="Paramètres" title={expanded ? undefined : 'Paramètres'}
      class="flex w-full items-center rounded-lg py-2.5 text-[var(--color-muted)] hover:bg-[var(--color-card)]"
      class:justify-center={!expanded} class:gap-3={expanded} class:px-2={expanded}>
      <Settings size={18} class="shrink-0" />{#if expanded}<span class="text-sm">Paramètres</span>{/if}
    </button>
  </div>
</nav>
