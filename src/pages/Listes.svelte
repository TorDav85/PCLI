<script lang="ts">
  import { Plus, Upload, Download, ChevronDown, FileText, FileSpreadsheet, TrendingUp, Package, RotateCcw, Ship, Undo2, UserPlus, UserMinus, Users, Send, X, Columns2 } from "lucide-svelte";
  import TopBar from "../lib/components/TopBar.svelte";
  import FretPanel from "../lib/components/FretPanel.svelte";
  import EmptyState from "../lib/components/EmptyState.svelte";
  import NouvelleListeModal from "../lib/components/NouvelleListeModal.svelte";
  import ImportModal from "../lib/components/ImportModal.svelte";
  import Modal from "../lib/components/Modal.svelte";
  import ListeSidebar from "../lib/components/ListeSidebar.svelte";
  import ProduitTable from "../lib/components/ProduitTable.svelte";
  import ComparaisonListes from "../lib/components/ComparaisonListes.svelte";
  import { produitsStore, undoDepth } from "../lib/stores/produits.store";
  import type { ListeTemplate } from "../lib/stores/produits.store";
  import { clientsStore } from "../lib/stores/clients.store";
  import { settingsStore } from "../lib/stores/settings.store";
  import { convertirEnEur, prixCibleDepuisMargeVente } from "../lib/services/pricing";
  import { conteneurOptimal } from "../lib/services/logistique";
  import type { ResultatConteneur } from "../lib/services/logistique";
  import { saveExcelFile, writeListeExcel } from "../lib/services/excel";
  import { printDocument, buildListePrixHTML, buildBonCommandeHTML, type PrintProduitRow } from "../lib/services/print";
  import { AlertTriangle } from "lucide-svelte";

  interface Props {
    onShowToast: (msg: string, type: "success" | "error" | "info" | "warning") => void;
    onNavigate?: (route: string, opts?: { listeId?: string; clientId?: string }) => void;
    initialListeId?: string | null;
    onOpenSettings?: () => void;
  }

  let { onShowToast, onNavigate, initialListeId = null, onOpenSettings }: Props = $props();

  let selectedListeId = $state<string | null>(null);
  let showNouvelleModal = $state(false);
  let showImportModal = $state(false);
  let showFret = $state(false);
  let showComparaison = $state(false);

  // ── Export state ─────────────────────────────────────────
  let showExportMenu   = $state(false);
  let exportingExcel   = $state(false);
  let showBonCmdModal  = $state(false);
  let bcNumero         = $state(`BC-${new Date().getFullYear()}-001`);
  let bcDateLivraison  = $state("");
  let bcConditions     = $state("30 % à la commande, 70 % avant expédition");
  const bonCmdFieldIds = {
    numero: "bon-cmd-numero",
    dateLivraison: "bon-cmd-date-livraison",
    conditions: "bon-cmd-conditions",
  } as const;

  const listes = $derived($produitsStore);

  // Map liste_id → liaisons client (inclut projetId + statut pour pouvoir délier/changer statut)
  const liaisonsParListe = $derived.by(() => {
    const map = new Map<string, { clientId: string; clientNom: string; projetSujet: string; projetId: string; projetStatut: string }[]>();
    for (const client of $clientsStore) {
      for (const projet of client.projets) {
        if (projet.liste_id) {
          const arr = map.get(projet.liste_id) ?? [];
          arr.push({ clientId: client.id, clientNom: client.nom, projetSujet: projet.sujet, projetId: projet.id, projetStatut: projet.statut });
          map.set(projet.liste_id, arr);
        }
      }
    }
    return map;
  });

  // ── Client picker ─────────────────────────────────────────────────────────
  let showClientPicker   = $state(false);
  let clientSearch       = $state('');
  let creatingClient     = $state(false);
  let newClientNom       = $state('');
  let newClientPays      = $state('');

  const STATUT_COLORS: Record<string, string> = {
    en_cours: 'var(--color-primary)',
    envoye:   '#f59e0b',
    accepte:  'var(--color-success)',
    annule:   'var(--color-muted)',
  };
  const STATUT_LABELS: Record<string, string> = {
    en_cours: 'En cours', envoye: 'Envoyé', accepte: 'Accepté', annule: 'Annulé',
  };

  const currentLiaisons = $derived(selectedListeId ? (liaisonsParListe.get(selectedListeId) ?? []) : []);

  const clientsFiltered = $derived.by(() => {
    const q = clientSearch.trim().toLowerCase();
    return q
      ? $clientsStore.filter((c) => c.nom.toLowerCase().includes(q) || c.ref.toLowerCase().includes(q))
      : $clientsStore;
  });

  function linkClient(clientId: string) {
    if (!selectedListeId || !selectedListe) return;
    clientsStore.addProjet(clientId, {
      date:     new Date().toISOString().slice(0, 10),
      sujet:    selectedListe.titre,
      statut:   'en_cours',
      liste_id: selectedListeId,
    });
  }

  function unlinkClient(clientId: string, projetId: string) {
    clientsStore.removeProjet(clientId, projetId);
  }

  function createClientAndLink() {
    const nom = newClientNom.trim();
    if (!nom || !selectedListeId || !selectedListe) return;
    const ref = `CLI-${Date.now().toString(36).toUpperCase()}`;
    const client = clientsStore.add({ ref, nom, pays: newClientPays.trim() });
    clientsStore.addProjet(client.id, {
      date:     new Date().toISOString().slice(0, 10),
      sujet:    selectedListe.titre,
      statut:   'en_cours',
      liste_id: selectedListeId,
    });
    newClientNom   = '';
    newClientPays  = '';
    creatingClient = false;
    onShowToast(`Client "${nom}" créé et lié`, 'success');
  }

  function markEnvoye(clientId: string, projetId: string) {
    clientsStore.updateProjet(clientId, projetId, { statut: 'envoye' });
    onShowToast('Projet marqué "Envoyé"', 'success');
  }

  const selectedListe = $derived(listes.find((l) => l.id === selectedListeId) ?? null);
  const template      = $derived<ListeTemplate>(selectedListe?.template ?? "standard");

  // Auto-select initial liste
  $effect(() => {
    if (selectedListeId) return;
    if (listes.length === 0) return;
    const target = initialListeId && listes.find((l) => l.id === initialListeId);
    selectedListeId = target ? target.id : listes[0].id;
  });

  const tauxAge    = $derived(settingsStore.tauxAgeHeures());
  const tauxPerime = $derived(tauxAge > 48);

  // Récap logistique
  const recap = $derived.by(() => {
    if (!selectedListe || selectedListe.produits.length === 0) return null;
    const cbmTotal = selectedListe.produits.reduce((s, p) => s + (p.cbm_carton ?? 0) * (p.qte_carton ?? 1), 0);
    const kgTotal  = selectedListe.produits.reduce((s, p) => s + (p.poids_brut_kg ?? 0) * (p.qte_carton ?? 1), 0);
    const resultatConteneur: ResultatConteneur = conteneurOptimal(cbmTotal, kgTotal);
    return { cbmTotal, kgTotal, resultatConteneur };
  });

  // Récap prix (PA par devise + total EUR + prix cible EUR)
  const recapPrix = $derived.by(() => {
    if (!selectedListe || selectedListe.produits.length === 0) return null;
    const taux = $settingsStore.taux as Record<string, number>;
    const paParDevise: Record<string, number> = {};
    let totalPaEur = 0;
    let totalCibleEur = 0;
    let hasPrix = false;
    for (const p of selectedListe.produits) {
      if (!p.pa_devise) continue;
      // pa_devise = PA/pcs → total = pa × unités/ctn × nb cartons
      const totalUnites = (p.qte_carton ?? 1) * (p.qte_unite_ctn ?? 1);
      paParDevise[p.devise] = (paParDevise[p.devise] ?? 0) + p.pa_devise * totalUnites;
      try {
        const paEur = convertirEnEur(p.pa_devise, p.devise, taux);
        if (paEur !== null) {
          totalPaEur += paEur * totalUnites;
          hasPrix = true;
          const marge = p.marge ?? selectedListe.marge_globale;
          if (marge >= 0 && marge < 100) {
            totalCibleEur += prixCibleDepuisMargeVente(paEur, marge) * totalUnites;
          }
        }
      } catch { /* taux manquant */ }
    }
    if (!hasPrix) return null;
    const totalCartons = selectedListe.produits.reduce((s, p) => s + (p.qte_carton ?? 0), 0);
    return { paParDevise, totalPaEur, totalCibleEur, totalCartons };
  });

  // ── Handlers listes ───────────────────────────────────────────────────────
  function handleCreerListe(data: { titre: string; devise: string; marge_globale: number; template: ListeTemplate }) {
    const newListe = produitsStore.addListe({
      titre: data.titre, template: data.template,
      devise: data.devise, marge_globale: data.marge_globale, produits: [], fournisseur_id: null,
    });
    selectedListeId = newListe.id;
    showNouvelleModal = false;
    onShowToast(`Liste "${data.titre}" créée`, "success");
  }

  function handleSupprimerListe(id: string) {
    const liste = listes.find((l) => l.id === id);
    if (!liste) return;
    if (!confirm(`Supprimer la liste "${liste.titre}" et ses ${liste.produits.length} produits ?`)) return;
    produitsStore.removeListe(id);
    if (selectedListeId === id) {
      selectedListeId = listes.filter((l) => l.id !== id)[0]?.id ?? null;
    }
    onShowToast("Liste supprimée", "info");
  }

  function handleDupliquerListe(id: string) {
    const copy = produitsStore.duplicateListe(id);
    if (copy) {
      selectedListeId = copy.id;
      onShowToast(`"${copy.titre}" créée avec ${copy.produits.length} produits`, "success");
    }
  }

  // ── Export helpers ────────────────────────────────────────────────────────
  function calcPrixEur(pa: number, devise: string): number | null {
    try { return convertirEnEur(pa, devise, $settingsStore.taux as Record<string, number>); }
    catch { return null; }
  }

  function calcPrixCible(pa: number, devise: string, marge: number | null, margeGlobale: number): number | null {
    const eur = calcPrixEur(pa, devise);
    if (eur === null) return null;
    const m = marge ?? margeGlobale;
    if (m >= 100 || m < 0) return null;
    try { return prixCibleDepuisMargeVente(eur, m); }
    catch { return null; }
  }

  function buildExportRows(): PrintProduitRow[] | null {
    if (!selectedListe) return null;
    if (selectedListe.produits.length === 0) { onShowToast("Aucun produit à exporter", "warning"); return null; }
    return selectedListe.produits.map((p) => {
      const pa = p.pa_devise ?? 0;
      return {
        ref:         p.ref,
        description: p.description,
        qteCtn:      p.qte_carton,
        uniteCtn:    p.qte_unite_ctn,
        cbm:         p.cbm_carton,
        poids:       p.poids_brut_kg,
        paEur:       pa > 0 ? calcPrixEur(pa, p.devise) : null,
        prixCible:   pa > 0 ? calcPrixCible(pa, p.devise, p.marge, selectedListe!.marge_globale) : null,
        marge:       p.marge ?? selectedListe!.marge_globale,
      };
    });
  }

  function handleExportPDF() {
    const rows = buildExportRows();
    if (!rows || !selectedListe) return;
    const html = buildListePrixHTML(selectedListe.titre, selectedListe.devise, selectedListe.marge_globale, rows);
    printDocument(html);
  }

  async function handleExportExcel() {
    const rows = buildExportRows();
    if (!rows || !selectedListe) return;
    exportingExcel = true;
    await new Promise((r) => setTimeout(r, 600));
    try {
      const bytes     = writeListeExcel(selectedListe.titre, rows);
      const dateStr   = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const safeName  = selectedListe.titre.replace(/[^a-z0-9]/gi, "_");
      const liaisons  = liaisonsParListe.get(selectedListe.id);
      const clientSlug = liaisons?.length ? liaisons[0].clientNom.replace(/[^a-z0-9]/gi, "_") + "_" : "";
      const filename  = `ListePrix_${clientSlug}${safeName}_${dateStr}.xlsx`;
      const savedPath = await saveExcelFile(bytes, filename);
      onShowToast(`Exporté → ${savedPath}`, "success");
    } finally {
      exportingExcel = false;
    }
  }

  function handlePrintBonCommande() {
    const rows = buildExportRows();
    if (!rows || !selectedListe) return;
    const liaisons = liaisonsParListe.get(selectedListe.id);
    const clientId = liaisons?.[0]?.clientId ?? null;
    const client   = clientId ? $clientsStore.find((c) => c.id === clientId) : null;
    const html = buildBonCommandeHTML({
      titre: selectedListe.titre, devise: selectedListe.devise,
      margeGlobale: selectedListe.marge_globale, rows,
      clientNom:       client?.nom       ?? liaisons?.[0]?.clientNom ?? "",
      clientEmail:     client?.email     ?? "",
      clientTel:       client?.tel       ?? "",
      clientPays:      client?.pays      ?? "",
      bcNumero, bcDate: new Date().toLocaleDateString("fr-FR"),
      bcDateLivraison, bcConditions,
    });
    showBonCmdModal = false;
    printDocument(html);
  }
