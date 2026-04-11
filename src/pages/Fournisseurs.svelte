<script lang="ts">
  import {
    Plus, Search, Trash2, Edit3, Check, X, Package,
    ChevronRight, Upload, Download, Mail, Phone, MessageSquare,
    ChevronLeft, ChevronRight as ChevronRightIcon,
  } from 'lucide-svelte';
  import { IS_TAURI } from '$lib/utils/platform';
  import { getAppDataDir, writeTextFile } from '$lib/api/fs.api';
  import { writeFournisseursExcel, saveExcelFile } from '$lib/services/excel';
  import { FileSpreadsheet } from 'lucide-svelte';
  import {
    fournisseursStore,
    type Fournisseur,
    type ContactFournisseur,
    type ProduitFournisseur,
    type CategorieMetier,
    CATEGORIES, THEMES,
    PAYS_OPTIONS, INCOTERMS_OPTIONS, CONDITIONS_OPTIONS,
  } from '$lib/stores/fournisseurs.store';
  import { produitsStore } from '$lib/stores/produits.store';

  interface Props {
    onShowToast: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void;
    onNavigate: (route: string) => void;
  }
  let { onShowToast, onNavigate }: Props = $props();

  // ── Constantes ──────────────────────────────────────────────────────────
  const PAGE_SIZE = 24;

  // ── État ────────────────────────────────────────────────────────────────
  let search          = $state('');
  let filterPays      = $state('');
  let filterCategorie = $state<CategorieMetier | ''>('');
  let filterTheme     = $state('');
  let filterNote      = $state(0);             // 0 = tous, N = note ≥ N
  let sortBy          = $state<'nom' | 'note' | 'date'>('nom');
  let page            = $state(1);
  let showImport      = $state(false);
  let csvText         = $state('');
  let drawerFournId   = $state<string | null>(null);
  let drawerEditing   = $state(false);
  let drawerDraft     = $state<Fournisseur | null>(null);
  let addingContact   = $state(false);
  let contactDraft    = $state<Omit<ContactFournisseur, 'id'>>({ nom: '', role: '', email: '', wechat: '', tel: '' });
  let confirmDeleteId  = $state<string | null>(null);

  // ── État catalogue produits ──────────────────────────────────────────────
  let drawerTab        = $state<'identite' | 'contacts' | 'catalogue'>('identite');
  let editingProduitId = $state<string | null>(null);
  let editProduitDraft = $state<ProduitFournisseur | null>(null);
  let newProduitDraft  = $state<Partial<Omit<ProduitFournisseur, 'id' | 'fournisseur_id' | 'created_at' | 'updated_at'>> | null>(null);

  // ── Import catalogue → Liste ─────────────────────────────────────────────
  let selectedCatalogueIds = $state<Set<string>>(new Set());
  let showImportListeModal  = $state(false);
  let importTargetListeId   = $state('');

  function toggleCatalogueSelect(id: string) {
    const next = new Set(selectedCatalogueIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    selectedCatalogueIds = next;
  }

  function importCatalogueToListe() {
    if (!importTargetListeId || selectedCatalogueIds.size === 0) return;
    const listes = $produitsStore;
    const liste = listes.find(l => l.id === importTargetListeId);
    if (!liste || !drawerFourn) return;
    let count = 0;
    for (const id of selectedCatalogueIds) {
      const fp = drawerFourn.produits.find(p => p.id === id);
      if (!fp) continue;
      produitsStore.addProduit(importTargetListeId, {
        ref:          fp.ref ?? '',
        description:  fp.description || fp.nom || '',
        devise:       fp.devise ?? 'CNY',
        pa_devise:    fp.pa ?? 0,
        moq:          fp.moq ?? null,
        dim_l_cm:     fp.dim_l_cm ?? null,
        dim_l2_cm:    fp.dim_l2_cm ?? null,
        dim_h_cm:     fp.dim_h_cm ?? null,
        poids_brut_kg: fp.poids_brut_kg ?? null,
        cbm_carton:   fp.cbm_carton ?? null,
        notes:        fp.notes ?? '',
        qte_carton:   null, marge: null, qte_unite_ctn: null,
        shape: null, gout: null, taille: null, hs_code: null, fragile: false,
      });
      count++;
    }
    onShowToast(`${count} produit${count > 1 ? 's' : ''} ajouté${count > 1 ? 's' : ''} à «${liste.titre}»`, 'success');
    selectedCatalogueIds = new Set();
    showImportListeModal = false;
    importTargetListeId  = '';
  }

  // ── Dérivés ─────────────────────────────────────────────────────────────
  const fournisseurs = $derived($fournisseursStore);
  const listes       = $derived($produitsStore);

  const filtered = $derived.by(() => {
    let list = fournisseurs;
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(f =>
        f.nom.toLowerCase().includes(q) ||
        f.ref.toLowerCase().includes(q) ||
        f.ville.toLowerCase().includes(q) ||
        f.specialite.toLowerCase().includes(q) ||
        f.contacts.some(c => c.nom.toLowerCase().includes(q))
      );
    }
    if (filterPays) list = list.filter(f => f.pays === filterPays);
    if (filterCategorie) {
      list = list.filter(f => f.categorie === filterCategorie);
    } else if (filterTheme && THEMES[filterTheme]) {
      const cats = THEMES[filterTheme];
      list = list.filter(f => cats.includes(f.categorie));
    }
    if (filterNote > 0) list = list.filter(f => (f.note ?? 0) >= filterNote);
    if (sortBy === 'nom')  list = [...list].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    else if (sortBy === 'note') list = [...list].sort((a, b) => (b.note ?? 0) - (a.note ?? 0));
    else list = [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    return list;
  });

  const totalPages  = $derived(Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  const pageItems   = $derived(filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
  const drawerFourn = $derived(drawerFournId ? (fournisseurs.find(f => f.id === drawerFournId) ?? null) : null);
  /** Fournisseur affiché dans le drawer (draft si édition, sinon live depuis store) */
  const drawerF     = $derived(drawerEditing && drawerDraft ? drawerDraft : drawerFourn);
  const listesLiees = $derived(drawerFourn ? listes.filter(l => l.fournisseur_id === drawerFourn.id) : []);

  /** Comptage par catégorie pour les badges dans la sidebar */
  const catCounts = $derived.by(() => {
    const counts: Partial<Record<CategorieMetier, number>> = {};
    for (const f of fournisseurs) {
      counts[f.categorie] = (counts[f.categorie] ?? 0) + 1;
    }
    return counts;
  });

  // Reset page à chaque changement de filtre
  $effect(() => {
    void (search + filterPays + filterCategorie + filterTheme + String(filterNote) + sortBy);
    page = 1;
  });

  // ── Helpers ─────────────────────────────────────────────────────────────
  function paysFlag(code: string): string {
    return PAYS_OPTIONS.find(p => p.code === code)?.label.split(' ')[0] ?? '🌍';
  }
  function fmt(dt: string): string {
    return new Date(dt).toLocaleDateString('fr-FR');
  }
  function isFiltered(): boolean {
    return !!(search || filterPays || filterCategorie || filterTheme || filterNote > 0);
  }

  // ── Navigation thèmes / catégories ──────────────────────────────────────
  function selectTheme(t: string) {
    filterTheme = filterTheme === t ? '' : t;
    filterCategorie = '';
  }
  function selectCategorie(c: CategorieMetier) {
    filterCategorie = filterCategorie === c ? '' : c;
    filterTheme = '';
  }
  function clearFilters() {
    search = ''; filterPays = ''; filterCategorie = ''; filterTheme = ''; filterNote = 0; sortBy = 'nom';
  }

  // ── Drawer ──────────────────────────────────────────────────────────────
  function openDrawer(id: string) {
    drawerFournId        = id;
    drawerEditing        = false;
    drawerDraft          = null;
    addingContact        = false;
    confirmDeleteId      = null;
    selectedCatalogueIds = new Set();
    contactDraft     = { nom: '', role: '', email: '', wechat: '', tel: '' };
    drawerTab        = 'identite';
    editingProduitId = null;
    editProduitDraft = null;
    newProduitDraft  = null;
  }
  function closeDrawer() {
    if (drawerEditing) stopEdit(false);
    editingProduitId = null;
    editProduitDraft = null;
    newProduitDraft  = null;
    drawerFournId    = null;
  }
  function startEdit() {
    if (!drawerFourn) return;
    drawerDraft   = structuredClone(drawerFourn);
    drawerEditing = true;
  }
  function stopEdit(save: boolean) {
    if (save && drawerDraft) {
      const { id, created_at, contacts: _ct, produits: _pr, ...rest } = drawerDraft;
      fournisseursStore.update(id, rest);
      onShowToast('Fournisseur sauvegardé', 'success');
    }
    drawerEditing = false;
    drawerDraft   = null;
  }

  // ── CRUD fournisseur ─────────────────────────────────────────────────────
  function creerFournisseur() {
    const f        = fournisseursStore.add({});
    drawerFournId  = f.id;
    drawerDraft    = structuredClone(f);
    drawerEditing  = true;
    addingContact  = false;
    contactDraft   = { nom: '', role: '', email: '', wechat: '', tel: '' };
    onShowToast('Nouveau fournisseur créé', 'success');
  }
  function deleteFournisseur(id: string) {
    fournisseursStore.remove(id);
    if (drawerFournId === id) drawerFournId = null;
    confirmDeleteId = null;
    onShowToast('Fournisseur supprimé', 'info');
  }

  // ── Contacts ─────────────────────────────────────────────────────────────
  function submitContact() {
    if (!drawerFourn || !contactDraft.nom.trim()) return;
    fournisseursStore.addContact(drawerFourn.id, contactDraft);
    contactDraft  = { nom: '', role: '', email: '', wechat: '', tel: '' };
    addingContact = false;
    onShowToast('Contact ajouté', 'success');
  }
  function setNote(n: number) {
    if (!drawerEditing || !drawerDraft) return;
    drawerDraft.note = drawerDraft.note === n ? null : n;
  }

  // ── Export CSV ───────────────────────────────────────────────────────────
  async function handleExportCsv() {
    const source = filtered.length ? filtered : fournisseurs;
    if (!source.length) {
      onShowToast('Aucun fournisseur à exporter', 'warning');
      return;
    }
    const headers = [
      'ref', 'nom', 'pays', 'ville', 'province', 'categorie', 'specialite',
      'incoterms', 'conditions_paiement', 'delai_production_jours', 'note', 'notes',
      'contact_nom', 'contact_role', 'contact_email', 'contact_wechat', 'contact_tel',
    ];
    const escape = (v: string | number | null | undefined) => {
      const s = v == null ? '' : String(v);
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows: string[] = [headers.join(',')];
    for (const f of source) {
      const base = [
        f.ref, f.nom, f.pays, f.ville, f.province, f.categorie, f.specialite,
        f.incoterms, f.conditions_paiement, f.delai_production_jours, f.note ?? '', f.notes,
      ].map(escape);
      if (f.contacts.length === 0) {
        rows.push([...base, '', '', '', '', ''].join(','));
      } else {
        for (const c of f.contacts) {
          rows.push([...base, c.nom, c.role, c.email, c.wechat, c.tel].map(escape).join(','));
        }
      }
    }
    const csv = rows.join('\n');
    const filename = `fournisseurs_${new Date().toISOString().slice(0, 10)}.csv`;
    if (IS_TAURI) {
      try {
        const dir = await getAppDataDir();
        await writeTextFile(dir + '/' + filename, csv);
        onShowToast(`Export CSV sauvegardé : ${filename}`, 'success');
      } catch {
        onShowToast('Erreur lors de l\'export CSV', 'error');
      }
    } else {
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      onShowToast(`${source.length} fournisseur(s) exporté(s)`, 'success');
    }
  }

  // ── Export Excel ─────────────────────────────────────────────────────────
  let exportingExcel = $state(false);

  async function handleExportExcel() {
    const source = filtered.length ? filtered : fournisseurs;
    if (!source.length) {
      onShowToast('Aucun fournisseur à exporter', 'warning');
      return;
    }
    exportingExcel = true;
    try {
      const bytes    = writeFournisseursExcel(source);
      const filename = `fournisseurs_${new Date().toISOString().slice(0, 10)}.xlsx`;
      const path     = await saveExcelFile(bytes, filename);
      onShowToast(`Export enregistré : ${path}`, 'success');
    } catch {
      onShowToast("Erreur lors de l'export Excel", 'error');
    } finally {
      exportingExcel = false;
    }
  }

  // ── Catalogue produits ────────────────────────────────────────────────────
  function startNewProduit() {
    newProduitDraft  = { ref: '', nom: '', description: '', photo: null, pa: null, devise: 'CNY', moq: null, dim_l_cm: null, dim_l2_cm: null, dim_h_cm: null, poids_brut_kg: null, cbm_carton: null, notes: '' };
    editingProduitId = null;
    editProduitDraft = null;
  }
  function cancelNewProduit() { newProduitDraft = null; }
  function submitNewProduit() {
    if (!drawerFourn || !newProduitDraft || !newProduitDraft.nom?.trim()) return;
    fournisseursStore.addProduit(drawerFourn.id, {
      ref: newProduitDraft.ref ?? '', nom: newProduitDraft.nom,
      description: newProduitDraft.description ?? '', photo: newProduitDraft.photo ?? null,
      pa: newProduitDraft.pa ?? null, devise: newProduitDraft.devise ?? 'CNY',
      moq: newProduitDraft.moq ?? null,
      dim_l_cm: newProduitDraft.dim_l_cm ?? null, dim_l2_cm: newProduitDraft.dim_l2_cm ?? null,
      dim_h_cm: newProduitDraft.dim_h_cm ?? null, poids_brut_kg: newProduitDraft.poids_brut_kg ?? null,
      cbm_carton: newProduitDraft.cbm_carton ?? null, notes: newProduitDraft.notes ?? '',
    });
    newProduitDraft = null;
    onShowToast('Produit ajouté', 'success');
  }
  function startEditProduit(id: string) {
    const prod = drawerFourn?.produits.find(p => p.id === id);
    if (!prod) return;
    editingProduitId = id;
    editProduitDraft = structuredClone(prod);
    newProduitDraft  = null;
  }
  function cancelEditProduit() { editingProduitId = null; editProduitDraft = null; }
  function saveEditProduit() {
    if (!drawerFourn || !editProduitDraft || !editingProduitId) return;
    fournisseursStore.updateProduit(drawerFourn.id, editingProduitId, editProduitDraft);
    editingProduitId = null;
    editProduitDraft = null;
    onShowToast('Produit modifié', 'success');
  }
  function removeProduit(produitId: string) {
    if (!drawerFourn) return;
    fournisseursStore.removeProduit(drawerFourn.id, produitId);
    onShowToast('Produit supprimé', 'info');
  }
  async function handlePhotoUpload(e: Event, target: 'new' | 'edit') {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { onShowToast('Photo trop grande (max 2 Mo)', 'warning'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const b64 = reader.result as string;
      if (target === 'new' && newProduitDraft)  newProduitDraft  = { ...newProduitDraft,  photo: b64 };
      if (target === 'edit' && editProduitDraft) editProduitDraft = { ...editProduitDraft, photo: b64 };
    };
    reader.readAsDataURL(file);
  }

  // ── Import CSV ───────────────────────────────────────────────────────────
  function parseAndImportCsv() {
    const lines = csvText.trim().split('\n').filter(l => l.trim());
    if (!lines.length) return;
    const firstLow = lines[0].toLowerCase();
    const hasHeader = firstLow.includes('nom') || firstLow.includes('name') || firstLow.startsWith('#');
    const data = hasHeader ? lines.slice(1) : lines;
    let imported = 0;
    for (const line of data) {
      const cols = line.split(',').map(s => s.trim().replace(/^"|"$/g, ''));
      const [nom, pays, ville, province, categorie, specialite, incoterms, cond, delai, note] = cols;
      if (!nom) continue;
      fournisseursStore.add({
        nom,
        pays:                    pays     || 'CN',
        ville:                   ville    || '',
        province:                province || '',
        categorie:               (categorie as CategorieMetier) || 'autre',
        specialite:              specialite || '',
        incoterms:               (incoterms  as Fournisseur['incoterms'])             || 'FOB',
        conditions_paiement:     (cond       as Fournisseur['conditions_paiement'])   || 'TT_30_70',
        delai_production_jours:  delai  ? (parseInt(delai)  || null) : null,
        note:                    note   ? (parseInt(note)   || null) : null,
      });
      imported++;
    }
    csvText    = '';
    showImport = false;
    onShowToast(`${imported} fournisseur(s) importé(s)`, 'success');
  }
</script>

<!-- ══════════════════════════════════════════════════════════════════════════
     LAYOUT PRINCIPAL (catalogue fournisseurs)
     ══════════════════════════════════════════════════════════════════════════ -->
<div class="flex flex-col h-full overflow-hidden relative bg-[var(--color-bg)]">

  <!-- ── BARRE SUPÉRIEURE ──────────────────────────────────────────────────── -->
  <header class="shrink-0 flex flex-col border-b border-[var(--color-border)] bg-[var(--color-surface)]">
    <!-- Row 1: Title + actions -->
    <div class="h-14 flex items-center justify-between px-6">
      <div class="flex items-center gap-3">
        <div class="w-1 h-7 rounded-full bg-[var(--color-primary)]"></div>
        <h1 class="text-lg font-bold text-[var(--color-text)]">Fournisseurs</h1>
        <span class="text-[11px] tabular-nums font-semibold text-[var(--color-primary)] bg-[var(--color-primary)]/10 px-2 py-0.5 rounded-full">
          {fournisseurs.length}
        </span>
      </div>

      <div class="flex items-center gap-2">
        <!-- Export CSV -->
        <button
          onclick={handleExportCsv}
          title="Exporter les fournisseurs filtrés en CSV"
          class="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg
                 border border-[var(--color-border)] text-[var(--color-muted)]
                 hover:text-[var(--color-text)] hover:border-[var(--color-primary)]/50 transition-colors"
        >
          <Download size={13} /> CSV
        </button>

        <!-- Export Excel -->
        <button
          onclick={() => void handleExportExcel()}
          disabled={exportingExcel}
          title="Exporter les fournisseurs filtrés en Excel"
          class="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg
                 border border-[var(--color-border)] text-[var(--color-muted)]
                 hover:text-[var(--color-text)] hover:border-[var(--color-success)]/50
                 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {#if exportingExcel}
            <span class="inline-block w-3 h-3 border-2 border-[var(--color-border)] border-t-[var(--color-success)] rounded-full animate-spin"></span>
          {:else}
            <FileSpreadsheet size={13} class="text-[var(--color-success)]" />
          {/if}
          Excel
        </button>

        <!-- Import CSV -->
        <button
          onclick={() => (showImport = true)}
          class="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg
                 border border-[var(--color-border)] text-[var(--color-muted)]
                 hover:text-[var(--color-text)] hover:border-[var(--color-primary)]/50 transition-colors"
        >
          <Upload size={13} /> Import CSV
        </button>

        <!-- Nouveau fournisseur -->
        <button
          onclick={creerFournisseur}
          class="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg
                 bg-[var(--color-primary)] text-white hover:opacity-90 transition-opacity"
        >
          <Plus size={13} /> Nouveau
        </button>
      </div>
    </div>

    <!-- Row 2: Filters bar -->
    <div class="flex items-center gap-2 px-6 py-2 bg-[var(--color-bg)]/50">
      <!-- Recherche -->
      <div class="relative flex-1 max-w-64">
        <Search size={13} class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)] pointer-events-none" />
        <input
          type="text"
          bind:value={search}
          placeholder="Nom, ref, ville, spécialité..."
          class="w-full pl-8 pr-3 py-1.5 text-xs bg-[var(--color-card)] border border-[var(--color-border)]
                 rounded-lg text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]
                 focus:border-[var(--color-primary)] transition-all"
        />
      </div>

      <!-- Filtre Pays -->
      <select
        bind:value={filterPays}
        class="px-2 py-1.5 text-xs bg-[var(--color-card)] border border-[var(--color-border)]
               rounded-lg text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
      >
        <option value="">Tous les pays</option>
        {#each PAYS_OPTIONS as p}
          <option value={p.code}>{p.label}</option>
        {/each}
      </select>

      <!-- Filtre Note -->
      <select
        bind:value={filterNote}
        class="px-2 py-1.5 text-xs bg-[var(--color-card)] border border-[var(--color-border)]
               rounded-lg text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
      >
        <option value={0}>Toutes notes</option>
        <option value={4}>4+ étoiles</option>
        <option value={3}>3+ étoiles</option>
        <option value={2}>2+ étoiles</option>
      </select>

      <!-- Tri -->
      <select
        bind:value={sortBy}
        class="px-2 py-1.5 text-xs bg-[var(--color-card)] border border-[var(--color-border)]
               rounded-lg text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
      >
        <option value="nom">Tri : Nom</option>
        <option value="note">Tri : Note</option>
        <option value="date">Tri : Date</option>
      </select>

      <!-- Reset filtres -->
      {#if isFiltered()}
        <button
          onclick={clearFilters}
          class="px-2 py-1.5 text-xs rounded-lg border border-[var(--color-danger)]/30
                 text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 transition-colors"
        >
          <X size={12} class="inline" /> Réinitialiser
        </button>
      {/if}
    </div>
  </header>

  <!-- ── CORPS : sidebar thèmes + grille cartes ─────────────────────────── -->
  <div class="flex flex-1 overflow-hidden">

    <!-- SIDEBAR THÈMES (gauche) ─────────────────────────────────────────── -->
    <aside class="w-44 shrink-0 overflow-y-auto bg-[var(--color-surface)] border-r border-[var(--color-border)] py-2">

      <!-- Tous -->
      <button
        onclick={clearFilters}
        class="w-full flex items-center gap-2 px-3 py-2 text-xs rounded-lg mx-1 transition-colors
               {!filterCategorie && !filterTheme
                 ? 'bg-[var(--color-primary)]/10 text-[var(--color-primary)] font-semibold'
                 : 'text-[var(--color-muted)] hover:bg-[var(--color-card)] hover:text-[var(--color-text)]'}"
        style="width: calc(100% - 8px)"
      >
        <span>🏭</span>
        <span class="flex-1">Tous</span>
        <span class="text-[10px] tabular-nums">{fournisseurs.length}</span>
      </button>

      <div class="mx-3 my-2 border-t border-[var(--color-border)]/50"></div>

      <!-- Thèmes et catégories -->
      {#each Object.entries(THEMES) as [theme, cats]}
        {@const themeCount = cats.reduce((s, c) => s + (catCounts[c] ?? 0), 0)}
        {#if themeCount > 0 || fournisseurs.length === 0}
          <!-- Titre thème -->
          <button
            onclick={() => selectTheme(theme)}
            class="w-full flex items-center gap-1 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide
                   rounded-lg mx-1 transition-colors
                   {filterTheme === theme
                     ? 'text-[var(--color-primary)] bg-[var(--color-primary)]/8'
                     : 'text-[var(--color-muted2)] hover:text-[var(--color-muted)]'}"
            style="width: calc(100% - 8px)"
          >
            <span class="flex-1 text-left">{theme}</span>
            <span class="tabular-nums">{themeCount}</span>
          </button>

          <!-- Catégories du thème -->
          {#each cats as cat}
            {@const count = catCounts[cat] ?? 0}
            {#if count > 0 || fournisseurs.length === 0}
              <button
                onclick={() => selectCategorie(cat)}
                class="w-full flex items-center gap-1.5 pl-5 pr-3 py-1 text-[11px] rounded-lg mx-1 transition-colors
                       {filterCategorie === cat
                         ? 'bg-[var(--color-primary)]/10 text-[var(--color-primary)] font-medium'
                         : 'text-[var(--color-muted)] hover:bg-[var(--color-card)] hover:text-[var(--color-text)]'}"
                style="width: calc(100% - 8px)"
              >
                <span>{CATEGORIES[cat].emoji}</span>
                <span class="flex-1 truncate">{CATEGORIES[cat].label}</span>
                <span class="text-[10px] tabular-nums shrink-0">{count}</span>
              </button>
            {/if}
          {/each}
        {/if}
      {/each}
    </aside>

    <!-- ZONE PRINCIPALE : cartes + pagination ──────────────────────────── -->
    <main class="flex-1 overflow-y-auto flex flex-col">

      <!-- Barre de résultats -->
      <div class="shrink-0 flex items-center justify-between px-4 py-2
                  border-b border-[var(--color-border)]/50 bg-[var(--color-bg)]">
        <p class="text-xs text-[var(--color-muted)]">
          {#if isFiltered()}
            <strong class="text-[var(--color-text)]">{filtered.length}</strong> résultat{filtered.length > 1 ? 's' : ''}
            sur {fournisseurs.length} fournisseur{fournisseurs.length > 1 ? 's' : ''}
          {:else}
            <strong class="text-[var(--color-text)]">{fournisseurs.length}</strong>
            fournisseur{fournisseurs.length > 1 ? 's' : ''}
          {/if}
          {#if filterCategorie}
            · {CATEGORIES[filterCategorie].emoji} {CATEGORIES[filterCategorie].label}
          {:else if filterTheme}
            · {filterTheme}
          {/if}
        </p>
        <!-- Pagination haut -->
        {#if totalPages > 1}
          <div class="flex items-center gap-1">
            <button
              onclick={() => { page = Math.max(1, page - 1); }}
              disabled={page === 1}
              class="p-1 rounded text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30"
            ><ChevronLeft size={14} /></button>
            <span class="text-xs text-[var(--color-muted)] px-1">{page} / {totalPages}</span>
            <button
              onclick={() => { page = Math.min(totalPages, page + 1); }}
              disabled={page === totalPages}
              class="p-1 rounded text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30"
            ><ChevronRightIcon size={14} /></button>
          </div>
        {/if}
      </div>

      <!-- Grille cartes de visite -->
      {#if fournisseurs.length === 0}
        <!-- Empty state global -->
        <div class="flex flex-col items-center justify-center flex-1 gap-4">
          <div class="w-16 h-16 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]
                      flex items-center justify-center text-[var(--color-muted)]">
            <Package size={28} />
          </div>
          <div class="text-center">
            <p class="text-sm font-semibold text-[var(--color-text)] mb-1">Aucun fournisseur</p>
            <p class="text-xs text-[var(--color-muted)]">Créez votre premier fournisseur ou importez un CSV</p>
          </div>
          <div class="flex gap-2">
            <button
              onclick={() => (showImport = true)}
              class="flex items-center gap-1.5 px-4 py-2 text-sm rounded-lg border border-[var(--color-border)]
                     text-[var(--color-muted)] hover:text-[var(--color-text)] transition-colors"
            >
              <Upload size={15} /> Importer CSV
            </button>
            <button
              onclick={creerFournisseur}
              class="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg
                     bg-[var(--color-primary)] text-white hover:opacity-90 transition-opacity"
            >
              <Plus size={15} /> Nouveau fournisseur
            </button>
          </div>
        </div>

      {:else if filtered.length === 0}
        <!-- No results -->
        <div class="flex flex-col items-center justify-center flex-1 gap-3">
          <p class="text-sm text-[var(--color-muted)]">Aucun fournisseur ne correspond</p>
          <button onclick={clearFilters} class="text-xs text-[var(--color-primary)] hover:underline">
            Réinitialiser les filtres
          </button>
        </div>

      {:else}
        <!-- Grille de cartes -->
        <div class="p-4 grid grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 content-start">
          {#each pageItems as f (f.id)}
            {@const cat = CATEGORIES[f.categorie]}
            <button
              onclick={() => openDrawer(f.id)}
              class="text-left rounded-xl border border-[var(--color-border)] overflow-hidden
                     bg-[var(--color-card)] hover:border-[var(--color-primary)]/50
                     hover:shadow-lg hover:-translate-y-0.5 transition-all duration-150
                     {drawerFournId === f.id ? 'border-[var(--color-primary)] shadow-md ring-1 ring-[var(--color-primary)]/20' : ''}"
            >
              <!-- Barre de couleur catégorie -->
              <div class="h-1.5 w-full" style="background-color: {cat.color}"></div>

              <!-- Corps de la carte -->
              <div class="p-4">
                <!-- Ligne 1 : nom + ref + note -->
                <div class="flex items-start justify-between gap-2 mb-1.5">
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-bold text-[var(--color-text)] truncate leading-tight">{f.nom}</p>
                    <p class="text-[10px] text-[var(--color-muted)] font-mono mt-0.5">{f.ref}</p>
                  </div>
                  {#if f.note}
                    <span class="shrink-0 text-xs" style="color: var(--color-warning)">
                      {'★'.repeat(f.note)}{'☆'.repeat(5 - f.note)}
                    </span>
                  {/if}
                </div>

                <!-- Ligne 2 : localisation -->
                <p class="text-xs text-[var(--color-muted)] mb-2 truncate">
                  {paysFlag(f.pays)} {[f.ville, f.province].filter(Boolean).join(', ') || (PAYS_OPTIONS.find(p => p.code === f.pays)?.label ?? f.pays)}
                </p>

                <!-- Badge catégorie -->
                <div class="mb-2.5">
                  <span
                    class="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium"
                    style="background-color: {cat.color}1a; color: {cat.color}"
                  >
                    {cat.emoji} {cat.label}
                  </span>
                </div>

                <!-- Spécialité -->
                <p class="text-[11px] text-[var(--color-muted2)] line-clamp-2 min-h-[2.4em] leading-snug mb-3">
                  {f.specialite || '—'}
                </p>

                <!-- Contact principal -->
                {#if f.contacts.length > 0}
                  <p class="text-[10px] text-[var(--color-muted)] truncate">
                    👤 {f.contacts[0].nom}
                    {#if f.contacts[0].email}· {f.contacts[0].email}{/if}
                  </p>
                {:else}
                  <p class="text-[10px] text-[var(--color-border)] italic">Aucun contact</p>
                {/if}
              </div>

              <!-- Pied de carte : incoterms + délai + contacts -->
              <div class="px-4 py-2 border-t border-[var(--color-border)]/50
                          bg-[var(--color-surface)]/60 flex items-center gap-2 flex-wrap">
                <span
                  class="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded
                         bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
                >
                  {f.incoterms}
                </span>
                {#if f.delai_production_jours}
                  <span class="text-[10px] text-[var(--color-muted)]">⏱ {f.delai_production_jours}j</span>
                {/if}
                {#if f.contacts.length > 1}
                  <span class="text-[10px] text-[var(--color-muted)] ml-auto">
                    {f.contacts.length} contacts
                  </span>
                {/if}
              </div>
            </button>
          {/each}
        </div>

        <!-- Pagination bas -->
        {#if totalPages > 1}
          <div class="shrink-0 flex items-center justify-center gap-2 py-4 border-t border-[var(--color-border)]/50">
            <button
              onclick={() => { page = 1; }}
              disabled={page === 1}
              class="px-2 py-1 text-xs rounded border border-[var(--color-border)]
                     text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30 transition-colors"
            >«</button>
            <button
              onclick={() => { page = Math.max(1, page - 1); }}
              disabled={page === 1}
              class="p-1 rounded text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30"
            ><ChevronLeft size={16} /></button>

            <!-- Pages visibles -->
            {#each Array.from({ length: totalPages }, (_, i) => i + 1) as p}
              {#if p === 1 || p === totalPages || Math.abs(p - page) <= 2}
                <button
                  onclick={() => { page = p; }}
                  class="w-7 h-7 text-xs rounded-lg font-medium transition-colors
                         {page === p
                           ? 'bg-[var(--color-primary)] text-white'
                           : 'text-[var(--color-muted)] hover:bg-[var(--color-card)] hover:text-[var(--color-text)]'}"
                >{p}</button>
              {:else if Math.abs(p - page) === 3}
                <span class="text-xs text-[var(--color-muted)]">…</span>
              {/if}
            {/each}

            <button
              onclick={() => { page = Math.min(totalPages, page + 1); }}
              disabled={page === totalPages}
              class="p-1 rounded text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30"
            ><ChevronRightIcon size={16} /></button>
            <button
              onclick={() => { page = totalPages; }}
              disabled={page === totalPages}
              class="px-2 py-1 text-xs rounded border border-[var(--color-border)]
                     text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30 transition-colors"
            >»</button>
          </div>
        {/if}
      {/if}
    </main>
  </div>

  <!-- ══════════════════════════════════════════════════════════════════════
       DRAWER — Fiche détail fournisseur (glisse depuis la droite)
       ══════════════════════════════════════════════════════════════════════ -->
  {#if drawerF}
    {@const f = drawerF}

    <!-- Fond semi-transparent (clic ferme) -->
    <button
      class="absolute inset-0 bg-black/20 z-10"
      onclick={closeDrawer}
      aria-label="Fermer"
    ></button>

    <!-- Panneau drawer -->
    <aside
      class="absolute inset-y-0 right-0 w-[520px] z-20 flex flex-col
             bg-[var(--color-surface)] border-l border-[var(--color-border)] shadow-2xl"
    >

      <!-- En-tête drawer -->
      <div class="shrink-0 flex items-center gap-3 px-4 py-3 border-b border-[var(--color-border)]
                  bg-[var(--color-surface)]/90 backdrop-blur">
        <!-- Indicateur couleur catégorie -->
        <div
          class="w-3 h-10 rounded-full shrink-0"
          style="background-color: {CATEGORIES[f.categorie].color}"
        ></div>
        <div class="min-w-0 flex-1">
          <p class="text-[10px] text-[var(--color-muted)] font-mono">{f.ref}</p>
          <h2 class="text-sm font-bold text-[var(--color-text)] truncate">{f.nom}</h2>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          {#if drawerEditing}
            <button
              onclick={() => stopEdit(false)}
              class="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg
                     border border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]"
            ><X size={11} /> Annuler</button>
            <button
              onclick={() => stopEdit(true)}
              class="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg
                     bg-[var(--color-success)] text-white hover:opacity-90"
            ><Check size={11} /> Enregistrer</button>
          {:else}
            <button
              onclick={startEdit}
              class="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg
                     border border-[var(--color-border)] text-[var(--color-muted)]
                     hover:text-[var(--color-text)] hover:border-[var(--color-primary)]/50"
            ><Edit3 size={11} /> Modifier</button>
            {#if confirmDeleteId === f.id}
              <button
                onclick={() => deleteFournisseur(f.id)}
                class="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--color-danger)] text-white"
              >Confirmer</button>
              <button
                onclick={() => (confirmDeleteId = null)}
                class="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-text)]"
              ><X size={12} /></button>
            {:else}
              <button
                onclick={() => (confirmDeleteId = f.id)}
                class="p-1.5 rounded text-[var(--color-muted)] hover:text-[var(--color-danger)] transition-colors"
              ><Trash2 size={14} /></button>
            {/if}
          {/if}
          <button
            onclick={closeDrawer}
            class="p-1.5 rounded text-[var(--color-muted)] hover:text-[var(--color-text)] ml-1"
          ><X size={16} /></button>
        </div>
      </div>

      <!-- Onglets drawer -->
      <nav class="shrink-0 flex border-b border-[var(--color-border)] bg-[var(--color-surface)] px-1">
        {#each [
          { key: 'identite',  label: 'Identité' },
          { key: 'contacts',  label: `Contacts (${drawerFourn?.contacts.length ?? 0})` },
          { key: 'catalogue', label: `Catalogue (${drawerFourn?.produits.length ?? 0})` },
        ] as tab (tab.key)}
          <button
            onclick={() => (drawerTab = tab.key as typeof drawerTab)}
            class="px-3 py-2.5 text-xs font-medium border-b-2 transition-colors
                   {drawerTab === tab.key
                     ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                     : 'border-transparent text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
          >{tab.label}</button>
        {/each}
      </nav>

      <!-- Corps scrollable du drawer -->
      <div class="flex-1 overflow-y-auto px-4 py-4 space-y-5">

        {#if drawerTab === 'identite'}
        <!-- Section Identité -->
        <section class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 space-y-3">
          <h3 class="text-[10px] font-semibold text-[var(--color-muted2)] uppercase tracking-wide">Identité</h3>

          <!-- Nom -->
          <div>
            <span class="dlabel">Nom du fournisseur</span>
            {#if drawerEditing && drawerDraft}
              <input bind:value={drawerDraft.nom} class="field" />
            {:else}
              <p class="text-sm font-semibold text-[var(--color-text)]">{f.nom}</p>
            {/if}
          </div>

          <div class="grid grid-cols-2 gap-3">
            <!-- Pays -->
            <div>
              <span class="dlabel">Pays</span>
              {#if drawerEditing && drawerDraft}
                <select bind:value={drawerDraft.pays} class="field">
                  {#each PAYS_OPTIONS as p}<option value={p.code}>{p.label}</option>{/each}
                </select>
              {:else}
                <p class="text-sm text-[var(--color-text)]">
                  {PAYS_OPTIONS.find(p => p.code === f.pays)?.label ?? f.pays}
                </p>
              {/if}
            </div>
            <!-- Ville -->
            <div>
              <span class="dlabel">Ville</span>
              {#if drawerEditing && drawerDraft}
                <input bind:value={drawerDraft.ville} placeholder="ex: Yiwu" class="field" />
              {:else}
                <p class="text-sm text-[var(--color-text)]">{f.ville || '—'}</p>
              {/if}
            </div>
            <!-- Province -->
            <div>
              <span class="dlabel">Province / Région</span>
              {#if drawerEditing && drawerDraft}
                <input bind:value={drawerDraft.province} placeholder="ex: Zhejiang" class="field" />
              {:else}
                <p class="text-sm text-[var(--color-text)]">{f.province || '—'}</p>
              {/if}
            </div>
            <!-- Catégorie -->
            <div>
              <span class="dlabel">Catégorie métier</span>
              {#if drawerEditing && drawerDraft}
                <select bind:value={drawerDraft.categorie} class="field">
                  {#each Object.entries(CATEGORIES) as [key, cat]}
                    <option value={key}>{cat.emoji} {cat.label}</option>
                  {/each}
                </select>
              {:else}
                <span
                  class="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium"
                  style="background-color: {CATEGORIES[f.categorie].color}1a; color: {CATEGORIES[f.categorie].color}"
                >
                  {CATEGORIES[f.categorie].emoji} {CATEGORIES[f.categorie].label}
                </span>
              {/if}
            </div>
          </div>

          <!-- Spécialité -->
          <div>
            <span class="dlabel">Spécialité produits</span>
            {#if drawerEditing && drawerDraft}
              <input bind:value={drawerDraft.specialite} placeholder="ex: Boissons, confiseries, jus de fruits…" class="field" />
            {:else}
              <p class="text-sm text-[var(--color-text)]">{f.specialite || '—'}</p>
            {/if}
          </div>

          <!-- Note -->
          <div>
            <span class="dlabel">Note qualité</span>
            <div class="flex items-center gap-0.5 mt-1">
              {#each [1, 2, 3, 4, 5] as n}
                <button
                  onclick={() => setNote(n)}
                  disabled={!drawerEditing}
                  class="text-2xl transition-colors disabled:cursor-default leading-none"
                  style="color: {(f.note ?? 0) >= n ? 'var(--color-warning)' : 'var(--color-border)'}"
                >★</button>
              {/each}
              <span class="ml-2 text-xs text-[var(--color-muted)]">
                {f.note ? `${f.note}/5` : 'Non noté'}
              </span>
            </div>
          </div>
        </section>

        <!-- Section Conditions commerciales -->
        <section class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4 space-y-3">
          <h3 class="text-[10px] font-semibold text-[var(--color-muted2)] uppercase tracking-wide">Conditions commerciales</h3>
          <div class="grid grid-cols-2 gap-3">
            <!-- Incoterms -->
            <div>
              <span class="dlabel">Incoterms</span>
              {#if drawerEditing && drawerDraft}
                <select bind:value={drawerDraft.incoterms} class="field">
                  {#each INCOTERMS_OPTIONS as opt}
                    <option value={opt.value}>{opt.label} — {opt.desc}</option>
                  {/each}
                </select>
              {:else}
                {@const inc = INCOTERMS_OPTIONS.find(o => o.value === f.incoterms)}
                <p class="text-sm font-bold text-[var(--color-primary)]">{f.incoterms}</p>
                <p class="text-[10px] text-[var(--color-muted)] leading-snug">{inc?.desc ?? ''}</p>
              {/if}
            </div>
            <!-- Délai production -->
            <div>
              <span class="dlabel">Délai production (jours)</span>
              {#if drawerEditing && drawerDraft}
                <input
                  type="number" min="0" max="365"
                  bind:value={drawerDraft.delai_production_jours}
                  placeholder="ex: 30"
                  class="field"
                />
              {:else}
                <p class="text-sm text-[var(--color-text)]">
                  {f.delai_production_jours ? `${f.delai_production_jours} jours` : '—'}
                </p>
              {/if}
            </div>
            <!-- Conditions paiement (pleine largeur) -->
            <div class="col-span-2">
              <span class="dlabel">Conditions de paiement</span>
              {#if drawerEditing && drawerDraft}
                <select bind:value={drawerDraft.conditions_paiement} class="field">
                  {#each CONDITIONS_OPTIONS as opt}
                    <option value={opt.value}>{opt.label}</option>
                  {/each}
                </select>
              {:else}
                {@const cond = CONDITIONS_OPTIONS.find(o => o.value === f.conditions_paiement)}
                <p class="text-sm text-[var(--color-text)]">{cond?.label ?? f.conditions_paiement}</p>
              {/if}
            </div>
          </div>
        </section>

        {/if}

        {#if drawerTab === 'contacts'}
        <!-- Section Contacts -->
        <section class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-[10px] font-semibold text-[var(--color-muted2)] uppercase tracking-wide">
              Contacts ({drawerFourn?.contacts.length ?? 0})
            </h3>
            {#if !addingContact}
              <button
                onclick={() => (addingContact = true)}
                class="text-xs text-[var(--color-primary)] hover:underline flex items-center gap-0.5"
              ><Plus size={11} /> Ajouter</button>
            {/if}
          </div>

          {#if addingContact}
            <div class="mb-3 p-3 rounded-lg border border-[var(--color-primary)]/30 bg-[var(--color-primary)]/5 space-y-2">
              <p class="text-[10px] font-semibold text-[var(--color-primary)] uppercase tracking-wide">Nouveau contact</p>
              <div class="grid grid-cols-2 gap-2">
                <input bind:value={contactDraft.nom}    placeholder="Nom *"               class="field text-xs" />
                <input bind:value={contactDraft.role}   placeholder="Rôle"                class="field text-xs" />
                <input bind:value={contactDraft.email}  placeholder="Email"   type="email" class="field text-xs" />
                <input bind:value={contactDraft.wechat} placeholder="WeChat ID"            class="field text-xs" />
                <input bind:value={contactDraft.tel}    placeholder="Téléphone"            class="field text-xs col-span-2" />
              </div>
              <div class="flex gap-2 justify-end">
                <button
                  onclick={() => { addingContact = false; contactDraft = { nom: '', role: '', email: '', wechat: '', tel: '' }; }}
                  class="px-3 py-1.5 text-xs rounded-lg border border-[var(--color-border)] text-[var(--color-muted)]"
                >Annuler</button>
                <button
                  onclick={submitContact}
                  disabled={!contactDraft.nom.trim()}
                  class="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--color-primary)] text-white disabled:opacity-50"
                >Ajouter</button>
              </div>
            </div>
          {/if}

          {#if !drawerFourn?.contacts.length && !addingContact}
            <p class="text-xs text-[var(--color-muted)] italic">Aucun contact renseigné</p>
          {:else}
            <div class="space-y-2">
              {#each (drawerFourn?.contacts ?? []) as c (c.id)}
                <div class="flex items-start gap-2.5 p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
                  <div class="w-7 h-7 rounded-full bg-[var(--color-primary)]/15 flex items-center justify-center
                              text-xs font-bold text-[var(--color-primary)] shrink-0">
                    {c.nom.charAt(0).toUpperCase()}
                  </div>
                  <div class="flex-1 min-w-0">
                    <p class="text-xs font-semibold text-[var(--color-text)]">{c.nom}</p>
                    {#if c.role}<p class="text-[10px] text-[var(--color-muted)]">{c.role}</p>{/if}
                    <div class="flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                      {#if c.email}
                        <a href="mailto:{c.email}" class="flex items-center gap-0.5 text-[10px] text-[var(--color-primary)] hover:underline">
                          <Mail size={9} />{c.email}
                        </a>
                      {/if}
                      {#if c.tel}
                        <a href="tel:{c.tel}" class="flex items-center gap-0.5 text-[10px] text-[var(--color-muted)]">
                          <Phone size={9} />{c.tel}
                        </a>
                      {/if}
                      {#if c.wechat}
                        <span class="flex items-center gap-0.5 text-[10px] text-[var(--color-muted)]">
                          <MessageSquare size={9} />{c.wechat}
                        </span>
                      {/if}
                    </div>
                  </div>
                  <button
                    onclick={() => drawerFourn && fournisseursStore.removeContact(drawerFourn.id, c.id)}
                    class="p-1 text-[var(--color-muted)] hover:text-[var(--color-danger)] transition-colors"
                  ><Trash2 size={11} /></button>
                </div>
              {/each}
            </div>
          {/if}
        </section>

        {/if}

        {#if drawerTab === 'catalogue'}
        <!-- Section Catalogue produits -->
        {#if drawerFourn}
          {@const prods = drawerFourn.produits}
          {#if prods.length === 0 && !newProduitDraft && !editingProduitId}
            <div class="flex flex-col items-center justify-center py-10 gap-3">
              <div class="w-12 h-12 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]
                          flex items-center justify-center">
                <Package size={22} class="text-[var(--color-muted)]" />
              </div>
              <p class="text-xs text-[var(--color-muted)]">Aucun produit catalogue</p>
              <button
                onclick={startNewProduit}
                class="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg
                       bg-[var(--color-primary)] text-white hover:opacity-90"
              ><Plus size={12} /> Ajouter un produit</button>
            </div>
          {:else}
            <div class="space-y-2">
              {#each prods as prod (prod.id)}
                {#if editingProduitId === prod.id && editProduitDraft}
                  <!-- Formulaire d'édition inline -->
                  <div class="rounded-xl border border-[var(--color-primary)]/40 bg-[var(--color-primary)]/5 p-3 space-y-2">
                    <p class="text-[10px] font-semibold text-[var(--color-primary)] uppercase tracking-wide">Modifier le produit</p>
                    <div class="flex items-start gap-3">
                      <label class="w-16 h-16 rounded-lg border-2 border-dashed border-[var(--color-border)] flex flex-col
                                    items-center justify-center cursor-pointer shrink-0 overflow-hidden
                                    hover:border-[var(--color-primary)]/50 transition-colors bg-[var(--color-surface)]">
                        {#if editProduitDraft.photo}
                          <img src={editProduitDraft.photo} alt="Aperçu du produit" class="w-full h-full object-cover" />
                        {:else}
                          <Upload size={16} class="text-[var(--color-muted)]" />
                          <span class="text-[9px] text-[var(--color-muted)] mt-0.5">Photo</span>
                        {/if}
                        <input type="file" accept="image/*" class="sr-only"
                               onchange={(e) => void handlePhotoUpload(e, 'edit')} />
                      </label>
                      <div class="flex-1 space-y-1.5">
                        <input bind:value={editProduitDraft.ref} placeholder="Réf. SKU" class="field text-xs" />
                        <input bind:value={editProduitDraft.nom} placeholder="Nom *" class="field text-xs" />
                      </div>
                    </div>
                    <textarea bind:value={editProduitDraft.description} placeholder="Description" rows={2}
                              class="field w-full text-xs resize-none"></textarea>
                    <div class="grid grid-cols-3 gap-2">
                      <input type="number" step="0.01" bind:value={editProduitDraft.pa} placeholder="PA" class="field text-xs" />
                      <select bind:value={editProduitDraft.devise} class="field text-xs">
                        <option value="CNY">CNY ¥</option>
                        <option value="USD">USD $</option>
                        <option value="EUR">EUR €</option>
                      </select>
                      <input type="number" bind:value={editProduitDraft.moq} placeholder="MOQ" class="field text-xs" />
                    </div>
                    <div class="grid grid-cols-5 gap-1.5">
                      <input type="number" bind:value={editProduitDraft.dim_l_cm}      placeholder="L cm"   class="field text-xs" />
                      <input type="number" bind:value={editProduitDraft.dim_l2_cm}     placeholder="l cm"   class="field text-xs" />
                      <input type="number" bind:value={editProduitDraft.dim_h_cm}      placeholder="H cm"   class="field text-xs" />
                      <input type="number" bind:value={editProduitDraft.poids_brut_kg} placeholder="kg"     class="field text-xs" />
                      <input type="number" bind:value={editProduitDraft.cbm_carton}    placeholder="CBM"    class="field text-xs" />
                    </div>
                    <textarea bind:value={editProduitDraft.notes} placeholder="Notes" rows={2}
                              class="field w-full text-xs resize-none"></textarea>
                    <div class="flex gap-2 justify-end">
                      <button onclick={cancelEditProduit}
                              class="px-3 py-1.5 text-xs rounded-lg border border-[var(--color-border)] text-[var(--color-muted)]"
                      >Annuler</button>
                      <button onclick={saveEditProduit}
                              disabled={!editProduitDraft.nom?.trim()}
                              class="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--color-primary)] text-white disabled:opacity-50"
                      >Sauvegarder</button>
                    </div>
                  </div>
                {:else}
                  <!-- Carte produit -->
                  <div class="flex items-center gap-2 p-2.5 rounded-xl border bg-[var(--color-card)]
                              {selectedCatalogueIds.has(prod.id) ? 'border-[var(--color-primary)]/50 bg-[var(--color-primary)]/5' : 'border-[var(--color-border)]'}">
                    <input type="checkbox"
                           checked={selectedCatalogueIds.has(prod.id)}
                           onchange={() => toggleCatalogueSelect(prod.id)}
                           class="cursor-pointer accent-[#2563eb] shrink-0 mt-1" />
                    <div class="w-14 h-14 rounded-lg shrink-0 overflow-hidden bg-[var(--color-surface)]
                                border border-[var(--color-border)] flex items-center justify-center">
                      {#if prod.photo}
                        <img src={prod.photo} alt={prod.nom} class="w-full h-full object-cover" />
                      {:else}
                        <Package size={20} class="text-[var(--color-border)]" />
                      {/if}
                    </div>
                    <div class="flex-1 min-w-0">
                      {#if prod.ref}
                        <p class="text-[10px] font-mono text-[var(--color-muted)]">{prod.ref}</p>
                      {/if}
                      <p class="text-sm font-semibold text-[var(--color-text)] truncate">{prod.nom}</p>
                      <p class="text-[11px] text-[var(--color-muted)]">
                        {#if prod.pa != null}
                          {prod.pa} {prod.devise}{prod.moq != null ? ` · MOQ ${prod.moq}` : ''}
                        {:else}
                          PA non renseigné
                        {/if}
                      </p>
                    </div>
                    <div class="flex items-center gap-0.5 shrink-0">
                      <button onclick={() => startEditProduit(prod.id)}
                              class="p-1.5 rounded text-[var(--color-muted)] hover:text-[var(--color-primary)] transition-colors"
                      ><Edit3 size={13} /></button>
                      <button onclick={() => removeProduit(prod.id)}
                              class="p-1.5 rounded text-[var(--color-muted)] hover:text-[var(--color-danger)] transition-colors"
                      ><Trash2 size={13} /></button>
                    </div>
                  </div>
                {/if}
              {/each}

              <!-- Formulaire ajout nouveau produit -->
              {#if newProduitDraft}
                <div class="rounded-xl border border-[var(--color-primary)]/40 bg-[var(--color-primary)]/5 p-3 space-y-2">
                  <p class="text-[10px] font-semibold text-[var(--color-primary)] uppercase tracking-wide">Nouveau produit</p>
                  <div class="flex items-start gap-3">
                    <label class="w-16 h-16 rounded-lg border-2 border-dashed border-[var(--color-border)] flex flex-col
                                  items-center justify-center cursor-pointer shrink-0 overflow-hidden
                                  hover:border-[var(--color-primary)]/50 transition-colors bg-[var(--color-surface)]">
                      {#if newProduitDraft.photo}
                        <img src={newProduitDraft.photo} alt="Aperçu du produit" class="w-full h-full object-cover" />
                      {:else}
                        <Upload size={16} class="text-[var(--color-muted)]" />
                        <span class="text-[9px] text-[var(--color-muted)] mt-0.5">Photo</span>
                      {/if}
                      <input type="file" accept="image/*" class="sr-only"
                             onchange={(e) => void handlePhotoUpload(e, 'new')} />
                    </label>
                    <div class="flex-1 space-y-1.5">
                      <input bind:value={newProduitDraft.ref} placeholder="Réf. SKU" class="field text-xs" />
                      <input bind:value={newProduitDraft.nom} placeholder="Nom *" class="field text-xs" />
                    </div>
                  </div>
                  <textarea bind:value={newProduitDraft.description} placeholder="Description" rows={2}
                            class="field w-full text-xs resize-none"></textarea>
                  <div class="grid grid-cols-3 gap-2">
                    <input type="number" step="0.01" bind:value={newProduitDraft.pa} placeholder="PA" class="field text-xs" />
                    <select bind:value={newProduitDraft.devise} class="field text-xs">
                      <option value="CNY">CNY ¥</option>
                      <option value="USD">USD $</option>
                      <option value="EUR">EUR €</option>
                    </select>
                    <input type="number" bind:value={newProduitDraft.moq} placeholder="MOQ" class="field text-xs" />
                  </div>
                  <div class="grid grid-cols-5 gap-1.5">
                    <input type="number" bind:value={newProduitDraft.dim_l_cm}      placeholder="L cm"   class="field text-xs" />
                    <input type="number" bind:value={newProduitDraft.dim_l2_cm}     placeholder="l cm"   class="field text-xs" />
                    <input type="number" bind:value={newProduitDraft.dim_h_cm}      placeholder="H cm"   class="field text-xs" />
                    <input type="number" bind:value={newProduitDraft.poids_brut_kg} placeholder="kg"     class="field text-xs" />
                    <input type="number" bind:value={newProduitDraft.cbm_carton}    placeholder="CBM"    class="field text-xs" />
                  </div>
                  <textarea bind:value={newProduitDraft.notes} placeholder="Notes" rows={2}
                            class="field w-full text-xs resize-none"></textarea>
                  <div class="flex gap-2 justify-end">
                    <button onclick={cancelNewProduit}
                            class="px-3 py-1.5 text-xs rounded-lg border border-[var(--color-border)] text-[var(--color-muted)]"
                    >Annuler</button>
                    <button onclick={submitNewProduit}
                            disabled={!newProduitDraft.nom?.trim()}
                            class="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--color-primary)] text-white disabled:opacity-50"
                    >Ajouter</button>
                  </div>
                </div>
              {:else}
                <button onclick={startNewProduit}
                        class="w-full py-2.5 text-xs text-[var(--color-primary)] hover:underline
                               flex items-center justify-center gap-1 border border-dashed
                               border-[var(--color-border)] rounded-xl hover:border-[var(--color-primary)]/40
                               transition-colors"
                ><Plus size={12} /> Ajouter un produit</button>
              {/if}

              <!-- Bouton import sélection -->
              {#if selectedCatalogueIds.size > 0}
                <div class="pt-1 border-t border-[var(--color-border)] flex items-center justify-between gap-2">
                  <span class="text-[10px] text-[var(--color-muted)]">{selectedCatalogueIds.size} sélectionné{selectedCatalogueIds.size > 1 ? 's' : ''}</span>
                  <div class="flex gap-1">
                    <button onclick={() => { selectedCatalogueIds = new Set(); }}
                            class="px-2 py-1 text-[10px] text-[var(--color-muted)] border border-[var(--color-border)] rounded hover:text-[var(--color-text)] transition-colors"
                    >Tout décocher</button>
                    <button onclick={() => { importTargetListeId = $produitsStore[0]?.id ?? ''; showImportListeModal = true; }}
                            class="px-2 py-1 text-[10px] font-medium bg-[var(--color-primary)] text-white rounded hover:opacity-90 transition-colors flex items-center gap-1"
                    ><Download size={11} /> Vers liste</button>
                  </div>
                </div>
              {/if}
            </div>
          {/if}
        {/if}
        {/if}

        {#if drawerTab === 'identite'}
        <!-- Section Listes de prix liées -->
        {#if listesLiees.length > 0}
          <section class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4">
            <h3 class="text-[10px] font-semibold text-[var(--color-muted2)] uppercase tracking-wide mb-3">
              Listes de prix ({listesLiees.length})
            </h3>
            <div class="space-y-1.5">
              {#each listesLiees as l (l.id)}
                <button
                  onclick={() => onNavigate('listes')}
                  class="w-full flex items-center justify-between px-3 py-2 rounded-lg
                         bg-[var(--color-surface)] border border-[var(--color-border)]
                         hover:border-[var(--color-primary)]/40 transition-colors text-left"
                >
                  <div class="min-w-0">
                    <p class="text-xs font-semibold text-[var(--color-text)] truncate">{l.titre}</p>
                    <p class="text-[10px] text-[var(--color-muted)]">
                      {l.produits.length} produit{l.produits.length > 1 ? 's' : ''} · {l.devise} · {fmt(l.updated_at)}
                    </p>
                  </div>
                  <ChevronRight size={13} class="text-[var(--color-muted)] shrink-0 ml-2" />
                </button>
              {/each}
            </div>
          </section>
        {/if}

        <!-- Section Notes -->
        <section class="bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl p-4">
          <h3 class="text-[10px] font-semibold text-[var(--color-muted2)] uppercase tracking-wide mb-2">Notes</h3>
          {#if drawerEditing && drawerDraft}
            <textarea
              bind:value={drawerDraft.notes}
              rows={4}
              placeholder="Notes, historique, points d'attention…"
              class="field w-full resize-none text-xs"
            ></textarea>
          {:else if f.notes}
            <p class="text-xs text-[var(--color-text)] whitespace-pre-wrap leading-relaxed">{f.notes}</p>
          {:else}
            <p class="text-xs text-[var(--color-muted)] italic">Aucune note</p>
          {/if}
        </section>

        <!-- Métadonnées -->
        {#if drawerFourn}
          <p class="text-[10px] text-[var(--color-muted2)] pb-2">
            Créé le {fmt(drawerFourn.created_at)} · Modifié le {fmt(drawerFourn.updated_at)}
          </p>
        {/if}
        {/if}
      </div>
    </aside>
  {/if}

  <!-- ══════════════════════════════════════════════════════════════════════
       MODALE IMPORT CSV
       ══════════════════════════════════════════════════════════════════════ -->
  {#if showImport}
    <div class="absolute inset-0 z-30 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div class="w-[540px] bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)]
                  shadow-2xl flex flex-col max-h-[80vh]">
        <!-- En-tête -->
        <div class="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
          <div>
            <h2 class="text-sm font-bold text-[var(--color-text)]">Importer des fournisseurs (CSV)</h2>
            <p class="text-xs text-[var(--color-muted)] mt-0.5">Collez votre CSV ou entrez les données</p>
          </div>
          <button onclick={() => { showImport = false; csvText = ''; }}
            class="p-1.5 rounded text-[var(--color-muted)] hover:text-[var(--color-text)]"><X size={16} /></button>
        </div>
        <!-- Corps -->
        <div class="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <!-- Format attendu -->
          <div class="bg-[var(--color-bg)] rounded-xl p-3 border border-[var(--color-border)]">
            <p class="text-[10px] font-semibold text-[var(--color-muted2)] uppercase tracking-wide mb-1.5">
              Format CSV (ordre des colonnes)
            </p>
            <code class="text-[10px] text-[var(--color-primary)] font-mono leading-relaxed">
              nom, pays, ville, province, categorie, specialite, incoterms, paiement, delai_jours, note
            </code>
            <p class="text-[10px] text-[var(--color-muted)] mt-1.5">
              Exemple : <code class="font-mono">Shenzhen Electronics Co, CN, Shenzhen, Guangdong, electronique, Smartphones & tablettes, FOB, TT_30_70, 30, 4</code>
            </p>
            <p class="text-[10px] text-[var(--color-muted)] mt-1">
              Catégories : alimentaire, boissons, confiserie, mode_vetements, chaussures, bijoux_accessoires, maison_deco, ameublement, eclairage, electronique, informatique, audio_video, sport_loisirs, beaute_cosmetiques, sante_pharmacie, jouets_enfants, emballage_packaging, industrie_btp, auto_moto, papeterie_bureau, jardinage_outdoor, animaux, autre
            </p>
          </div>
          <!-- Zone de texte -->
          <textarea
            bind:value={csvText}
            rows={10}
            placeholder={"# Ligne d'en-tête optionnelle\nShenzhen Electronics Co, CN, Shenzhen, Guangdong, electronique, Smartphones & tablettes, FOB, TT_30_70, 30, 4\nYiwu Trading Ltd, CN, Yiwu, Zhejiang, mode_vetements, Vêtements & accessoires, FOB, TT_50_50, 45,"}
            class="field w-full resize-none text-xs font-mono"
          ></textarea>
        </div>
        <!-- Actions -->
        <div class="flex justify-end gap-2 px-5 py-4 border-t border-[var(--color-border)]">
          <button
            onclick={() => { showImport = false; csvText = ''; }}
            class="px-4 py-2 text-sm rounded-lg border border-[var(--color-border)]
                   text-[var(--color-muted)] hover:text-[var(--color-text)] transition-colors"
          >Annuler</button>
          <button
            onclick={parseAndImportCsv}
            disabled={!csvText.trim()}
            class="flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg
                   bg-[var(--color-primary)] text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
          ><Upload size={14} /> Importer</button>
        </div>
      </div>
    </div>
  {/if}
</div>

<!-- Modal import catalogue → liste -->
{#if showImportListeModal}
  <div class="fixed inset-0 z-[200] flex items-center justify-center">
    <div class="fixed inset-0 bg-black/50" role="button" tabindex="-1" aria-label="Fermer"
         onclick={() => { showImportListeModal = false; }} onkeydown={(e) => { if (e.key === 'Escape') showImportListeModal = false; }}></div>
    <div class="relative z-10 bg-[var(--color-surface)] border border-[var(--color-border)]
                rounded-2xl shadow-2xl p-5 w-80 flex flex-col gap-4">
      <h2 class="text-sm font-semibold text-[var(--color-text)]">
        Importer {selectedCatalogueIds.size} produit{selectedCatalogueIds.size > 1 ? 's' : ''} vers…
      </h2>
      {#if $produitsStore.length === 0}
        <p class="text-xs text-[var(--color-muted)] text-center py-4">Aucune liste de prix disponible.<br/>Créez d'abord une liste dans l'onglet Listes.</p>
      {:else}
        <div class="flex flex-col gap-1.5">
          <label for="import-target-liste" class="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">Liste de prix cible</label>
          <select id="import-target-liste" bind:value={importTargetListeId}
                  class="field text-sm">
            {#each $produitsStore as l (l.id)}
              <option value={l.id}>{l.titre} ({l.produits.length} produit{l.produits.length !== 1 ? 's' : ''})</option>
            {/each}
          </select>
        </div>
        <div class="flex gap-2 justify-end">
          <button onclick={() => { showImportListeModal = false; }}
                  class="px-3 py-1.5 text-xs rounded-lg border border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]"
          >Annuler</button>
          <button onclick={importCatalogueToListe}
                  disabled={!importTargetListeId}
                  class="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--color-primary)] text-white disabled:opacity-50 hover:opacity-90"
          >Importer</button>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .dlabel {
    display: block;
    font-size: 0.625rem;
    color: var(--color-muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-bottom: 0.25rem;
  }
  :global(.field) {
    width: 100%;
    padding: 0.375rem 0.625rem;
    font-size: 0.8125rem;
    background: var(--color-bg);
    border: 1px solid var(--color-border);
    border-radius: 0.5rem;
    color: var(--color-text);
    outline: none;
    transition: border-color 0.15s;
  }
  :global(.field:focus) {
    border-color: var(--color-primary);
  }
</style>
