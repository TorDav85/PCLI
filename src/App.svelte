<script lang="ts">
  import { onMount } from "svelte";
  import Sidebar from "./lib/components/Sidebar.svelte";
  import Toast from "./lib/components/Toast.svelte";
  import Modal from "./lib/components/Modal.svelte";
  import Dashboard from "./pages/Dashboard.svelte";
  import { getAppDataDir, createDirAll } from "./lib/api/fs.api";
  import { settingsStore } from "./lib/stores/settings.store";
  import { produitsStore } from "./lib/stores/produits.store";
  import { clientsStore } from "./lib/stores/clients.store";
  import { fournisseursStore } from "./lib/stores/fournisseurs.store";
  import { IS_TAURI } from "./lib/utils/platform";
  import CurrencyWidget from "./lib/components/CurrencyWidget.svelte";
  import QuickAccess from "./lib/components/QuickAccess.svelte";
  import { logger } from "./lib/utils/logger";
  import { isRouteId, type RouteId } from "./lib/navigation";

  // Lazy-load heavy pages only when the user navigates to them
  const loadListes = () => import("./pages/Listes.svelte");
  const loadClients = () => import("./pages/Clients.svelte");
  const loadFournisseurs = () => import("./pages/Fournisseurs.svelte");
  const loadVisualisation = () => import("./pages/Visualisation.svelte");
  const loadIndices = () => import("./pages/Indices.svelte");
  const loadFret = () => import("./pages/Fret.svelte");
  const loadCatalogue = () => import("./pages/Catalogue.svelte");

  let activeRoute = $state<RouteId>("dashboard");
  let settingsModalOpen = $state(false);
  let quickAccessOpen = $state(false);
  let toast: Toast;

  let appReady = $state(false);

  onMount(() => {
    // Global unhandled error handler
    const onUnhandled = (e: PromiseRejectionEvent) => {
      logger.error('[PCLI] Unhandled rejection:', e.reason);
      toast.show('Erreur inattendue — voir la console', 'error');
    };
    window.addEventListener('unhandledrejection', onUnhandled);

    const init = async () => {
      try {
        // Load stores in parallel for faster startup
        await Promise.all([settingsStore.load(), produitsStore.load(), clientsStore.load(), fournisseursStore.load()]);
        // Ensure app data directory exists (Tauri only)
        if (IS_TAURI) {
          const appDataDir = await getAppDataDir();
          await createDirAll(appDataDir).catch(() => {/* non-fatal */});
        }
        appReady = true;
        toast.show('PCLI chargé', 'success');
        // Auto-refresh exchange rates only if older than 24h
        if (settingsStore.tauxAgeHeures() > 24) {
          settingsStore.fetchTaux().then((r) => {
            if (r.ok) toast.show(r.message, 'info');
          });
        }
      } catch (err) {
        logger.error('[PCLI] Startup error:', err);
        toast.show('Erreur au démarrage', 'error');
        appReady = true; // Show the app anyway so the user can see something
      }
    };
    void init();

    return () => window.removeEventListener('unhandledrejection', onUnhandled);
  });

  function showToast(msg: string, type: "success" | "error" | "info" | "warning") {
    toast.show(msg, type);
  }

  let pendingListeId   = $state<string | null>(null);
  let pendingClientId  = $state<string | null>(null);
  let pendingQuery = $state<string | null>(null);

  function navigate(route: string, opts?: { listeId?: string; clientId?: string; query?: string }) {
    if (!isRouteId(route)) return;
    activeRoute      = route;
    pendingListeId   = opts?.listeId  ?? null;
    pendingClientId  = opts?.clientId ?? null;
    pendingQuery = opts?.query ?? null;
  }
</script>

<svelte:window onkeydown={(event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    quickAccessOpen = !quickAccessOpen;
  }
}} />

