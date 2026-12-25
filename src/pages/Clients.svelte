<script lang="ts">
  import { Plus, Trash2, UserPlus, FolderOpen, ChevronRight, ExternalLink, Copy, Search } from "lucide-svelte";
  import TopBar from "../lib/components/TopBar.svelte";
  import EmptyState from "../lib/components/EmptyState.svelte";
  import Modal from "../lib/components/Modal.svelte";
  import { clientsStore, type Client, type Projet, type StatutProjet } from "../lib/stores/clients.store";
  import { produitsStore } from "../lib/stores/produits.store";
  import { previewArborescence } from "../lib/services/clients";

  interface Props {
    onShowToast: (msg: string, type: "success" | "error" | "info" | "warning") => void;
    onNavigate?: (route: string, opts?: { listeId?: string; clientId?: string }) => void;
    initialClientId?: string | null;
  }

  let { onShowToast, onNavigate, initialClientId = null }: Props = $props();

  // ── State ────────────────────────────────────────────────
  const clients = $derived($clientsStore);
  const listes  = $derived($produitsStore);
  let selectedId = $state<string | null>(null);
  let search = $state("");
  let projectStatus = $state<StatutProjet | ''>('');
  let showNouveauModal = $state(false);
  let showArborescence = $state(false);
  let copiedDossier = $state(false);

  function copyDossierPath(path: string) {
    navigator.clipboard.writeText(path).then(() => {
      copiedDossier = true;
      setTimeout(() => { copiedDossier = false; }, 2000);
    }).catch(() => {});
  }

  // Formulaire nouveau client
  let newRef = $state("");
  let newNom = $state("");
  let newPays = $state("");
  let newEmail = $state("");
  const newClientFieldIds = {
    ref: "new-client-ref",
    nom: "new-client-nom",
    pays: "new-client-pays",
    email: "new-client-email",
  } as const;
  const clientDetailFieldIds = {
    ref: 'client-detail-ref',
    nom: 'client-detail-nom',
    email: 'client-detail-email',
    tel: 'client-detail-tel',
    pays: 'client-detail-pays',
    notes: 'client-detail-notes',
  } as const;

  // ── Derived ─────────────────────────────────────────────
  const filtered = $derived(
    clients.filter((c) => {
      const q = normalizeSearch(search);
      return !q || [c.ref, c.nom, c.pays, c.email, ...c.projets.map(p => p.sujet)]
        .some(value => normalizeSearch(value).includes(q));
    })
  );

  function normalizeSearch(value: string): string {
    return value.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr');
  }

  const selected = $derived(clients.find((c) => c.id === selectedId) ?? null);
  const visibleProjects = $derived.by(() => (selected?.projets ?? [])
    .filter(p => !projectStatus || p.statut === projectStatus)
    .sort((a, b) => b.date.localeCompare(a.date)));

  // Auto-select: prefer initialClientId if provided, otherwise first client
  $effect(() => {
    if (selectedId) return;
    if (clients.length === 0) return;
    const target = initialClientId && clients.find((c) => c.id === initialClientId);
    selectedId = target ? target.id : clients[0].id;
  });

  const arborescence = $derived(
    selected ? previewArborescence("clients", { ref: selected.ref, nom: selected.nom }) : []
  );

  // ── Helpers statut ───────────────────────────────────────
  const STATUTS: { value: StatutProjet; label: string; color: string }[] = [
    { value: "en_cours", label: "En cours",  color: "#3b82f6" },
    { value: "envoye",   label: "Envoyé",    color: "#f59e0b" },
    { value: "accepte",  label: "Accepté",   color: "#16a34a" },
    { value: "annule",   label: "Annulé",    color: "#6b7280" },
  ];

  function statutColor(s: StatutProjet) { return STATUTS.find((x) => x.value === s)?.color ?? "#6b7280"; }
  function statutBadgeStyle(s: StatutProjet): string {
    const c = statutColor(s);
    return `background-color: ${c}1a; color: ${c}; border-color: ${c}40;`;
  }

  // ── Actions client ───────────────────────────────────────
  function handleCreer() {
    const ref = newRef.trim();
    const nom = newNom.trim();
    if (!ref || !nom) return;
    const c = clientsStore.add({ ref, nom, pays: newPays.trim(), email: newEmail.trim() });
    selectedId = c.id;
    showNouveauModal = false;
    newRef = ""; newNom = ""; newPays = ""; newEmail = "";
    onShowToast(`Client "${nom}" créé`, "success");
  }

  function handleSupprimer(c: Client) {
    if (!confirm(`Supprimer le client "${c.nom}" et ses ${c.projets.length} projet(s) ?`)) return;
    if (selectedId === c.id) selectedId = clients.filter((x) => x.id !== c.id)[0]?.id ?? null;
    clientsStore.remove(c.id);
    onShowToast("Client supprimé", "info");
  }

  function upd(partial: Partial<Omit<Client, 'id' | 'created_at' | 'projets'>>) {
    if (!selectedId) return;
    clientsStore.updateClient(selectedId, partial);
  }

  // ── Actions projet ───────────────────────────────────────
  function ajouterProjet() {
    if (!selectedId) return;
    projectStatus = '';
    clientsStore.addProjet(selectedId, {
      date: new Date().toISOString().slice(0, 10),
      sujet: "Nouveau projet",
      statut: "en_cours",
      liste_id: null,
    });
  }

  function supprimerProjet(projetId: string) {
    if (!selectedId) return;
    const project = selected?.projets.find(p => p.id === projetId);
    if (!confirm(`Supprimer le projet « ${project?.sujet ?? 'Projet'} » ?`)) return;
    clientsStore.removeProjet(selectedId, projetId);
    onShowToast('Projet supprimé', 'info');
  }

  function updProjet(projetId: string, partial: Partial<Omit<Projet, 'id'>>) {
    if (!selectedId) return;
    clientsStore.updateProjet(selectedId, projetId, partial);
  }
