<script lang="ts">
  import {
    List, Users, Package, TrendingUp, Plus, Upload, UserPlus, RefreshCw,
    Clock, AlertTriangle, CheckCircle2, Loader, Factory, BarChart3,
    ArrowRight, Boxes,
  } from "lucide-svelte";
  import TopBar from "../lib/components/TopBar.svelte";
  import AgentStatusPanel from "../lib/components/AgentStatusPanel.svelte";
  import { settingsStore } from "../lib/stores/settings.store";
  import { tauxPerime } from "../lib/services/pricing";
  import {
    dashboardPeriod, volumeMensuel, kpiStats, cbmParListe, statutsProjets, topProduits,
    fournisseursKpi, activiteRecente, alertes,
  } from "../lib/stores/dashboard";
  import { CATEGORIES } from "../lib/stores/fournisseurs.store";

  interface Props {
    onNavigate: (route: string, opts?: { listeId?: string; clientId?: string }) => void;
    onShowToast: (msg: string, type: "success" | "error" | "info" | "warning") => void;
  }
  let { onNavigate, onShowToast }: Props = $props();

  const settings   = $derived($settingsStore);
  const kpi        = $derived($kpiStats);
  const monthly = $derived($volumeMensuel);
  const monthlyMax = $derived(Math.max(1, ...monthly.map(m => m.cbm)));
  const barData    = $derived($cbmParListe);
  const donutData  = $derived($statutsProjets);
  const top5       = $derived($topProduits);
  const fourKpi    = $derived($fournisseursKpi);
  const activity   = $derived($activiteRecente);
  const alerts     = $derived($alertes);

  const tauxAge        = $derived(settingsStore.tauxAgeHeures());
  const tauxPerimeFlag = $derived(tauxPerime(settings.taux_horodatage, 48));
  const tauxBadgeColor = $derived(
    tauxAge < 24 ? "text-[var(--color-success)]" : tauxPerimeFlag ? "text-[var(--color-danger)]" : "text-[var(--color-warning)]"
  );

  let tauxRefreshing = $state(false);

  async function refreshTaux() {
    if (tauxRefreshing) return;
    tauxRefreshing = true;
    const r = await settingsStore.fetchTaux();
    tauxRefreshing = false;
    onShowToast(r.message, r.ok ? "success" : "error");
  }

  function formatTauxAge(h: number): string {
    if (h < 1)  return "< 1h";
    if (h < 24) return `${Math.round(h)}h`;
    return `${Math.round(h / 24)}j`;
  }

  function fmtEur(v: number): string {
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 1_000)     return `${(v / 1_000).toFixed(1)}k`;
    return v.toFixed(0);
  }

  // ── Bar chart ─────────────────────────────────────────────────────────────
  const barMax = $derived(barData.length > 0 ? Math.max(...barData.map(b => b.cbm)) : 1);

  // ── Donut chart ───────────────────────────────────────────────────────────
  const STATUT_COLORS: Record<string, string> = {
    en_cours: '#2563eb', envoye: '#f59e0b', accepte: '#16a34a', annule: '#64748b',
  };
  const STATUT_LABELS: Record<string, string> = {
    en_cours: 'En cours', envoye: 'Envoyé', accepte: 'Accepté', annule: 'Annulé',
  };

  interface DonutSegment { key: string; pct: number; color: string; offset: number; count: number }
  const donutSegments = $derived.by((): DonutSegment[] => {
    const { counts, total } = donutData;
    if (total === 0) return [];
    let accumulated = 0;
    return (['en_cours', 'envoye', 'accepte', 'annule'] as const)
      .filter(k => (counts[k] ?? 0) > 0)
      .map(key => {
        const count = counts[key] ?? 0;
        const pct   = (count / total) * 100;
        const seg: DonutSegment = { key, pct, color: STATUT_COLORS[key], offset: 25 - accumulated, count };
        accumulated += pct;
        return seg;
      });
  });

  // ── Activity type config ──────────────────────────────────────────────────
  const ACTIVITY_CONFIG = {
    liste:        { icon: '📋', color: 'var(--color-primary)',  label: 'Liste' },
    client:       { icon: '👤', color: '#f59e0b',               label: 'Client' },
    fournisseur:  { icon: '🏭', color: 'var(--color-success)',  label: 'Fournisseur' },
  } as const;

  function relativeTime(iso: string): string {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60_000);
    const h = Math.floor(diff / 3_600_000);
    const d = Math.floor(diff / 86_400_000);
    if (m < 1)   return 'À l\'instant';
    if (m < 60)  return `il y a ${m} min`;
    if (h < 24)  return `il y a ${h}h`;
    if (d < 7)   return `il y a ${d}j`;
    return new Date(iso).toLocaleDateString('fr-FR');
  }

  // ── Additions ─────────────────────────────────────────────────────────────
  const top5Max       = $derived(top5.at(0)?.totalEur ?? 1);
  const criticalCount = $derived(alerts.filter(a => a.level === 'critical').length);
  const warningCount  = $derived(alerts.filter(a => a.level === 'warning').length);
  const RANK_COLORS   = ['#f59e0b', '#94a3b8', '#b45309', '#6366f1', '#6b7280'] as const;