{#if quickAccessOpen}
  <QuickAccess onNavigate={navigate} onClose={() => quickAccessOpen = false} />
{/if}

{#snippet pageLoading()}
  <div class="flex flex-1 items-center justify-center" role="status" aria-label="Chargement de la page">
    <div class="w-6 h-6 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin"></div>
  </div>
{/snippet}

{#snippet pageError()}
  <div class="flex flex-1 items-center justify-center text-sm text-[var(--color-danger)]" role="alert">
    Impossible de charger cette page. Essayez de la rouvrir.
  </div>
{/snippet}

{#if !appReady}
  <div class="flex h-screen items-center justify-center bg-[var(--color-bg)]">
    <div class="flex flex-col items-center gap-3">
      <div class="w-8 h-8 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin"></div>
      <p class="text-xs text-[var(--color-muted)]">Chargement…</p>
    </div>
  </div>
{:else}
  <div class="flex h-screen overflow-hidden bg-[var(--color-bg)]">
    <Sidebar
      {activeRoute}
      onNavigate={navigate}
      onSettings={() => (settingsModalOpen = true)}
      onQuickAccess={() => quickAccessOpen = true}
    />

    <main class="flex-1 overflow-hidden flex flex-col">
      {#if activeRoute === "dashboard"}
        <Dashboard onNavigate={navigate} onShowToast={showToast} />
      {:else if activeRoute === "catalogue"}
        {#await loadCatalogue()}
          {@render pageLoading()}
        {:then mod}
          <mod.default onNavigate={navigate} initialQuery={pendingQuery} />
        {:catch}
          {@render pageError()}
        {/await}
      {:else if activeRoute === "listes"}
        {#await loadListes()}
          {@render pageLoading()}
        {:then mod}
          <mod.default onShowToast={showToast} onNavigate={navigate} initialListeId={pendingListeId} onOpenSettings={() => (settingsModalOpen = true)} />
        {:catch}
          {@render pageError()}
        {/await}
      {:else if activeRoute === "clients"}
        {#await loadClients()}
          {@render pageLoading()}
        {:then mod}
          <mod.default onShowToast={showToast} onNavigate={navigate} initialClientId={pendingClientId} />
        {:catch}
          {@render pageError()}
        {/await}
      {:else if activeRoute === "fournisseurs"}
        {#await loadFournisseurs()}
          {@render pageLoading()}
        {:then mod}
          <mod.default onShowToast={showToast} onNavigate={navigate} />
        {:catch}
          {@render pageError()}
        {/await}
      {:else if activeRoute === "visualisation"}
        {#await loadVisualisation()}
          <div class="flex flex-1 items-center justify-center">
            <div class="w-6 h-6 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin"></div>
          </div>
        {:then mod}
          <mod.default onShowToast={showToast} onNavigate={navigate} />
        {:catch}
          <div class="flex flex-1 items-center justify-center text-[var(--color-danger)] text-sm">
            Impossible de charger la visualisation 3D.
          </div>
        {/await}
      {:else if activeRoute === "indices"}
        {#await loadIndices()}
          <div class="flex flex-1 items-center justify-center">
            <div class="w-6 h-6 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin"></div>
          </div>
        {:then mod}
          <mod.default onShowToast={showToast} />
        {:catch}
          <div class="flex flex-1 items-center justify-center text-[var(--color-danger)] text-sm">
            Impossible de charger les indices.
          </div>
        {/await}
      {:else if activeRoute === "fret"}
        {#await loadFret()}
          <div class="flex flex-1 items-center justify-center">
            <div class="w-6 h-6 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin"></div>
          </div>
        {:then mod}
          <mod.default onShowToast={showToast} />
        {:catch}
          <div class="flex flex-1 items-center justify-center text-[var(--color-danger)] text-sm">
            Impossible de charger le module fret.
          </div>
        {/await}
      {/if}
    </main>
  </div>
{/if}

<!-- Settings modal -->
<Modal
  open={settingsModalOpen}
  title="Paramètres"
  onClose={() => (settingsModalOpen = false)}
  onConfirm={async () => {
    await settingsStore.save();
    settingsModalOpen = false;
    showToast("Paramètres sauvegardés", "success");
  }}
  confirmLabel="Sauvegarder"
>
  {#snippet children()}
    <div class="flex flex-col gap-4 text-sm">
      <div class="flex flex-col gap-1.5">
        <label for="taux-cny" class="text-xs font-medium text-[var(--color-muted)]">
          Taux CNY (1 EUR = X CNY)
        </label>
        <input
          id="taux-cny"
          type="number"
          step="0.0001"
          min="0.0001"
          value={$settingsStore.taux.CNY}
          oninput={(e) => {
            const v = parseFloat((e.target as HTMLInputElement).value);
            if (!isNaN(v) && v > 0) {
              settingsStore.save({ taux: { ...$settingsStore.taux, CNY: v } });
            }
          }}
          class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)]
                 rounded-lg text-[var(--color-text)] focus:outline-none focus:ring-2
                 focus:ring-[var(--color-primary)]"
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="taux-usd" class="text-xs font-medium text-[var(--color-muted)]">
          Taux USD (1 EUR = X USD)
        </label>
        <input
          id="taux-usd"
          type="number"
          step="0.0001"
          min="0.0001"
          value={$settingsStore.taux.USD}
          oninput={(e) => {
            const v = parseFloat((e.target as HTMLInputElement).value);
            if (!isNaN(v) && v > 0) {
              settingsStore.save({ taux: { ...$settingsStore.taux, USD: v } });
            }
          }}
          class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)]
                 rounded-lg text-[var(--color-text)] focus:outline-none focus:ring-2
                 focus:ring-[var(--color-primary)]"
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="marge-defaut" class="text-xs font-medium text-[var(--color-muted)]">
          Marge par défaut (%)
        </label>
        <input
          id="marge-defaut"
          type="number"
          step="0.5"
          min="0"
          max="99"
          value={$settingsStore.marge_defaut}
          oninput={(e) => {
            const v = parseFloat((e.target as HTMLInputElement).value);
            if (!isNaN(v) && v >= 0) {
              settingsStore.save({ marge_defaut: v });
            }
          }}
          class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)]
                 rounded-lg text-[var(--color-text)] focus:outline-none focus:ring-2
                 focus:ring-[var(--color-primary)]"
        />
      </div>

      <p class="text-xs text-[var(--color-muted)] bg-[var(--color-card)] px-3 py-2 rounded-lg">
        Horodatage taux :
        {new Date($settingsStore.taux_horodatage).toLocaleString("fr-FR")}
        (source : {$settingsStore.taux_source})
      </p>

      <div class="flex flex-col gap-1.5 border-t border-[var(--color-border)] pt-4">
        <label for="massive-api-key" class="text-xs font-medium text-[var(--color-muted)]">
          Clé API Massive.com (Forex)
        </label>
        <input
          id="massive-api-key"
          type="password"
          placeholder="Collez votre clé ici…"
          value={$settingsStore.massive_api_key ?? ''}
          oninput={(e) => {
            settingsStore.save({ massive_api_key: (e.target as HTMLInputElement).value });
          }}
          class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)]
                 rounded-lg text-[var(--color-text)] focus:outline-none focus:ring-2
                 focus:ring-[var(--color-primary)] font-mono text-xs"
        />
        <p class="text-[10px] text-[var(--color-muted2)]">
          massive.com/dashboard/keys — stockée localement, jamais envoyée ailleurs
        </p>
      </div>
    </div>
  {/snippet}
</Modal>

<CurrencyWidget onShowToast={showToast} />
<Toast bind:this={toast} />