</script>

<!-- Modal nouveau client -->
<Modal
  open={showNouveauModal}
  title="Nouveau client"
  onClose={() => (showNouveauModal = false)}
  onConfirm={handleCreer}
  confirmLabel="Créer"
>
  {#snippet children()}
    <div class="flex flex-col gap-3 text-sm">
      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1">
          <label for={newClientFieldIds.ref} class="text-xs text-[var(--color-muted)]">Référence *</label>
          <input
            id={newClientFieldIds.ref}
            bind:value={newRef}
            placeholder="CLI-001"
            class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)]
                   rounded-lg text-[var(--color-text)] focus:outline-none focus:ring-2
                   focus:ring-[var(--color-primary)]"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label for={newClientFieldIds.nom} class="text-xs text-[var(--color-muted)]">Nom *</label>
          <input
            id={newClientFieldIds.nom}
            bind:value={newNom}
            placeholder="Nom du client"
            class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)]
                   rounded-lg text-[var(--color-text)] focus:outline-none focus:ring-2
                   focus:ring-[var(--color-primary)]"
          />
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1">
          <label for={newClientFieldIds.pays} class="text-xs text-[var(--color-muted)]">Pays</label>
          <input
            id={newClientFieldIds.pays}
            bind:value={newPays}
            placeholder="France"
            class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)]
                   rounded-lg text-[var(--color-text)] focus:outline-none focus:ring-2
                   focus:ring-[var(--color-primary)]"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label for={newClientFieldIds.email} class="text-xs text-[var(--color-muted)]">Email</label>
          <input
            id={newClientFieldIds.email}
            bind:value={newEmail}
            type="email"
            placeholder="contact@exemple.com"
            class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)]
                   rounded-lg text-[var(--color-text)] focus:outline-none focus:ring-2
                   focus:ring-[var(--color-primary)]"
          />
        </div>
      </div>
    </div>
  {/snippet}
</Modal>