</script>

<svelte:window onkeydown={(e) => {
  if (e.key === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) return;
    e.preventDefault();
    produitsStore.undo();
  }
}} />

<div class="flex flex-col h-full overflow-hidden">
  <TopBar title="Listes de prix" subtitle="Produits, prix et propositions">
    {#snippet actions()}
      <button onclick={() => onNavigate?.('catalogue')} disabled={!onNavigate}
        class="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-card)] disabled:opacity-40">
        <Package size={13} /> Catalogue produits
      </button>
      <button
        onclick={() => (showComparaison = true)}
        disabled={!selectedListeId || listes.length < 2}
        class="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg
               text-[var(--color-muted)] border border-[var(--color-border)]
               hover:bg-[var(--color-card)] hover:text-[var(--color-text)] transition-all
               disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Columns2 size={13} /> Comparer
      </button>
      <button
        onclick={() => (showFret = !showFret)}
        disabled={!selectedListeId}
        class="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all
               disabled:opacity-40 disabled:cursor-not-allowed
               {showFret
                 ? 'bg-[var(--color-primary)]/15 text-[var(--color-primary)] border border-[var(--color-primary)]/40 shadow-sm'
                 : 'text-[var(--color-muted)] border border-[var(--color-border)] hover:bg-[var(--color-card)] hover:text-[var(--color-text)]'}"
      >
        <Ship size={13} />
        Fret
      </button>
      <button
        onclick={() => (showImportModal = true)}
        disabled={!selectedListeId}
        class="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg
               text-[var(--color-muted)] border border-[var(--color-border)]
               hover:bg-[var(--color-card)] hover:text-[var(--color-text)] transition-all
               disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Upload size={13} />
        Import .xlsx
      </button>
      <button
        onclick={() => (showNouvelleModal = true)}
        class="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg
               bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]
               transition-colors shadow-sm"
      >
        <Plus size={13} />
        Nouvelle liste
      </button>
    {/snippet}
  </TopBar>

  <div class="flex flex-1 overflow-hidden">
    <!-- Sidebar -->
    <ListeSidebar
      {listes}
      bind:selectedListeId
      {liaisonsParListe}
      onNouvelle={() => (showNouvelleModal = true)}
      onDupliquer={handleDupliquerListe}
      onSupprimer={handleSupprimerListe}
      onNavigate={onNavigate}
      onRenommer={(id, titre) => produitsStore.updateListe(id, { titre })}
    />

    <!-- Panneau principal -->
    <div class="flex-1 flex flex-col overflow-hidden">
      {#if !selectedListe}
        <div class="flex-1 overflow-auto p-6">
          <EmptyState
            title="Aucune liste de prix"
            description="Créez votre première liste ou importez un fichier Excel fournisseur."
            ctaLabel="Nouvelle liste"
            onCta={() => (showNouvelleModal = true)}
            icon="list"
          />
        </div>
      {:else}
        <!-- Config bar -->
        <div class="flex items-center gap-2.5 px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg)]/30 flex-shrink-0">
          <!-- Title -->
          <input
            type="text"
            value={selectedListe.titre}
            onblur={(e) => {
              const v = e.currentTarget.value.trim();
              if (v) produitsStore.updateListe(selectedListe!.id, { titre: v });
            }}
            onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
            class="min-w-0 flex-1 bg-transparent text-[var(--color-text)] font-semibold text-sm
                   border-b border-transparent focus:border-[var(--color-primary)] outline-none
                   focus:bg-[var(--color-card)] px-1.5 py-0.5 rounded-t-sm transition-colors"
          />

          <div class="w-px h-5 bg-[var(--color-border)]/50 shrink-0"></div>

          <!-- Devise + Marge group -->
          <div class="flex items-center gap-2">
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] uppercase tracking-wider font-medium text-[var(--color-muted)]">Devise</span>
              <select
                value={selectedListe.devise}
                onchange={(e) => produitsStore.updateListe(selectedListe!.id, { devise: e.currentTarget.value })}
                class="px-2 py-1 bg-[var(--color-card)] border border-[var(--color-border)] rounded text-xs
                       text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
              >
                <option value="CNY">CNY</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] uppercase tracking-wider font-medium text-[var(--color-muted)]">Marge</span>
              <input
                type="number" step="0.5" min="0" max="99"
                value={selectedListe.marge_globale}
                onblur={(e) => {
                  const v = parseFloat(e.currentTarget.value);
                  if (!isNaN(v) && v >= 0 && v < 100)
                    produitsStore.updateListe(selectedListe!.id, { marge_globale: v });
                }}
                class="w-16 px-2 py-1 bg-[var(--color-card)] border border-[var(--color-border)] rounded text-xs
                       text-[var(--color-text)] text-center focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
              />
              <span class="text-[10px] text-[var(--color-muted)]">%</span>
            </div>
            {#if selectedListe.produits.some((p) => p.marge !== null)}
              <button
                onclick={() => selectedListe!.produits.forEach((p) => produitsStore.updateProduit(selectedListe!.id, p.id, { marge: null }))}
                title="Réinitialiser toutes les marges produits → marge globale"
                class="flex items-center gap-1 text-[10px] text-[var(--color-muted)] hover:text-[var(--color-warning)]
                       border border-[var(--color-border)] px-1.5 py-0.5 rounded transition-colors"
              >
                <RotateCcw size={10} />
                Reset
              </button>
            {/if}
          </div>

          <div class="w-px h-5 bg-[var(--color-border)]/50 shrink-0"></div>

          <!-- Client picker -->
          <div class="relative">
            <button
              onclick={() => { showClientPicker = !showClientPicker; clientSearch = ''; if (!showClientPicker) { creatingClient = false; newClientNom = ''; newClientPays = ''; } }}
              title="Lier un client à cette liste"
              class="flex items-center gap-1.5 text-[10px] border px-2 py-1 rounded transition-colors
                     {currentLiaisons.length > 0
                       ? 'border-[var(--color-primary)]/50 text-[var(--color-primary)] bg-[var(--color-primary)]/8 font-medium'
                       : 'border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-primary)] hover:border-[var(--color-primary)]'}"
            >
              <Users size={11} />
              {#if currentLiaisons.length > 0}
                <span class="max-w-[90px] truncate">{currentLiaisons[0].clientNom}{currentLiaisons.length > 1 ? ` +${currentLiaisons.length - 1}` : ''}</span>
              {:else}
                Client
              {/if}
            </button>

            {#if showClientPicker}
              <!-- Backdrop -->
              <div
                class="fixed inset-0 z-40"
                role="button" tabindex="-1" aria-label="Fermer"
                onclick={() => { showClientPicker = false; creatingClient = false; newClientNom = ''; newClientPays = ''; }}
                onkeydown={(e) => { if (e.key === 'Escape') { showClientPicker = false; creatingClient = false; } }}
              ></div>
              <!-- Dropdown -->
              <div class="absolute left-0 top-full mt-1 z-50 w-64
                          bg-[var(--color-surface)] border border-[var(--color-border)]
                          rounded-lg shadow-2xl overflow-hidden">

                <!-- Clients liés -->
                {#if currentLiaisons.length > 0}
                  <div class="px-3 pt-2 pb-1">
                    <p class="text-[9px] font-semibold uppercase tracking-widest text-[var(--color-muted)] mb-1">Lié(s)</p>
                    {#each currentLiaisons as lien (lien.projetId)}
                      <div class="flex items-center justify-between py-0.5 gap-1">
                        <div class="flex items-center gap-1.5 min-w-0">
                          <span
                            class="w-1.5 h-1.5 rounded-full flex-shrink-0"
                            style="background-color: {STATUT_COLORS[lien.projetStatut] ?? 'var(--color-muted)'}"
                            title={STATUT_LABELS[lien.projetStatut] ?? lien.projetStatut}
                          ></span>
                          <span class="text-xs text-[var(--color-text)] truncate">{lien.clientNom}</span>
                        </div>
                        <div class="flex items-center gap-0.5 flex-shrink-0">
                          {#if lien.projetStatut === 'en_cours'}
                            <button
                              onclick={() => markEnvoye(lien.clientId, lien.projetId)}
                              title="Marquer comme envoyé"
                              class="p-0.5 rounded text-[var(--color-muted)] hover:text-amber-400 transition-colors"
                            >
                              <Send size={10} />
                            </button>
                          {/if}
                          <button
                            onclick={() => unlinkClient(lien.clientId, lien.projetId)}
                            title="Délier ce client"
                            class="p-0.5 rounded text-[var(--color-muted)] hover:text-[var(--color-danger)] transition-colors"
                          >
                            <UserMinus size={11} />
                          </button>
                        </div>
                      </div>
                    {/each}
                  </div>
                  <div class="border-t border-[var(--color-border)] mx-2 my-1"></div>
                {/if}

                <!-- Recherche -->
                <div class="px-2 pt-1.5 pb-1">
                  <input
                    type="text"
                    bind:value={clientSearch}
                    placeholder="Rechercher un client…"
                    class="w-full px-2 py-1 text-xs bg-[var(--color-bg)] border border-[var(--color-border)]
                           rounded text-[var(--color-text)] placeholder-[var(--color-muted)]
                           focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                  />
                </div>

                <!-- Liste clients -->
                <div class="max-h-48 overflow-y-auto pb-1">
                  {#if clientsFiltered.length === 0 && !creatingClient}
                    <p class="text-xs text-[var(--color-muted)] text-center py-2 italic">
                      {$clientsStore.length === 0 ? 'Aucun client enregistré' : 'Aucun résultat'}
                    </p>
                    <button
                      onclick={() => { creatingClient = true; }}
                      class="w-full text-left px-3 py-1.5 text-xs text-[var(--color-primary)]
                             hover:bg-[var(--color-card)] flex items-center gap-1.5 transition-colors font-medium"
                    >
                      <UserPlus size={11} />
                      Créer "{clientSearch.trim() || 'nouveau client'}"
                    </button>
                  {:else if clientsFiltered.length > 0}
                    {#each clientsFiltered as client (client.id)}
                      {@const alreadyLinked = currentLiaisons.some((l) => l.clientId === client.id)}
                      <button
                        onclick={() => { if (!alreadyLinked) { linkClient(client.id); } }}
                        disabled={alreadyLinked}
                        class="w-full text-left px-3 py-1.5 text-xs transition-colors flex items-center gap-2
                               {alreadyLinked
                                 ? 'text-[var(--color-muted)] cursor-default'
                                 : 'text-[var(--color-text)] hover:bg-[var(--color-card)]'}"
                      >
                        <UserPlus size={11} class="{alreadyLinked ? 'opacity-30' : 'text-[var(--color-primary)]'} flex-shrink-0" />
                        <span class="truncate">{client.nom}</span>
                        {#if client.ref}<span class="text-[10px] text-[var(--color-muted)] ml-auto flex-shrink-0">{client.ref}</span>{/if}
                        {#if alreadyLinked}<span class="text-[10px] text-[var(--color-muted)] ml-auto">✓</span>{/if}
                      </button>
                    {/each}
                  {/if}

                  <!-- Inline create form -->
                  {#if creatingClient}
                    <div class="px-2 py-2 flex flex-col gap-1.5 border-t border-[var(--color-border)]">
                      <input
                        type="text"
                        bind:value={newClientNom}
                        placeholder="Nom du client *"
                        class="w-full px-2 py-1 text-xs bg-[var(--color-bg)] border border-[var(--color-border)]
                               rounded text-[var(--color-text)] placeholder-[var(--color-muted)]
                               focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                        onkeydown={(e) => { if (e.key === 'Enter') createClientAndLink(); if (e.key === 'Escape') { creatingClient = false; newClientNom = ''; newClientPays = ''; } }}
                      />
                      <input
                        type="text"
                        bind:value={newClientPays}
                        placeholder="Pays (optionnel)"
                        class="w-full px-2 py-1 text-xs bg-[var(--color-bg)] border border-[var(--color-border)]
                               rounded text-[var(--color-text)] placeholder-[var(--color-muted)]
                               focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                        onkeydown={(e) => { if (e.key === 'Enter') createClientAndLink(); if (e.key === 'Escape') { creatingClient = false; newClientNom = ''; newClientPays = ''; } }}
                      />
                      <div class="flex gap-1">
                        <button
                          onclick={createClientAndLink}
                          disabled={!newClientNom.trim()}
                          class="flex-1 px-2 py-1 text-[10px] bg-[var(--color-primary)] text-white rounded
                                 hover:bg-[var(--color-primary-hover)] disabled:opacity-40 disabled:cursor-not-allowed
                                 transition-colors font-medium"
                        >
                          Créer et lier
                        </button>
                        <button
                          onclick={() => { creatingClient = false; newClientNom = ''; newClientPays = ''; }}
                          class="px-2 py-1 text-[10px] border border-[var(--color-border)] text-[var(--color-muted)]
                                 rounded hover:text-[var(--color-text)] transition-colors flex items-center"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    </div>
                  {:else if clientsFiltered.length > 0}
                    <div class="border-t border-[var(--color-border)] mt-0.5">
                      <button
                        onclick={() => { creatingClient = true; }}
                        class="w-full text-left px-3 py-1.5 text-xs text-[var(--color-muted)]
                               hover:text-[var(--color-primary)] hover:bg-[var(--color-card)]
                               flex items-center gap-1.5 transition-colors"
                      >
                        <UserPlus size={11} />
                        Créer un nouveau client
                      </button>
                    </div>
                  {/if}
                </div>
              </div>
            {/if}
          </div>
          <!-- Right actions -->
          <div class="flex items-center gap-1.5 ml-auto shrink-0">
            <!-- Undo -->
            <button
              onclick={() => produitsStore.undo()}
              disabled={$undoDepth === 0}
              title="Annuler la dernière action (Ctrl+Z) — {$undoDepth} disponible(s)"
              class="flex items-center gap-1 text-[10px] border border-[var(--color-border)] px-2 py-1 rounded transition-colors
                     {$undoDepth > 0
                       ? 'text-[var(--color-text)] hover:text-[var(--color-primary)] hover:border-[var(--color-primary)]'
                       : 'text-[var(--color-muted)] opacity-40 cursor-not-allowed'}"
            >
              <Undo2 size={11} />
              {#if $undoDepth > 0}<span class="font-mono">{$undoDepth}</span>{/if}
            </button>
            <!-- Export dropdown -->
            <div class="relative">
              <button
                onclick={() => (showExportMenu = !showExportMenu)}
                class="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded
                       text-[var(--color-muted)] border border-[var(--color-border)]
                       hover:bg-[var(--color-card)] hover:text-[var(--color-text)] transition-colors"
              >
                {#if exportingExcel}
                  <span class="export-spinner"></span>
                {:else}
                  <Download size={12} />
                {/if}
                Export
                <ChevronDown size={10} class="opacity-50" />
              </button>
            {#if showExportMenu}
              <div
                class="fixed inset-0 z-40"
                role="button" tabindex="-1" aria-label="Fermer le menu"
                onclick={() => (showExportMenu = false)}
                onkeydown={(e) => { if (e.key === 'Escape') showExportMenu = false; }}
              ></div>
              <div class="absolute right-0 top-full mt-1 z-50
                          bg-[var(--color-surface)] border border-[var(--color-border)]
                          rounded-lg shadow-2xl py-1 min-w-[188px]">
                <button
                  onclick={() => { showExportMenu = false; handleExportPDF(); }}
                  class="w-full text-left px-3 py-2 text-xs text-[var(--color-text)]
                         hover:bg-[var(--color-card)] flex items-center gap-2 transition-colors"
                >
                  <FileText size={13} class="text-[var(--color-danger)] shrink-0" />
                  Export PDF
                  <span class="ml-auto text-[10px] text-[var(--color-muted)]">window.print</span>
                </button>
                <button
                  onclick={() => { showExportMenu = false; void handleExportExcel(); }}
                  class="w-full text-left px-3 py-2 text-xs text-[var(--color-text)]
                         hover:bg-[var(--color-card)] flex items-center gap-2 transition-colors"
                >
                  <FileSpreadsheet size={13} class="text-[var(--color-success)] shrink-0" />
                  Export Excel
                  <span class="ml-auto text-[10px] text-[var(--color-muted)]">.xlsx</span>
                </button>
                <div class="border-t border-[var(--color-border)] my-1"></div>
                <button
                  onclick={() => { showExportMenu = false; showBonCmdModal = true; }}
                  class="w-full text-left px-3 py-2 text-xs text-[var(--color-text)]
                         hover:bg-[var(--color-card)] flex items-center gap-2 transition-colors"
                >
                  <FileText size={13} class="text-[var(--color-primary)] shrink-0" />
                  Bon de commande
                  <span class="ml-auto text-[10px] text-[var(--color-muted)]">PDF</span>
                </button>
              </div>
            {/if}
            </div>
          </div>
        </div>

        <!-- Table produits + filtres (sous-composant) -->
        <ProduitTable
          {selectedListe}
          selectedListeId={selectedListeId ?? ''}
          {template}
          {tauxPerime}
          {tauxAge}
          {onOpenSettings}
        />

        <!-- Fret panel -->
        {#if showFret}
          {@const r = recap}
          <FretPanel
            cbmTotal={r?.cbmTotal ?? 0}
            kgTotal={r?.kgTotal ?? 0}
            suggestedContainerType={r?.resultatConteneur.conteneur?.code === '20GP' || r?.resultatConteneur.conteneur?.code === '40GP' || r?.resultatConteneur.conteneur?.code === '40HC'
              ? r.resultatConteneur.conteneur.code
              : '40HC'}
          />
        {/if}

        <!-- Récap prix -->
        {#if recapPrix}
          <div class="flex items-center gap-3 px-4 py-2 border-t border-[var(--color-border)] bg-[var(--color-card)]/20 flex-shrink-0 text-xs">
            <div class="flex items-center gap-1.5 shrink-0">
              <TrendingUp size={12} class="text-[var(--color-primary)]" />
              <span class="text-[10px] uppercase tracking-wider font-medium text-[var(--color-muted)]">Prix</span>
            </div>
            <div class="w-px h-4 bg-[var(--color-border)]/50"></div>
            {#each Object.entries(recapPrix.paParDevise) as [dev, total]}
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--color-card)] text-[var(--color-text)]">
                <span class="text-[10px] text-[var(--color-muted)]">{dev}</span>
                <strong class="font-mono text-xs">{total.toFixed(2)}</strong>
              </span>
            {/each}
            {#if recapPrix.totalPaEur > 0}
              <span class="text-[var(--color-muted)] text-[10px]">→</span>
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--color-card)] text-[var(--color-text)]">
                <span class="text-[10px] text-[var(--color-muted)]">PA</span>
                <strong class="font-mono text-xs">{recapPrix.totalPaEur.toFixed(2)} €</strong>
              </span>
            {/if}
            {#if recapPrix.totalCibleEur > 0}
              <span class="text-[var(--color-muted)] text-[10px]">→</span>
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--color-success)]/10 text-[var(--color-success)]">
                <span class="text-[10px] opacity-70">PV</span>
                <strong class="font-mono text-xs">{recapPrix.totalCibleEur.toFixed(2)} €</strong>
              </span>
              {#if recapPrix.totalPaEur > 0}
                {@const margeEff = (recapPrix.totalCibleEur - recapPrix.totalPaEur) / recapPrix.totalCibleEur * 100}
                <span class="px-1.5 py-0.5 rounded bg-[var(--color-success)]/10 text-[var(--color-success)] font-medium text-[10px]">
                  {margeEff.toFixed(1)}%
                </span>
              {/if}
            {/if}
            <span class="text-[var(--color-muted)] ml-auto font-mono text-[11px]">
              {recapPrix.totalCartons} ctn
            </span>
          </div>
        {/if}

        <!-- Récap CBM -->
        {#if recap}
          {@const r = recap}
          {@const rc = r.resultatConteneur}
          <div class="flex items-center gap-3 px-4 py-2 border-t border-[var(--color-border)] bg-[var(--color-surface)] flex-shrink-0 text-xs">
            <div class="flex items-center gap-1.5 shrink-0">
              <Package size={12} class="text-[var(--color-primary)]" />
              <span class="text-[10px] uppercase tracking-wider font-medium text-[var(--color-muted)]">Volume</span>
            </div>
            <div class="w-px h-4 bg-[var(--color-border)]/50"></div>
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--color-card)] text-[var(--color-text)]">
              <strong class="font-mono">{r.cbmTotal.toFixed(3)}</strong>
              <span class="text-[10px] text-[var(--color-muted)]">m³</span>
            </span>
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--color-card)] text-[var(--color-text)]">
              <strong class="font-mono">{r.kgTotal.toFixed(1)}</strong>
              <span class="text-[10px] text-[var(--color-muted)]">kg</span>
            </span>
            {#if rc.conteneur}
              <div class="w-px h-4 bg-[var(--color-border)]/50"></div>
              <span class="inline-flex items-center gap-1.5 text-[var(--color-text)]">
                <strong class="text-[var(--color-primary)] font-mono">{rc.conteneur.code}</strong>
                <span class="text-[10px] text-[var(--color-muted)]">{rc.conteneur.volume_m3} m³</span>
              </span>
              {#if true}
                {@const fillPct = r.cbmTotal / rc.conteneur.volume_m3 * 100}
                {@const fillColor = fillPct > 85 ? 'bg-amber-500/15 text-amber-400' : fillPct >= 60 ? 'bg-[var(--color-success)]/10 text-[var(--color-success)]' : 'bg-[var(--color-card)] text-[var(--color-muted)]'}
                <span class="px-1.5 py-0.5 rounded font-medium text-[11px] {fillColor}">
                  {fillPct.toFixed(0)}%
                </span>
              {/if}
              {#if rc.contraintePoids}
                <span class="flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[11px]">
                  <AlertTriangle size={10} />
                  {r.kgTotal.toFixed(0)}/{rc.conteneur.charge_max_kg.toLocaleString("fr-FR")} kg
                  {#if rc.depassementKg > 0}
                    <span class="font-medium">(+{rc.depassementKg.toFixed(0)})</span>
                  {/if}
                </span>
              {/if}
            {:else}
              <span class="text-[var(--color-muted)] text-[11px]">Dépasse 45HC</span>
            {/if}
            <span class="text-[var(--color-muted)] ml-auto text-[11px]">
              {selectedListe.produits.length} produit{selectedListe.produits.length !== 1 ? "s" : ""}
            </span>
          </div>
        {/if}
      {/if}
    </div>
  </div>
</div>

<ComparaisonListes open={showComparaison} liste={selectedListe} {listes} onClose={() => (showComparaison = false)} />

<!-- Bon de Commande modal -->
<Modal
  open={showBonCmdModal}
  title="Bon de commande"
  onClose={() => (showBonCmdModal = false)}
  onConfirm={handlePrintBonCommande}
  confirmLabel="Imprimer"
>
  {#snippet children()}
    <div class="flex flex-col gap-3 text-sm">
      <p class="text-xs text-[var(--color-muted)]">
        Renseignez les informations avant impression. Les données client sont pré-remplies si la liste est liée à un projet.
      </p>
      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1">
          <label for={bonCmdFieldIds.numero} class="text-[10px] uppercase tracking-wider font-semibold text-[var(--color-muted)]">N° Bon de commande</label>
          <input
            id={bonCmdFieldIds.numero}
            bind:value={bcNumero}
            placeholder="BC-2026-001"
            class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)]
                   rounded-lg text-[var(--color-text)] text-xs focus:outline-none focus:ring-1
                   focus:ring-[var(--color-primary)]"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label for={bonCmdFieldIds.dateLivraison} class="text-[10px] uppercase tracking-wider font-semibold text-[var(--color-muted)]">Date livraison souhaitée</label>
          <input
            id={bonCmdFieldIds.dateLivraison}
            type="date"
            bind:value={bcDateLivraison}
            class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)]
                   rounded-lg text-[var(--color-text)] text-xs focus:outline-none focus:ring-1
                   focus:ring-[var(--color-primary)]"
          />
        </div>
      </div>
      <div class="flex flex-col gap-1">
        <label for={bonCmdFieldIds.conditions} class="text-[10px] uppercase tracking-wider font-semibold text-[var(--color-muted)]">Conditions de paiement</label>
        <input
          id={bonCmdFieldIds.conditions}
          bind:value={bcConditions}
          placeholder="30 % à la commande, 70 % avant expédition"
          class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)]
                 rounded-lg text-[var(--color-text)] text-xs focus:outline-none focus:ring-1
                 focus:ring-[var(--color-primary)]"
        />
      </div>
      {#if selectedListe && liaisonsParListe.get(selectedListe.id)?.length}
        {@const lien = liaisonsParListe.get(selectedListe.id)![0]}
        <p class="text-[10px] text-[var(--color-success)] mt-1">
          ✓ Client lié : {lien.clientNom} — {lien.projetSujet}
        </p>
      {:else}
        <p class="text-[10px] text-[var(--color-muted)] mt-1">
          Aucun client lié à cette liste. Liez la liste à un projet dans la page Clients pour pré-remplir les coordonnées.
        </p>
      {/if}
    </div>
  {/snippet}
</Modal>

<NouvelleListeModal
  open={showNouvelleModal}
  onClose={() => (showNouvelleModal = false)}
  onConfirm={handleCreerListe}
/>

<ImportModal
  open={showImportModal}
  listeId={selectedListeId}
  onClose={() => (showImportModal = false)}
  onImported={(count) => {
    showImportModal = false;
    onShowToast(`${count} produits importés`, "success");
  }}
/>

<style>
  .export-spinner {
    display: inline-block;
    width: 12px; height: 12px;
    border: 2px solid var(--color-border);
    border-top-color: var(--color-primary);
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
    flex-shrink: 0;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