</script>

<div class="flex flex-col h-full overflow-hidden">
  <TopBar title="Dashboard" subtitle="Vue d’ensemble des opérations">
    {#snippet actions()}
      <span class="text-xs {tauxBadgeColor} flex items-center gap-1.5">
        <span class="w-1.5 h-1.5 rounded-full {tauxAge < 24 ? 'bg-[var(--color-success)] animate-pulse' : tauxPerimeFlag ? 'bg-[var(--color-danger)]' : 'bg-[var(--color-warning)]'}"></span>
        Taux {formatTauxAge(tauxAge)}
        {#if tauxPerimeFlag}<span class="font-medium">— périmé</span>{/if}
      </span>
      <button
        onclick={refreshTaux}
        disabled={tauxRefreshing}
        title="Rafraîchir les taux de change"
        class="w-7 h-7 flex items-center justify-center rounded-lg
               text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-card)]
               disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >
        {#if tauxRefreshing}
          <Loader size={13} class="animate-spin" />
        {:else}
          <RefreshCw size={13} />
        {/if}
      </button>
    {/snippet}
  </TopBar>

  <div class="flex-1 overflow-auto p-5 flex flex-col gap-5">
    <section class="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <h2 class="text-sm font-semibold text-[var(--color-text)]">Accès rapide</h2>
      <div class="mt-3 flex flex-wrap gap-2">
        {#each [{ route: 'catalogue', label: 'Chercher un produit' }, { route: 'listes', label: 'Listes de prix' }, { route: 'clients', label: 'Clients et projets' }, { route: 'visualisation', label: 'Studio 3D' }, { route: 'fret', label: 'Calculer le fret' }] as action}
          <button onclick={() => onNavigate(action.route)}
            class="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-text)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]">
            {action.label}
          </button>
        {/each}
      </div>
    </section>
    {#if import.meta.env.DEV}<AgentStatusPanel />{/if}

    <!-- ════════════════════════════════════════════════════════════════════
         ROW 1 — 6 KPI cards with colored left accent
         ════════════════════════════════════════════════════════════════════ -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold text-[var(--color-text)]">Indicateurs</h2>
        <p class="text-xs text-[var(--color-muted)]">Fiches modifiées sur la période sélectionnée</p>
      </div>
      <div class="flex gap-1" role="group" aria-label="Période des indicateurs">
        {#each [{ value: '30', label: '30 jours' }, { value: '90', label: '90 jours' }, { value: 'all', label: 'Tout' }] as option}
          <button
            onclick={() => dashboardPeriod.set(option.value === '30' ? '30' : option.value === '90' ? '90' : 'all')}
            aria-pressed={$dashboardPeriod === option.value}
            class="rounded-lg px-3 py-1.5 text-xs border transition-colors"
            style="background:{$dashboardPeriod === option.value ? 'var(--color-primary)' : 'var(--color-card)'};color:{$dashboardPeriod === option.value ? 'white' : 'var(--color-muted)'};border-color:var(--color-border)"
          >{option.label}</button>
        {/each}
      </div>
    </div>
    <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">

      <!-- Listes de prix -->
      <button onclick={() => onNavigate('listes')} class="kpi-card group text-left relative overflow-hidden">
        <div class="kpi-accent" style="background:var(--color-primary)"></div>
        <div class="flex items-center justify-between mb-1.5">
          <span class="kpi-label">Listes</span>
          <div class="kpi-icon bg-[var(--color-primary)]/10 group-hover:bg-[var(--color-primary)] transition-colors">
            <List size={14} class="text-[var(--color-primary)] group-hover:text-white transition-colors" />
          </div>
        </div>
        <p class="text-2xl font-extrabold text-[var(--color-text)] leading-none tabular-nums">{kpi.totalLists}</p>
        <p class="text-[10px] text-[var(--color-muted)] mt-1.5">{kpi.totalProduits} produit{kpi.totalProduits !== 1 ? 's' : ''}</p>
      </button>

      <!-- Fournisseurs -->
      <button onclick={() => onNavigate('fournisseurs')} class="kpi-card group text-left relative overflow-hidden">
        <div class="kpi-accent" style="background:var(--color-success)"></div>
        <div class="flex items-center justify-between mb-1.5">
          <span class="kpi-label">Fournisseurs</span>
          <div class="kpi-icon bg-[var(--color-success)]/10 group-hover:bg-[var(--color-success)] transition-colors">
            <Factory size={14} class="text-[var(--color-success)] group-hover:text-white transition-colors" />
          </div>
        </div>
        <p class="text-2xl font-extrabold text-[var(--color-text)] leading-none tabular-nums">{fourKpi.total}</p>
        <p class="text-[10px] text-[var(--color-muted)] mt-1.5">
          {fourKpi.avecContact} contact{fourKpi.avecContact !== 1 ? 's' : ''}{fourKpi.avgNote != null ? ` · ★ ${fourKpi.avgNote.toFixed(1)}` : ''}
        </p>
      </button>

      <!-- Volume CBM -->
      <button onclick={() => onNavigate('listes')} class="kpi-card group text-left relative overflow-hidden">
        <div class="kpi-accent" style="background:#7c3aed"></div>
        <div class="flex items-center justify-between mb-1.5">
          <span class="kpi-label">Volume</span>
          <div class="kpi-icon bg-[#7c3aed]/10 group-hover:bg-[#7c3aed] transition-colors">
            <Boxes size={14} class="text-[#7c3aed] group-hover:text-white transition-colors" />
          </div>
        </div>
        <p class="text-2xl font-extrabold text-[var(--color-text)] leading-none tabular-nums">{kpi.totalCbm.toFixed(1)}<span class="text-sm font-semibold text-[var(--color-muted)] ml-0.5">m³</span></p>
        <p class="text-[10px] text-[var(--color-muted)] mt-1.5">Volume des fiches sélectionnées</p>
      </button>

      <!-- Valeur PA + Vente -->
      <button onclick={() => onNavigate('listes')} class="kpi-card group text-left relative overflow-hidden">
        <div class="kpi-accent" style="background:#06b6d4"></div>
        <div class="flex items-center justify-between mb-1.5">
          <span class="kpi-label">Valeur achat</span>
          <div class="kpi-icon bg-[#06b6d4]/10 group-hover:bg-[#06b6d4] transition-colors">
            <TrendingUp size={14} class="text-[#06b6d4] group-hover:text-white transition-colors" />
          </div>
        </div>
        <p class="text-2xl font-extrabold text-[var(--color-text)] leading-none tabular-nums">{fmtEur(kpi.totalEur)}<span class="text-sm font-semibold text-[var(--color-muted)] ml-0.5">EUR</span></p>
        {#if kpi.totalVente > 0}
          <p class="text-[10px] mt-1.5 flex items-center gap-1">
            <span class="text-[var(--color-muted)]">Vente</span>
            <span style="color:var(--color-success)" class="font-bold tabular-nums">{fmtEur(kpi.totalVente)} EUR</span>
          </p>
        {:else}
          <p class="text-[10px] text-[var(--color-muted)] mt-1.5">Aucune vente configurée</p>
        {/if}
      </button>

      <!-- Marge moyenne -->
      <button onclick={() => onNavigate('listes')} class="kpi-card group text-left relative overflow-hidden">
        <div class="kpi-accent" style="background:#f59e0b"></div>
        <div class="flex items-center justify-between mb-1.5">
          <span class="kpi-label">Marge moy.</span>
          <div class="kpi-icon bg-[#f59e0b]/10 group-hover:bg-[#f59e0b] transition-colors">
            <BarChart3 size={14} class="text-[#f59e0b] group-hover:text-white transition-colors" />
          </div>
        </div>
        {#if kpi.avgMarge != null}
          <p class="text-2xl font-extrabold leading-none tabular-nums"
            style="color: {kpi.avgMarge >= 30 ? 'var(--color-success)' : kpi.avgMarge >= 15 ? '#f59e0b' : 'var(--color-danger)'}">
            {kpi.avgMarge.toFixed(1)}<span class="text-sm">%</span>
          </p>
          <p class="text-[10px] text-[var(--color-muted)] mt-1.5">sur produits configurés</p>
        {:else}
          <p class="text-2xl font-extrabold text-[var(--color-muted)] leading-none">—</p>
          <span class="text-[10px] text-[var(--color-primary)] mt-1.5 flex items-center gap-0.5">
            Configurer <ArrowRight size={8} />
          </span>
        {/if}
      </button>

      <!-- Clients -->
      <button onclick={() => onNavigate('clients')} class="kpi-card group text-left relative overflow-hidden">
        <div class="kpi-accent" style="background:#ec4899"></div>
        <div class="flex items-center justify-between mb-1.5">
          <span class="kpi-label">Clients</span>
          <div class="kpi-icon bg-[#ec4899]/10 group-hover:bg-[#ec4899] transition-colors">
            <Users size={14} class="text-[#ec4899] group-hover:text-white transition-colors" />
          </div>
        </div>
        <p class="text-2xl font-extrabold text-[var(--color-text)] leading-none tabular-nums">{kpi.totalClients}</p>
        <p class="text-[10px] mt-1.5"
          style="color: {kpi.projetsEnCours > 0 ? '#f59e0b' : 'var(--color-muted)'}">
          {kpi.projetsEnCours} projet{kpi.projetsEnCours !== 1 ? 's' : ''} actif{kpi.projetsEnCours !== 1 ? 's' : ''}
        </p>
      </button>
    </div>

    <section class="dash-panel">
      <h2 class="dash-title">Volume par mois de modification</h2>
      <p class="text-xs text-[var(--color-muted)] mt-1">Volume actuel des listes sélectionnées, regroupé sur les six derniers mois.</p>
      <div class="grid grid-cols-6 gap-3 mt-4">
        {#each monthly as month}
          <div class="flex flex-col items-center gap-1 min-w-0">
            <span class="text-xs tabular-nums text-[var(--color-text)]">{month.cbm.toFixed(1)} m³</span>
            <div class="h-20 w-full max-w-16 rounded-md bg-[var(--color-bg)] flex items-end overflow-hidden">
              <div class="w-full rounded-md" style="height:{month.cbm / monthlyMax * 100}%;background:var(--color-primary)"></div>
            </div>
            <span class="text-[10px] text-[var(--color-muted)]">{month.month}</span>
          </div>
        {/each}
      </div>
    </section>

    <!-- ════════════════════════════════════════════════════════════════════
         ROW 2 — CBM HTML bars (2/3) + Statuts projets (1/3)
         ════════════════════════════════════════════════════════════════════ -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">

      <!-- CBM par liste — HTML rows -->
      <div class="lg:col-span-2 dash-panel">
        <div class="flex items-center justify-between mb-4">
          <h2 class="dash-title">CBM par liste de prix · toutes périodes</h2>
          {#if barData.length > 0}
            <span class="text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-[var(--color-bg)] text-[var(--color-muted)]">
              {barData.reduce((s, b) => s + b.cbm, 0).toFixed(1)} m³ total
            </span>
          {/if}
        </div>
        {#if barData.length === 0}
          <div class="flex flex-col items-center justify-center py-10 gap-3">
            <div class="w-12 h-12 rounded-xl bg-[var(--color-bg)] flex items-center justify-center">
              <Package size={22} class="text-[var(--color-border)]" />
            </div>
            <p class="text-xs text-[var(--color-muted)] italic">Aucune liste avec CBM renseigné</p>
          </div>
        {:else}
          <div class="flex flex-col gap-0.5">
            {#each barData as bar, i}
              {@const pct     = (bar.cbm / barMax) * 100}
              {@const opacity = Math.max(0.5, 1 - i * 0.08)}
              <button
                onclick={() => onNavigate('listes', { listeId: bar.id })}
                class="w-full flex items-center gap-3 px-2 py-1.5 rounded-lg
                       hover:bg-[var(--color-bg)] transition-all group text-left"
              >
                <span class="text-[10px] font-bold tabular-nums text-[var(--color-muted)] w-5 shrink-0 text-right">
                  {i + 1}
                </span>
                <span class="text-[11px] text-[var(--color-text)] group-hover:text-[var(--color-primary)]
                             transition-colors w-28 shrink-0 truncate font-medium">
                  {bar.titre}
                </span>
                <div class="flex-1 h-4 rounded-md bg-[var(--color-bg)] relative overflow-hidden">
                  <div
                    class="absolute inset-y-0 left-0 rounded-md transition-all duration-500 group-hover:brightness-110"
                    style="width:{pct}%;background:var(--color-primary);opacity:{opacity}"
                  ></div>
                  {#if pct > 15}
                    <span class="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] text-white font-semibold"
                      style="opacity:{opacity + 0.15}">
                      {bar.count}p
                    </span>
                  {/if}
                </div>
                {#if bar.conteneurCode}
                  <span
                    class="text-[9px] font-bold px-1.5 py-0.5 rounded-md shrink-0 font-mono leading-none"
                    style="background:color-mix(in srgb,var(--color-primary) 12%,transparent);
                           color:{bar.surpoids ? 'var(--color-warning)' : 'var(--color-primary)'}"
                    title="{bar.fillPct}% rempli{bar.surpoids ? ' — surpoids' : ''}"
                  >
                    {bar.conteneurCode}
                  </span>
                {/if}
                <span class="text-[10px] font-mono tabular-nums text-[var(--color-muted)] shrink-0 w-14 text-right">
                  {bar.cbm.toFixed(2)} m³
                </span>
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Statuts projets (donut) -->
      <div class="dash-panel">
        <h2 class="dash-title mb-4">Statuts projets · toutes périodes</h2>
        {#if donutData.total === 0}
          <div class="flex flex-col gap-1 py-1">
            <button
              onclick={() => onNavigate('listes')}
              class="flex items-center justify-between hover:bg-[var(--color-bg)] rounded-lg px-2 py-1.5 transition-colors group"
            >
              <div class="flex items-center gap-2">
                <span class="text-base leading-none">📋</span>
                <div class="text-left">
                  <p class="text-xs font-medium text-[var(--color-text)]">{kpi.totalLists} liste{kpi.totalLists !== 1 ? 's' : ''}</p>
                  <p class="text-[10px] text-[var(--color-muted)]">{kpi.totalProduits} produit{kpi.totalProduits !== 1 ? 's' : ''}</p>
                </div>
              </div>
              <ArrowRight size={11} class="text-[var(--color-muted)] group-hover:text-[var(--color-primary)] transition-colors" />
            </button>
            <button
              onclick={() => onNavigate('clients')}
              class="flex items-center justify-between hover:bg-[var(--color-bg)] rounded-lg px-2 py-1.5 transition-colors group"
            >
              <div class="flex items-center gap-2">
                <span class="text-base leading-none">👤</span>
                <div class="text-left">
                  <p class="text-xs font-medium text-[var(--color-text)]">{kpi.totalClients} client{kpi.totalClients !== 1 ? 's' : ''}</p>
                  <p class="text-[10px] text-[var(--color-muted)]">aucun projet encore</p>
                </div>
              </div>
              <ArrowRight size={11} class="text-[var(--color-muted)] group-hover:text-[var(--color-primary)] transition-colors" />
            </button>
            <button
              onclick={() => onNavigate('fournisseurs')}
              class="flex items-center justify-between hover:bg-[var(--color-bg)] rounded-lg px-2 py-1.5 transition-colors group"
            >
              <div class="flex items-center gap-2">
                <span class="text-base leading-none">🏭</span>
                <div class="text-left">
                  <p class="text-xs font-medium text-[var(--color-text)]">{fourKpi.total} fournisseur{fourKpi.total !== 1 ? 's' : ''}</p>
                  <p class="text-[10px] text-[var(--color-muted)]">{fourKpi.avecContact} avec contact</p>
                </div>
              </div>
              <ArrowRight size={11} class="text-[var(--color-muted)] group-hover:text-[var(--color-primary)] transition-colors" />
            </button>
            <p class="text-[9px] text-[var(--color-muted)] italic text-center px-2 pt-1 leading-snug">
              Ajoutez des projets dans les fiches client pour voir la répartition
            </p>
          </div>
        {:else}
          <div class="flex flex-col items-center gap-4">
            <svg viewBox="0 0 42 42" class="w-36 h-36" role="img" aria-label="Répartition des statuts">
              <circle cx="21" cy="21" r="15.9154943" fill="none"
                stroke="var(--color-border)" stroke-width="3.5" opacity="0.4" />
              {#each donutSegments as seg}
                <circle cx="21" cy="21" r="15.9154943" fill="none"
                  stroke={seg.color} stroke-width="3.5" stroke-linecap="round"
                  stroke-dasharray="{seg.pct} {100 - seg.pct}"
                  stroke-dashoffset={seg.offset} />
              {/each}
              <text x="21" y="19" text-anchor="middle" font-size="8" font-weight="800"
                fill="var(--color-text)" font-family="system-ui">{donutData.total}</text>
              <text x="21" y="25.5" text-anchor="middle" font-size="3.2"
                fill="var(--color-muted)" font-family="system-ui">projets</text>
            </svg>
            <div class="flex flex-col gap-2.5 w-full">
              {#each donutSegments as seg}
                <div class="flex items-center gap-2.5">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:{seg.color}"></span>
                  <span class="text-[11px] text-[var(--color-text)] flex-1 font-medium">{STATUT_LABELS[seg.key]}</span>
                  <span class="text-[10px] text-[var(--color-muted)] tabular-nums">
                    {((seg.count / donutData.total) * 100).toFixed(0)}%
                  </span>
                  <span class="text-xs font-bold tabular-nums text-[var(--color-text)] w-5 text-right">{seg.count}</span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </div>

    <!-- ════════════════════════════════════════════════════════════════════
         ROW 3 — Top 5 produits ranked (2/3) + Alertes + Top fournisseurs (1/3)
         ════════════════════════════════════════════════════════════════════ -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">

      <!-- Top 5 produits — ranked visual list -->
      <div class="lg:col-span-2 dash-panel">
        <div class="flex items-center justify-between mb-4">
          <h2 class="dash-title">Top 5 produits — valeur PA</h2>
          <button
            onclick={() => onNavigate('listes')}
            class="text-[10px] text-[var(--color-primary)] hover:underline flex items-center gap-0.5 font-medium"
          >Voir listes <ArrowRight size={10} /></button>
        </div>
        {#if top5.length === 0}
          <div class="flex flex-col items-center justify-center py-10 gap-3">
            <div class="w-12 h-12 rounded-xl bg-[var(--color-bg)] flex items-center justify-center">
              <Package size={22} class="text-[var(--color-border)]" />
            </div>
            <p class="text-xs text-[var(--color-muted)] italic">Aucun produit valorisé</p>
          </div>
        {:else}
          <div class="flex flex-col gap-0.5">
            {#each top5 as p, i}
              {@const rankColor = RANK_COLORS[i]}
              {@const barPct    = (p.totalEur / top5Max) * 100}
              {@const medal     = i === 0 ? '\uD83E\uDD47' : i === 1 ? '\uD83E\uDD48' : i === 2 ? '\uD83E\uDD49' : ''}
              <button
                onclick={() => onNavigate('listes', { listeId: p.listeId })}
                class="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-left
                       hover:bg-[var(--color-bg)] transition-all group"
              >
                <!-- Rank badge -->
                <div
                  class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                  style="background:color-mix(in srgb,{rankColor} 15%,transparent);color:{rankColor}"
                >
                  {#if medal}
                    <span class="text-sm leading-none">{medal}</span>
                  {:else}
                    <span class="text-[10px] font-bold">{i + 1}</span>
                  {/if}
                </div>
                <!-- Info + mini bar -->
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2 mb-0.5">
                    <span class="text-[11px] font-mono font-semibold text-[var(--color-primary)] shrink-0">
                      {p.ref || '—'}
                    </span>
                    <span class="text-[10px] text-[var(--color-muted)] truncate hidden lg:block">
                      {p.listeTitre}
                    </span>
                  </div>
                  <p class="text-[10px] text-[var(--color-muted)] truncate leading-snug">{p.description || '—'}</p>
                  <!-- Mini progress bar -->
                  <div class="h-[3px] rounded-full mt-1.5" style="background:color-mix(in srgb,{rankColor} 12%,transparent)">
                    <div
                      class="h-[3px] rounded-full transition-all duration-500"
                      style="width:{barPct}%;background:{rankColor}"
                    ></div>
                  </div>
                </div>
                <!-- Stats -->
                <div class="shrink-0 text-right">
                  <p class="text-sm font-bold tabular-nums leading-none" style="color:{rankColor}">
                    {p.totalEur.toFixed(0)} €
                  </p>
                  <p class="text-[10px] text-[var(--color-muted)] mt-0.5">
                    {p.qte} u{p.cbm > 0 ? ` · ${p.cbm.toFixed(1)} m³` : ''}
                  </p>
                  {#if p.marge > 0}
                    <span class="text-[9px] font-semibold"
                      style="color:{p.marge >= 30 ? 'var(--color-success)' : p.marge >= 15 ? '#f59e0b' : 'var(--color-danger)'}">
                      {p.marge.toFixed(0)}%
                    </span>
                  {/if}
                </div>
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Colonne droite : Alertes + Top fournisseurs par catégorie -->
      <div class="flex flex-col gap-5">

        <!-- Alertes avec badges de comptage -->
        <div class="dash-panel">
          <div class="flex items-center gap-2 mb-3">
            <h2 class="dash-title flex-1">Alertes</h2>
            {#if criticalCount > 0}
              <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                style="background:color-mix(in srgb,var(--color-danger) 15%,transparent);color:var(--color-danger)">
                {criticalCount} critique{criticalCount > 1 ? 's' : ''}
              </span>
            {/if}
            {#if warningCount > 0}
              <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                style="background:color-mix(in srgb,#f59e0b 15%,transparent);color:#f59e0b">
                {warningCount}
              </span>
            {/if}
          </div>
          <div class="flex flex-col gap-1.5">
            {#each alerts as alert}
              {@const isOk       = alert.level === 'ok'}
              {@const isCritical = alert.level === 'critical'}
              {@const color      = isOk ? 'var(--color-success)' : isCritical ? 'var(--color-danger)' : '#f59e0b'}
              {#if alert.route}
                <button
                  onclick={() => onNavigate(alert.route!)}
                  class="flex items-start gap-2 text-xs px-2.5 py-2 rounded-lg text-left w-full
                         hover:opacity-80 transition-opacity"
                  style="background:color-mix(in srgb,{color} 10%,transparent);color:{color}"
                >
                  {#if isOk}
                    <CheckCircle2 size={12} class="shrink-0 mt-0.5" />
                  {:else}
                    <AlertTriangle size={12} class="shrink-0 mt-0.5" />
                  {/if}
                  <span class="flex-1">{alert.message}</span>
                  <ArrowRight size={10} class="shrink-0 mt-0.5 opacity-60" />
                </button>
              {:else}
                <div
                  class="flex items-start gap-2 text-xs px-2.5 py-2 rounded-lg"
                  style="background:color-mix(in srgb,{color} 10%,transparent);color:{color}"
                >
                  <CheckCircle2 size={12} class="shrink-0 mt-0.5" />
                  <span>{alert.message}</span>
                </div>
              {/if}
            {/each}
          </div>
        </div>

        <!-- Top fournisseurs par catégorie -->
        {#if fourKpi.topCategories.length > 0}
          <div class="dash-panel">
            <div class="flex items-center justify-between mb-3">
              <h2 class="dash-title">Fournisseurs / catégorie</h2>
              <button
                onclick={() => onNavigate('fournisseurs')}
                class="text-[10px] text-[var(--color-primary)] hover:underline flex items-center gap-0.5"
              >Voir tout <ArrowRight size={10} /></button>
            </div>
            <div class="space-y-2">
              {#each fourKpi.topCategories as [cat, count]}
                {@const catInfo = CATEGORIES[cat as keyof typeof CATEGORIES]}
                <div class="flex items-center gap-2">
                  <span class="text-sm w-5 text-center">{catInfo?.emoji ?? '📦'}</span>
                  <div class="flex-1 min-w-0">
                    <p class="text-[11px] text-[var(--color-text)] truncate">{catInfo?.label ?? cat}</p>
                    <div class="h-1 rounded-full mt-0.5 bg-[var(--color-bg)]">
                      <div
                        class="h-1 rounded-full"
                        style="width:{Math.round((count / fourKpi.total) * 100)}%;background-color:{catInfo?.color ?? 'var(--color-primary)'}"
                      ></div>
                    </div>
                  </div>
                  <span class="text-xs font-semibold tabular-nums text-[var(--color-text)] shrink-0">{count}</span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </div>

    <!-- ════════════════════════════════════════════════════════════════════
         ROW 4 — Activité récente avec accent gauche (2/3) + Actions (1/3)
         ════════════════════════════════════════════════════════════════════ -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">

      <!-- Activité récente -->
      <div class="lg:col-span-2 dash-panel">
        <h2 class="dash-title mb-4">Activité récente</h2>
        {#if activity.length === 0}
          <p class="text-xs text-[var(--color-muted)] italic py-4 text-center">Aucune activité</p>
        {:else}
          <div class="flex flex-col gap-0.5">
            {#each activity as item}
              {@const cfg = ACTIVITY_CONFIG[item.type]}
              <button
                onclick={() => onNavigate(item.route, item.opts)}
                class="w-full flex items-center gap-3 py-2 pl-3.5 pr-2.5 rounded-lg text-left
                       hover:bg-[var(--color-bg)] transition-colors group relative overflow-hidden"
              >
                <!-- Left border accent -->
                <div class="absolute left-0 top-2 bottom-2 w-[2px] rounded-r-full"
                  style="background:{cfg.color}"></div>
                <!-- Icon badge -->
                <div
                  class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-sm"
                  style="background:color-mix(in srgb,{cfg.color} 12%,transparent)"
                >
                  {cfg.icon}
                </div>
                <div class="flex-1 min-w-0">
                  <p class="text-xs font-medium text-[var(--color-text)] truncate
                             group-hover:text-[var(--color-primary)] transition-colors">{item.label}</p>
                  <p class="text-[10px] text-[var(--color-muted)]">{item.sub}</p>
                </div>
                <div class="shrink-0 text-right">
                  <span
                    class="text-[9px] px-1.5 py-0.5 rounded-full font-medium"
                    style="background:color-mix(in srgb,{cfg.color} 12%,transparent);color:{cfg.color}"
                  >{cfg.label}</span>
                  <p class="text-[10px] text-[var(--color-muted)] mt-0.5">{relativeTime(item.date)}</p>
                </div>
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Actions rapides + Taux de change -->
      <div class="flex flex-col gap-5">
        <div class="dash-panel">
          <h2 class="dash-title mb-3">Actions rapides</h2>
          <div class="grid grid-cols-2 gap-2">
            <button onclick={() => onNavigate('listes')} class="quick-action-btn group">
              <div class="quick-action-icon bg-[var(--color-primary)]/10 text-[var(--color-primary)]
                          group-hover:bg-[var(--color-primary)] group-hover:text-white">
                <Plus size={16} />
              </div>
              <span class="text-[10px] font-medium text-center leading-tight text-[var(--color-text)]">Nouvelle<br>liste</span>
            </button>
            <button onclick={() => onNavigate('fournisseurs')} class="quick-action-btn group">
              <div class="quick-action-icon bg-[var(--color-success)]/10 text-[var(--color-success)]
                          group-hover:bg-[var(--color-success)] group-hover:text-white">
                <Factory size={16} />
              </div>
              <span class="text-[10px] font-medium text-center leading-tight text-[var(--color-text)]">Nouveau<br>fournisseur</span>
            </button>
            <button onclick={() => onNavigate('listes')} class="quick-action-btn group">
              <div class="quick-action-icon bg-[#7c3aed]/10 text-[#7c3aed]
                          group-hover:bg-[#7c3aed] group-hover:text-white">
                <Upload size={16} />
              </div>
              <span class="text-[10px] font-medium text-center leading-tight text-[var(--color-text)]">Importer<br>Excel</span>
            </button>
            <button onclick={() => onNavigate('clients')} class="quick-action-btn group">
              <div class="quick-action-icon bg-[#ec4899]/10 text-[#ec4899]
                          group-hover:bg-[#ec4899] group-hover:text-white">
                <UserPlus size={16} />
              </div>
              <span class="text-[10px] font-medium text-center leading-tight text-[var(--color-text)]">Nouveau<br>client</span>
            </button>
          </div>
        </div>

        <!-- Taux de change compact -->
        <div class="dash-panel">
          <div class="flex items-center justify-between mb-3">
            <h2 class="dash-title">Taux de change</h2>
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] {tauxBadgeColor} flex items-center gap-1">
                <Clock size={9} /> {formatTauxAge(tauxAge)}
              </span>
              <button
                onclick={refreshTaux}
                disabled={tauxRefreshing}
                class="w-5 h-5 flex items-center justify-center rounded text-[var(--color-muted)]
                       hover:text-[var(--color-text)] disabled:opacity-40 transition-colors"
              >
                {#if tauxRefreshing}
                  <Loader size={10} class="animate-spin" />
                {:else}
                  <RefreshCw size={10} />
                {/if}
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between px-3 py-2.5 rounded-lg"
              style="background:color-mix(in srgb,var(--color-success) 6%,transparent);border:1px solid color-mix(in srgb,var(--color-success) 15%,transparent)">
              <span class="text-[10px] text-[var(--color-muted)] font-medium">1 EUR =</span>
              <span class="font-mono font-bold text-sm text-[var(--color-text)] tabular-nums">{settings.taux.CNY.toFixed(4)}</span>
              <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-md"
                style="background:color-mix(in srgb,var(--color-success) 15%,transparent);color:var(--color-success)">CNY</span>
            </div>
            <div class="flex items-center justify-between px-3 py-2.5 rounded-lg"
              style="background:color-mix(in srgb,#f59e0b 6%,transparent);border:1px solid color-mix(in srgb,#f59e0b 15%,transparent)">
              <span class="text-[10px] text-[var(--color-muted)] font-medium">1 EUR =</span>
              <span class="font-mono font-bold text-sm text-[var(--color-text)] tabular-nums">{settings.taux.USD.toFixed(4)}</span>
              <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-md"
                style="background:color-mix(in srgb,#f59e0b 15%,transparent);color:#f59e0b">USD</span>
            </div>
            <!-- Cross-rate CNY/USD -->
            <div class="flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--color-bg)]">
              <span class="text-[10px] text-[var(--color-muted)] font-medium">1 USD =</span>
              <span class="font-mono font-semibold text-xs text-[var(--color-muted)] tabular-nums">{(settings.taux.CNY / settings.taux.USD).toFixed(4)}</span>
              <span class="text-[9px] font-medium px-1.5 py-0.5 rounded-md bg-[var(--color-card)] text-[var(--color-muted)]">CNY</span>
            </div>
          </div>

          {#if tauxPerimeFlag}
            <div class="flex items-center gap-1.5 mt-2.5 px-2.5 py-2 rounded-lg text-xs font-medium"
              style="background:color-mix(in srgb,var(--color-danger) 10%,transparent);color:var(--color-danger)">
              <AlertTriangle size={11} />
              Taux périmé — cliquez pour rafraichir
            </div>
          {/if}

          <p class="text-[9px] text-[var(--color-muted)] mt-2.5 text-right opacity-60">
            {new Date(settings.taux_horodatage).toLocaleString('fr-FR')} · {settings.taux_source}
          </p>
        </div>
      </div>
    </div>

  </div>
</div>

<style>
  /* ── Dashboard panels ─────────────────────────────────────────────────── */
  .dash-panel {
    background:    var(--color-card);
    border:        1px solid var(--color-border);
    border-radius: 0.75rem;
    padding:       1rem;
    transition:    border-color 0.2s, box-shadow 0.2s;
  }
  .dash-panel:hover {
    border-color: color-mix(in srgb, var(--color-border) 60%, var(--color-primary));
  }

  /* ── KPI cards ────────────────────────────────────────────────────────── */
  :global(.kpi-card) {
    background:      var(--color-card);
    border:          1px solid var(--color-border);
    border-radius:   0.75rem;
    padding:         0.875rem 1rem 0.875rem 1.125rem;
    display:         flex;
    flex-direction:  column;
    cursor:          default;
    transition:      border-color 0.2s, box-shadow 0.2s, transform 0.15s;
    position:        relative;
    overflow:        hidden;
  }
  :global(button.kpi-card) {
    cursor: pointer;
  }
  :global(button.kpi-card:hover) {
    border-color: color-mix(in srgb, var(--color-primary) 40%, transparent);
    box-shadow:   0 4px 16px color-mix(in srgb, var(--color-primary) 10%, transparent);
    transform:    translateY(-1px);
  }
  :global(button.kpi-card:active) {
    transform: translateY(0);
  }
  :global(.kpi-accent) {
    position:      absolute;
    left:          0;
    top:           0;
    bottom:        0;
    width:         3px;
    border-radius: 0 2px 2px 0;
    opacity:       0.6;
    transition:    opacity 0.2s;
  }
  :global(button.kpi-card:hover .kpi-accent) {
    opacity: 1;
  }
  :global(.kpi-label) {
    font-size:      0.5625rem;
    font-weight:    600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color:          var(--color-muted);
  }
  :global(.kpi-icon) {
    width:           1.625rem;
    height:          1.625rem;
    border-radius:   0.5rem;
    display:         flex;
    align-items:     center;
    justify-content: center;
    transition:      all 0.2s;
  }

  /* ── Section / panel titles ───────────────────────────────────────────── */
  :global(.section-title) {
    font-size:      0.625rem;
    font-weight:    600;
    text-transform: uppercase;
    letter-spacing: 0.075em;
    color:          var(--color-muted);
  }
  .dash-title {
    font-size:      0.6875rem;
    font-weight:    700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color:          var(--color-muted);
  }

  /* ── Table headers ────────────────────────────────────────────────────── */
  :global(.th-left) {
    text-align:     left;
    padding-bottom: 0.5rem;
    font-weight:    600;
    color:          var(--color-muted);
    padding-right:  0.5rem;
  }
  :global(.th-right) {
    text-align:     right;
    padding-bottom: 0.5rem;
    font-weight:    600;
    color:          var(--color-muted);
    padding-right:  0.5rem;
  }

  /* ── Quick action buttons ─────────────────────────────────────────────── */
  :global(.quick-action-btn) {
    display:        flex;
    flex-direction: column;
    align-items:    center;
    gap:            0.375rem;
    padding:        0.75rem 0.5rem;
    background:     var(--color-bg);
    border:         1px solid var(--color-border);
    border-radius:  0.75rem;
    color:          var(--color-text);
    transition:     all 0.15s;
    cursor:         pointer;
  }
  :global(.quick-action-btn:hover) {
    transform:    translateY(-1px);
    border-color: color-mix(in srgb, var(--color-primary) 40%, transparent);
    box-shadow:   0 2px 8px color-mix(in srgb, var(--color-primary) 8%, transparent);
  }
  :global(.quick-action-btn:active) {
    transform: translateY(0);
  }
  :global(.quick-action-icon) {
    width:           2rem;
    height:          2rem;
    border-radius:   0.5rem;
    display:         flex;
    align-items:     center;
    justify-content: center;
    transition:      all 0.15s;
  }
</style>