<div class="flex flex-col h-full overflow-hidden">
  <TopBar title="Clients" subtitle="Gestion et projets">
    {#snippet actions()}
      <button
        onclick={() => (showNouveauModal = true)}
        class="flex items-center gap-2 px-4 py-2 rounded-lg
               bg-[var(--color-primary)] hover:opacity-90 text-white text-sm font-semibold transition"
      >
        <UserPlus size={15} />
        Nouveau client
      </button>
    {/snippet}
  </TopBar>

  <div class="flex flex-1 overflow-hidden">
    <!-- ── Sidebar clients ── -->
    <aside class="w-56 shrink-0 flex flex-col border-r border-[var(--color-border)] overflow-hidden bg-[var(--color-bg)]">
      <!-- Header + Search -->
      <div class="px-3 pt-3 pb-2">
        <div class="flex items-center justify-between mb-2">
          <p class="text-[10px] font-semibold uppercase tracking-widest text-[var(--color-muted)]">Clients</p>
          <span class="text-[10px] tabular-nums font-medium text-[var(--color-muted)] bg-[var(--color-card)] px-1.5 py-0.5 rounded-full">
            {filtered.length}
          </span>
        </div>
        <div class="relative">
          <Search size={11} class="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--color-muted)] pointer-events-none" />
          <input
            bind:value={search}
            aria-label="Rechercher un client ou un projet"
            placeholder="Client, projet, pays…"
            onkeydown={(e) => { if (e.key === 'Enter' && filtered[0]) selectedId = filtered[0].id; }}
            class="w-full pl-6 pr-2 py-1.5 text-xs bg-[var(--color-card)] border border-[var(--color-border)]
                   rounded-lg text-[var(--color-text)] placeholder:text-[var(--color-muted)]
                   focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] focus:border-[var(--color-primary)]
                   transition-all"
          />
        </div>
      </div>

      <!-- Liste clients -->
      <div class="flex-1 overflow-y-auto px-1.5">
        {#if filtered.length === 0}
          <p class="text-xs text-[var(--color-muted)] text-center py-8 italic">Aucun client</p>
        {:else}
          {#each filtered as c, i (c.id)}
            {@const isSelected = selectedId === c.id}
            {#if i > 0}
              <div class="mx-2 border-t border-[var(--color-border)]/40"></div>
            {/if}
            <div class="group relative">
              <button
                onclick={() => (selectedId = c.id)}
                class="w-full text-left px-2.5 py-2.5 rounded-lg transition-all
                       {isSelected
                         ? 'bg-[var(--color-primary)]/10 border-l-[3px] border-l-[var(--color-primary)] pl-2'
                         : 'border-l-[3px] border-l-transparent hover:bg-[var(--color-card)] pl-2'}"
              >
                <div class="flex items-baseline gap-2 min-w-0 pr-8">
                  <span class="text-[10px] font-mono font-bold shrink-0 {isSelected ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)]'}">{c.ref}</span>
                  <span class="text-sm truncate {isSelected ? 'text-[var(--color-primary)] font-semibold' : 'text-[var(--color-text)] font-medium'}">{c.nom}</span>
                </div>
                {#if c.pays || c.projets.length > 0}
                  <div class="flex items-center gap-1.5 mt-1 text-[10px] text-[var(--color-muted)]">
                    {#if c.pays}<span>{c.pays}</span>{/if}
                    {#if c.pays && c.projets.length > 0}<span class="opacity-40">|</span>{/if}
                    {#if c.projets.length > 0}
                      <span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[var(--color-primary)]/8 text-[var(--color-primary)] text-[9px]">
                        {c.projets.length} projet{c.projets.length > 1 ? "s" : ""}
                      </span>
                    {/if}
                  </div>
                {/if}
              </button>
              <button
                onclick={() => handleSupprimer(c)}
                class="absolute right-2 top-3 p-1 rounded-md opacity-0 group-hover:opacity-100
                       text-[var(--color-muted)] hover:text-[var(--color-danger)]
                       hover:bg-[var(--color-danger)]/10 transition-all"
                title="Supprimer"
              >
                <Trash2 size={12} />
              </button>
            </div>
          {/each}
        {/if}
      </div>

      <!-- Bouton bas -->
      <div class="p-2 border-t border-[var(--color-border)]">
        <button
          onclick={() => (showNouveauModal = true)}
          class="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium
                 text-[var(--color-primary)] hover:text-[var(--color-text)]
                 bg-[var(--color-primary)]/5 hover:bg-[var(--color-primary)]/15
                 rounded-lg transition-all"
        >
          <Plus size={14} />
          Nouveau client
        </button>
      </div>
    </aside>

    <!-- ── Panneau détail ── -->
    <div class="flex-1 overflow-y-auto">
      {#if !selected}
        <div class="h-full flex items-center justify-center">
          <EmptyState
            title="Aucun client sélectionné"
            description="Créez votre premier client ou sélectionnez-en un dans la liste."
            ctaLabel="Nouveau client"
            onCta={() => (showNouveauModal = true)}
            icon="users"
          />
        </div>
      {:else}
        <div class="max-w-4xl mx-auto p-6 flex flex-col gap-8">

          <!-- ── Infos client ── -->
          <section>
            <h2 class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)] mb-4">
              Informations
            </h2>
            <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-5 flex flex-col gap-4">
              <!-- Réf + Nom -->
              <div class="grid grid-cols-2 gap-4">
                <div class="flex flex-col gap-1">
                  <label for={clientDetailFieldIds.ref} class="label">Référence</label>
                  <input
                    id={clientDetailFieldIds.ref}
                    type="text"
                    value={selected.ref}
                    onblur={(e) => { const v = e.currentTarget.value.trim(); if (v) upd({ ref: v }); }}
                    onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                    class="field"
                    placeholder="CLI-001"
                  />
                </div>
                <div class="flex flex-col gap-1">
                  <label for={clientDetailFieldIds.nom} class="label">Nom</label>
                  <input
                    id={clientDetailFieldIds.nom}
                    type="text"
                    value={selected.nom}
                    onblur={(e) => { const v = e.currentTarget.value.trim(); if (v) upd({ nom: v }); }}
                    onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                    class="field"
                    placeholder="Nom du client"
                  />
                </div>
              </div>
              <!-- Email + Tél + Pays -->
              <div class="grid grid-cols-3 gap-4">
                <div class="flex flex-col gap-1">
                  <label for={clientDetailFieldIds.email} class="label">Email</label>
                  <input
                    id={clientDetailFieldIds.email}
                    type="email"
                    value={selected.email}
                    onblur={(e) => upd({ email: e.currentTarget.value.trim() })}
                    onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                    class="field"
                    placeholder="contact@…"
                  />
                </div>
                <div class="flex flex-col gap-1">
                  <label for={clientDetailFieldIds.tel} class="label">Téléphone</label>
                  <input
                    id={clientDetailFieldIds.tel}
                    type="tel"
                    value={selected.tel}
                    onblur={(e) => upd({ tel: e.currentTarget.value.trim() })}
                    onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                    class="field"
                    placeholder="+33 6 …"
                  />
                </div>
                <div class="flex flex-col gap-1">
                  <label for={clientDetailFieldIds.pays} class="label">Pays</label>
                  <input
                    id={clientDetailFieldIds.pays}
                    type="text"
                    value={selected.pays}
                    onblur={(e) => upd({ pays: e.currentTarget.value.trim() })}
                    onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                    class="field"
                    placeholder="France"
                  />
                </div>
              </div>
              <!-- Notes -->
              <div class="flex flex-col gap-1">
                <label for={clientDetailFieldIds.notes} class="label">Notes</label>
                <textarea
                  id={clientDetailFieldIds.notes}
                  value={selected.notes}
                  onblur={(e) => upd({ notes: e.currentTarget.value })}
                  class="field resize-y min-h-[80px]"
                  placeholder="Informations complémentaires…"
                ></textarea>
              </div>
              <!-- Dossier path -->
              {#if selected.dossier_path}
                <div class="flex items-center gap-2 mt-2">
                  <FolderOpen size={12} class="text-[var(--color-muted)] shrink-0" />
                  <span class="text-[10px] text-[var(--color-muted)] truncate flex-1 font-mono" title={selected.dossier_path}>
                    {selected.dossier_path}
                  </span>
                  <button
                    onclick={() => copyDossierPath(selected.dossier_path ?? '')}
                    title="Copier le chemin"
                    class="shrink-0 p-0.5 rounded text-[var(--color-muted)] hover:text-[var(--color-primary)] transition-colors"
                  >
                    {#if copiedDossier}
                      <span class="text-[10px] text-[var(--color-success)]">✓</span>
                    {:else}
                      <Copy size={11} />
                    {/if}
                  </button>
                </div>
              {/if}
              <!-- Méta -->
              <p class="text-[10px] text-[var(--color-muted)] mt-3">
                Créé le {new Date(selected.created_at).toLocaleDateString("fr-FR")}
                · Modifié le {new Date(selected.updated_at).toLocaleDateString("fr-FR")}
              </p>
            </div>
          </section>

          <!-- ── Projets ── -->
          <section>
            <div class="flex items-center justify-between mb-4">
              <h2 class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)]">
                Projets ({selected.projets.length})
              </h2>
              {#if selected.projets.length > 0}
                <select
                  aria-label="Filtrer les projets par statut"
                  bind:value={projectStatus}
                  class="field text-xs"
                >
                  <option value="">Tous les statuts</option>
                  {#each STATUTS as s (s.value)}
                    <option value={s.value}>{s.label}</option>
                  {/each}
                </select>
              {/if}
              <button
                onclick={ajouterProjet}
                class="flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline transition-colors"
              >
                <Plus size={12} />
                Ajouter
              </button>
            </div>

            {#if selected.projets.length === 0}
              <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl
                          px-4 py-6 text-center text-xs text-[var(--color-muted)]">
                Aucun projet — cliquez sur "Ajouter" pour commencer.
              </div>
            {:else}
              <div class="flex flex-col gap-2">
                {#each visibleProjects as p (p.id)}
                  <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl
                              px-4 py-3 flex flex-wrap items-center gap-3 group/proj">
                    <!-- Date -->
                    <input
                      type="date"
                      aria-label="Date du projet"
                      value={p.date}
                      onchange={(e) => updProjet(p.id, { date: e.currentTarget.value })}
                      class="field text-xs shrink-0 max-w-[11rem]"
                    />
                    <!-- Sujet -->
                    <input
                      type="text"
                      aria-label="Sujet du projet"
                      value={p.sujet}
                      onblur={(e) => updProjet(p.id, { sujet: e.currentTarget.value.trim() || "Projet" })}
                      onkeydown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                      class="field flex-1 min-w-0 text-xs"
                      placeholder="Sujet du projet"
                    />
                    <!-- Statut -->
                    <select
                      aria-label="Statut du projet"
                      value={p.statut}
                      onchange={(e) => updProjet(p.id, { statut: e.currentTarget.value as StatutProjet })}
                      class="shrink-0 text-xs font-semibold px-2.5 py-0.5 rounded-full border cursor-pointer
                             outline-none transition-all"
                      style={statutBadgeStyle(p.statut)}
                    >
                      {#each STATUTS as s (s.value)}
                        <option value={s.value}>{s.label}</option>
                      {/each}
                    </select>
                    <!-- Liaison liste de prix -->
                    <select
                      aria-label="Liste de prix associée"
                      value={p.liste_id ?? ""}
                      onchange={(e) => updProjet(p.id, { liste_id: e.currentTarget.value || null })}
                      class="field text-xs w-36 shrink-0 text-[var(--color-muted)]"
                      title="Lier à une liste de prix"
                    >
                      <option value="">— Aucune liste —</option>
                      {#each listes as l (l.id)}
                        <option value={l.id}>{l.titre}</option>
                      {/each}
                    </select>
                    {#if p.liste_id && listes.some(l => l.id === p.liste_id)}
                      <button
                        onclick={() => onNavigate?.("listes", { listeId: p.liste_id! })}
                        class="shrink-0 text-[var(--color-primary)] hover:text-[var(--color-primary-hover)] transition-colors"
                        title="Ouvrir la liste dans Listes de prix"
                      >
                        <ExternalLink size={13} /> Ouvrir la liste
                      </button>
                    {/if}
                    <!-- Supprimer -->
                    <button
                      onclick={() => supprimerProjet(p.id)}
                      class="opacity-0 group-hover/proj:opacity-100 text-[var(--color-muted)]
                             hover:text-[var(--color-danger)] transition-all shrink-0"
                      title="Supprimer le projet"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                {:else}
                  <p class="text-xs text-[var(--color-muted)]">Aucun projet pour ce statut.</p>
                {/each}
              </div>
            {/if}
          </section>

          <!-- ── Arborescence dossiers ── -->
          <section>
            <button
              onclick={() => (showArborescence = !showArborescence)}
              class="flex items-center gap-2 text-[10px] uppercase tracking-widest font-semibold
                     text-[var(--color-muted)] hover:text-[var(--color-text)] transition-colors mb-4 w-full"
            >
              <span class="inline-block transition-transform duration-200 {showArborescence ? 'rotate-90' : ''}">
                <ChevronRight size={13} />
              </span>
              <FolderOpen size={13} />
              Arborescence dossiers
            </button>

            {#if showArborescence}
              <div class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4">
                <p class="text-[10px] text-[var(--color-muted)] mb-2">
                  Structure de dossiers générée automatiquement :
                </p>
                <ul class="flex flex-col gap-1">
                  {#each arborescence as chemin (chemin)}
                    {@const depth = (chemin.match(/\//g) ?? []).length - 1}
                    <li
                      class="text-xs font-mono text-[var(--color-text)] flex items-center gap-1"
                      style="padding-left: {depth * 16}px;"
                    >
                      <FolderOpen size={11} class="text-[var(--color-primary)] shrink-0" />
                      {chemin.split("/").pop()}
                    </li>
                  {/each}
                </ul>
              </div>
            {/if}
          </section>

        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .label {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-weight: 600;
    color: var(--color-muted);
    margin-bottom: 2px;
  }
  .field {
    width: 100%;
    padding: 8px 12px;
    background: var(--color-bg);
    border: 1px solid var(--color-border);
    border-radius: 8px;
    color: var(--color-text);
    font-size: 0.875rem;
    outline: none;
    transition: border-color 0.15s;
  }
  .field:focus {
    border-color: var(--color-primary);
  }
  .field::placeholder {
    color: var(--color-muted);
    opacity: 0.6;
  }
</style>
