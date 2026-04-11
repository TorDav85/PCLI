<script lang="ts">
  import { Plus, Trash2, Search, ArrowUpDown, Copy } from "lucide-svelte";
  import type { ListePrix, Produit, ListeTemplate } from "$lib/stores/produits.store";
  import { produitsStore } from "$lib/stores/produits.store";
  import { settingsStore } from "$lib/stores/settings.store";
  import { convertirEnEur, prixCibleDepuisMargeVente } from "$lib/services/pricing";
  import { getChapitreInfo } from "$lib/services/douanes";
  import { validerProduit } from "$lib/services/validation";
  import {
    PACK_FORMAT_GROUPS, PACK_DIMS, PACK_FORMATS,
    TAILLES_VETEMENTS, POINTURES, GAMME_ACTIONS,
  } from "$lib/services/liste-template-data";

  // ── Column system ─────────────────────────────────────────────────────────

  type ColId =
    | 'ref' | 'hs' | 'gout' | 'pack_format' | 'description'
    | 'taille' | 'pointure' | 'qte_carton' | 'moq' | 'qte_unite_ctn' | 'qte_unite_total'
    | 'pa_devise' | 'devise' | 'marge' | 'pa_eur' | 'prix_cible'
    | 'pa_ctn_devise' | 'pa_ctn_eur' | 'pv_ctn' | 'total_achat' | 'total_vente'
    | 'forme' | 'cbm_carton' | 'cbm_total' | 'poids_carton' | 'kg_total'
    | 'dim_l' | 'dim_l2' | 'dim_h' | 'fragile' | 'notes';

  type SortKey = 'ref' | 'description' | 'pa_devise' | 'cbm_carton' | 'cbm_total' | 'kg_total';

  interface ColMeta {
    label: string;
    align: 'left' | 'right' | 'center';
    sortable?: SortKey;
    bg?: boolean;
    w: number; // min-width px
  }

  const COL_META: Record<ColId, ColMeta> = {
    ref:          { label: 'Réf',          align: 'left',   sortable: 'ref',         w: 76  },
    hs:           { label: 'HS',           align: 'center',                           w: 60  },
    gout:         { label: 'Goût / Arôme', align: 'left',                             w: 110 },
    pack_format:  { label: 'Format pack',  align: 'left',   sortable: 'description',  w: 120 },
    description:  { label: 'Description',  align: 'left',   sortable: 'description',  w: 150 },
    taille:       { label: 'Taille',       align: 'center',                           w: 62  },
    pointure:     { label: 'Pointure',     align: 'center',                           w: 66  },
    qte_carton:   { label: 'Nb ctn',        align: 'right',                            w: 66  },
    qte_unite_ctn:   { label: 'Unités/ctn',  align: 'right',                            w: 72  },
    qte_unite_total: { label: 'Total unités',align: 'right',  bg: true,                 w: 84  },
    pa_devise:    { label: 'PA/pcs',       align: 'right',  sortable: 'pa_devise',    w: 76  },
    devise:       { label: 'Devise',       align: 'center',                           w: 54  },
    marge:        { label: 'Marge %',      align: 'right',                            w: 62  },
    pa_eur:       { label: 'PA/pcs EUR*',  align: 'right',  bg: true,                 w: 74  },
    prix_cible:   { label: 'PV/pcs*',     align: 'right',  bg: true,                 w: 72  },
    pa_ctn_devise:{ label: 'PA/ctn',      align: 'right',  bg: true,                 w: 72  },
    pa_ctn_eur:   { label: 'PA/ctn EUR*', align: 'right',  bg: true,                 w: 80  },
    pv_ctn:       { label: 'PV/ctn*',     align: 'right',  bg: true,                 w: 72  },
    total_achat:  { label: 'Total achat*',align: 'right',  bg: true,                 w: 88  },
    total_vente:  { label: 'Total vente*',align: 'right',  bg: true,                 w: 88  },
    forme:           { label: 'Forme',      align: 'center',                           w: 58  },
    cbm_carton:   { label: 'CBM/ctn',      align: 'right',  sortable: 'cbm_carton',   w: 70  },
    cbm_total:    { label: 'CBM tot.',     align: 'right',  sortable: 'cbm_total',  bg: true, w: 70  },
    poids_carton: { label: 'Poids/ctn',    align: 'right',                            w: 72  },
    kg_total:     { label: 'Kg tot.',      align: 'right',  sortable: 'kg_total',   bg: true, w: 66  },
    dim_l:        { label: 'L cm',         align: 'right',                            w: 54  },
    dim_l2:       { label: 'l cm',         align: 'right',                            w: 54  },
    dim_h:        { label: 'H cm',         align: 'right',                            w: 54  },
    fragile:      { label: '⚠ Fragile',   align: 'center',                           w: 62  },
    moq:          { label: 'MOQ',          align: 'right',                            w: 60  },
    notes:        { label: 'Notes',        align: 'left',                             w: 140 },
  };

  // Ordre logique : Identification → Pricing → Dimensions → Logistique → Classification
  const STANDARD_COLS: ColId[] = ['ref','description','qte_carton','moq','qte_unite_ctn','qte_unite_total','pa_devise','devise','marge','pa_eur','prix_cible','pa_ctn_devise','pa_ctn_eur','pv_ctn','total_achat','total_vente','dim_l','dim_l2','dim_h','forme','cbm_carton','cbm_total','poids_carton','kg_total','hs','notes'];

  const DEFAULT_COLS: Partial<Record<ListeTemplate, ColId[]>> = {
    standard:   STANDARD_COLS,
    boissons:   ['ref','gout','pack_format','qte_carton','moq','qte_unite_ctn','qte_unite_total','pa_devise','devise','marge','pa_eur','prix_cible','pa_ctn_devise','pa_ctn_eur','pv_ctn','total_achat','total_vente','cbm_carton','cbm_total','poids_carton','kg_total','hs','notes'],
    vetements:  ['ref','description','taille','qte_carton','moq','qte_unite_ctn','qte_unite_total','pa_devise','devise','marge','pa_eur','prix_cible','pa_ctn_devise','pa_ctn_eur','pv_ctn','total_achat','total_vente','cbm_carton','cbm_total','poids_carton','kg_total','hs','notes'],
    chaussures: ['ref','description','pointure','qte_carton','moq','qte_unite_ctn','qte_unite_total','pa_devise','devise','marge','pa_eur','prix_cible','pa_ctn_devise','pa_ctn_eur','pv_ctn','total_achat','total_vente','cbm_carton','cbm_total','poids_carton','kg_total','hs','notes'],
  };

  function loadColOrder(tmpl: ListeTemplate): ColId[] {
    try {
      const saved = localStorage.getItem(`anico-col-order-v2-${tmpl}`);
      if (saved) {
        const parsed = JSON.parse(saved) as ColId[];
        const defaults = DEFAULT_COLS[tmpl] ?? STANDARD_COLS;
        const filtered = parsed.filter((c): c is ColId => c in COL_META && defaults.includes(c as ColId));
        const missing = defaults.filter(c => !filtered.includes(c));
        return [...filtered, ...missing];
      }
    } catch { /* localStorage indisponible */ }
    return [...(DEFAULT_COLS[tmpl] ?? STANDARD_COLS)];
  }

  function saveColOrder(tmpl: ListeTemplate, order: ColId[]) {
    try { localStorage.setItem(`anico-col-order-v2-${tmpl}`, JSON.stringify(order)); }
    catch { /* ignore */ }
  }

  // ── Props ─────────────────────────────────────────────────────────────────

  interface Props {
    selectedListe: ListePrix;
    selectedListeId: string;
    template: ListeTemplate;
    tauxPerime: boolean;
    tauxAge: number;
    onOpenSettings?: () => void;
  }

  let { selectedListe, selectedListeId, template, tauxPerime, tauxAge, onOpenSettings }: Props = $props();

  // ── Sort + Filter ─────────────────────────────────────────────────────────

  let searchProduit = $state('');
  let sortCol       = $state<SortKey | null>(null);
  let sortDir       = $state<'asc' | 'desc'>('asc');
  let filterDevise  = $state<'CNY' | 'USD' | 'EUR' | ''>('');
  let filterCbm     = $state<'avec' | 'sans' | ''>('');
  let filterHs      = $state<'avec' | 'sans' | ''>('');
  let filterFragile = $state(false);

  $effect(() => {
    void selectedListeId;
    searchProduit = ''; sortCol = null; sortDir = 'asc';
    filterDevise = ''; filterCbm = ''; filterHs = ''; filterFragile = false;
  });

  function resetFiltres() {
    searchProduit = ''; sortCol = null; sortDir = 'asc';
    filterDevise = ''; filterCbm = ''; filterHs = ''; filterFragile = false;
  }

  const hasActiveFiltres = $derived(!!searchProduit || !!sortCol || !!filterDevise || !!filterCbm || !!filterHs || filterFragile);
  const fragileCount = $derived(selectedListe.produits.filter(p => p.fragile).length);

  function toggleSort(col: SortKey) {
    if (sortCol === col) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    else { sortCol = col; sortDir = 'asc'; }
  }

  const displayedProduits = $derived.by(() => {
    let list = selectedListe.produits;
    const q = searchProduit.trim().toLowerCase();
    if (q) list = list.filter(p => p.ref.toLowerCase().includes(q) || p.description.toLowerCase().includes(q));
    if (filterDevise) list = list.filter(p => p.devise === filterDevise);
    if (filterCbm === 'avec') list = list.filter(p => p.cbm_carton != null && p.cbm_carton > 0);
    else if (filterCbm === 'sans') list = list.filter(p => p.cbm_carton == null || p.cbm_carton === 0);
    if (filterHs === 'avec') list = list.filter(p => !!p.hs_code?.trim());
    else if (filterHs === 'sans') list = list.filter(p => !p.hs_code?.trim());
    if (filterFragile) list = list.filter(p => p.fragile);
    if (!sortCol) return list;
    const col = sortCol;
    return [...list].sort((a, b) => {
      if (col === 'ref') return sortDir === 'asc' ? a.ref.localeCompare(b.ref, 'fr') : b.ref.localeCompare(a.ref, 'fr');
      if (col === 'description') return sortDir === 'asc' ? a.description.localeCompare(b.description, 'fr') : b.description.localeCompare(a.description, 'fr');
      if (col === 'pa_devise') { const av = a.pa_devise ?? 0, bv = b.pa_devise ?? 0; return sortDir === 'asc' ? av - bv : bv - av; }
      if (col === 'cbm_carton') { const an = a.cbm_carton ?? -1, bn = b.cbm_carton ?? -1; return sortDir === 'asc' ? an - bn : bn - an; }
      if (col === 'cbm_total') { const at = (a.cbm_carton ?? 0) * (a.qte_carton ?? 0), bt = (b.cbm_carton ?? 0) * (b.qte_carton ?? 0); return sortDir === 'asc' ? at - bt : bt - at; }
      if (col === 'kg_total') { const at = (a.poids_brut_kg ?? 0) * (a.qte_carton ?? 0), bt = (b.poids_brut_kg ?? 0) * (b.qte_carton ?? 0); return sortDir === 'asc' ? at - bt : bt - at; }
      return 0;
    });
  });

  // ── Duplicate ref detection ───────────────────────────────────────────────

  const dupRefs = $derived.by(() => {
    const seen = new Map<string, number>();
    for (const p of selectedListe.produits) {
      if (p.ref.trim()) seen.set(p.ref.trim(), (seen.get(p.ref.trim()) ?? 0) + 1);
    }
    return new Set([...seen.entries()].filter(([, n]) => n > 1).map(([r]) => r));
  });

  // ── Footer totals ─────────────────────────────────────────────────────────

  const footerTotals = $derived.by(() => {
    const produits = displayedProduits;
    let qte_carton = 0;
    let cbm_total = 0;
    let kg_total = 0;
    let qte_unite_total = 0;
    let total_achat_sum = 0;
    let total_achat_count = 0;
    let pv_total_sum = 0;
    let pv_total_count = 0;

    for (const p of produits) {
      const q = p.qte_carton ?? 0;
      qte_carton += q;
      if (p.cbm_carton != null && p.qte_carton != null)
        cbm_total += p.cbm_carton * p.qte_carton;
      if (p.poids_brut_kg != null && p.qte_carton != null)
        kg_total += p.poids_brut_kg * p.qte_carton;
      if (p.qte_unite_ctn != null && p.qte_carton != null)
        qte_unite_total += p.qte_carton * p.qte_unite_ctn;
      // Total achat = PA/pcs EUR × unités/ctn × nb cartons
      if (p.pa_devise != null && p.pa_devise > 0 && p.qte_unite_ctn != null && p.qte_carton != null) {
        const eur = calcPrixEur(p.pa_devise, p.devise);
        if (eur !== null) { total_achat_sum += eur * p.qte_unite_ctn * q; total_achat_count++; }
        const cible = calcPrixCible(p.pa_devise, p.devise, p.marge, selectedListe.marge_globale);
        if (cible !== null) { pv_total_sum += cible * p.qte_unite_ctn * q; pv_total_count++; }
      }
    }

    return {
      qte_carton: qte_carton > 0 ? qte_carton : null,
      cbm_total: cbm_total > 0 ? Math.round(cbm_total * 1e4) / 1e4 : null,
      kg_total: kg_total > 0 ? Math.round(kg_total * 10) / 10 : null,
      qte_unite_total: qte_unite_total > 0 ? qte_unite_total : null,
      total_achat: total_achat_count > 0 ? Math.round(total_achat_sum * 100) / 100 : null,
      pv_total: pv_total_count > 0 ? Math.round(pv_total_sum * 100) / 100 : null,
    };
  });

  // ── Column drag & drop ────────────────────────────────────────────────────

  let colOrder    = $state<ColId[]>(loadColOrder(template));
  let draggedIdx  = $state<number | null>(null);
  let dragOverIdx = $state<number | null>(null);

  // Reload column order when template changes
  $effect(() => { colOrder = loadColOrder(template); });

  // Proportional widths for table-layout:fixed (sum = 100%)
  const totalColW = $derived(colOrder.reduce((s, c) => s + COL_META[c].w, 0));
  function colPct(col: ColId) { return (COL_META[col].w / totalColW * 100).toFixed(1) + '%'; }

  function onGripPointerDown(e: PointerEvent, i: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    draggedIdx = i;
    document.body.style.cursor = 'grabbing';

    const moveHandler = (ev: PointerEvent) => {
      const ths = document.querySelectorAll<HTMLElement>('th[data-col-idx]');
      for (const th of ths) {
        const rect = th.getBoundingClientRect();
        if (ev.clientX >= rect.left && ev.clientX <= rect.right) {
          dragOverIdx = parseInt(th.dataset.colIdx ?? '-1');
          return;
        }
      }
    };

    const upHandler = () => {
      window.removeEventListener('pointermove', moveHandler);
      window.removeEventListener('pointerup', upHandler);
      document.body.style.cursor = '';
      if (draggedIdx !== null && dragOverIdx !== null && dragOverIdx !== draggedIdx) {
        const newOrder = [...colOrder];
        const [moved] = newOrder.splice(draggedIdx, 1);
        newOrder.splice(dragOverIdx, 0, moved);
        colOrder = newOrder;
        saveColOrder(template, newOrder);
      }
      draggedIdx = null;
      dragOverIdx = null;
    };

    window.addEventListener('pointermove', moveHandler);
    window.addEventListener('pointerup', upHandler);
  }

  function resetColOrder() {
    colOrder = [...(DEFAULT_COLS[template] ?? STANDARD_COLS)];
    saveColOrder(template, colOrder);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  function parseNum(s: string): number | null { const n = parseFloat(s); return isNaN(n) ? null : n; }
  function fmtNum(n: number | null, d = 2): string { return n === null ? "—" : n.toFixed(d); }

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

  function upd(produitId: string, partial: Partial<Produit>) {
    produitsStore.updateProduit(selectedListeId, produitId, partial);
  }

  function applyPackFormat(produitId: string, fmt: string) {
    const dims = PACK_DIMS[fmt];
    upd(produitId, { description: fmt,
      ...(dims ? { dim_l_cm: dims.l, dim_l2_cm: dims.l2, dim_h_cm: dims.h, cbm_carton: dims.cbm, qte_unite_ctn: dims.qte, shape: dims.shape } : {}),
    });
  }

  function baseProduit(): Omit<Produit, "id" | "ordre"> {
    return {
      ref: "", description: "", devise: selectedListe.devise,
      pa_devise: 0, marge: null, qte_carton: null, qte_unite_ctn: null, cbm_carton: null, poids_brut_kg: null,
      dim_l_cm: null, dim_l2_cm: null, dim_h_cm: null, moq: null, notes: "",
      shape: null, gout: null, taille: null, hs_code: null, fragile: false,
    };
  }

  function handleAjouterProduit() {
    const p = baseProduit();
    if (template === "boissons") { p.description = PACK_FORMATS[0]; p.shape = "cylinder"; }
    else if (template === "vetements") { p.description = "Nouveau modèle"; p.taille = "M"; }
    else if (template === "chaussures") { p.description = "Nouveau modèle"; p.taille = "42"; }
    else { p.description = "Nouveau produit"; }
    produitsStore.addProduit(selectedListeId, p);
  }

  function handleAjouterGamme() {
    const action = GAMME_ACTIONS[template];
    if (!action) return;
    if (action.field === "pack") {
      produitsStore.addProduits(selectedListeId, action.variants.map((fmt): Omit<Produit, "id"|"ordre"> => {
        const dims = PACK_DIMS[fmt];
        return { ...baseProduit(), description: fmt, shape: "cylinder",
          ...(dims ? { dim_l_cm: dims.l, dim_l2_cm: dims.l2, dim_h_cm: dims.h, cbm_carton: dims.cbm, qte_unite_ctn: dims.qte, shape: dims.shape } : {}) };
      }));
    } else if (action.field === "taille") {
      const desc = selectedListe.produits.at(-1)?.description ?? "Nouveau modèle";
      const ref  = selectedListe.produits.at(-1)?.ref ?? "";
      produitsStore.addProduits(selectedListeId, action.variants.map((t): Omit<Produit, "id"|"ordre"> => ({ ...baseProduit(), ref, description: desc, taille: t })));
    } else {
      produitsStore.addProduits(selectedListeId, action.variants.map((v): Omit<Produit, "id"|"ordre"> => ({ ...baseProduit(), description: v })));
    }
  }

  function handleDupliquerProduit(p: Produit) {
    const { id: _id, ordre: _ordre, ...rest } = p;
    produitsStore.addProduit(selectedListeId, rest);
  }

  // Editable Qte unite total — rétro-calcul en cascade :
  //   1. Si Unités/ctn connu → calcule Nb ctn = ceil(total / qte_unite_ctn)
  //   2. Sinon si Nb ctn connu → calcule Unités/ctn = round(total / qte_carton)
  function onQteUniteTotalBlur(p: Produit, val: string) {
    const total = parseNum(val);
    if (total === null || total <= 0) return;
    if (p.qte_unite_ctn) {
      upd(p.id, { qte_carton: Math.ceil(total / p.qte_unite_ctn) });
    } else if (p.qte_carton) {
      upd(p.id, { qte_unite_ctn: Math.round(total / p.qte_carton) });
    }
  }

  // Editable CBM total back-calculation
  function onCbmTotalBlur(p: Produit, val: string) {
    const total = parseNum(val);
    if (total === null || total <= 0) return;
    if (!p.qte_carton) return; // need qte to back-calculate
    upd(p.id, { cbm_carton: Math.round((total / p.qte_carton) * 1e6) / 1e6 });
  }

  // Editable Kg total back-calculation
  function onKgTotalBlur(p: Produit, val: string) {
    const total = parseNum(val);
    if (total === null || total <= 0) return;
    if (!p.qte_carton) return;
    upd(p.id, { poids_brut_kg: Math.round((total / p.qte_carton) * 100) / 100 });
  }

  // ── Undo suppression ──────────────────────────────────────────────────────

  let undoProduit = $state<{ produit: Omit<Produit, 'id' | 'ordre'>; timer: ReturnType<typeof setTimeout> } | null>(null);

  function handleSupprimerProduit(p: Produit) {
    // Annule un undo précédent en attente
    if (undoProduit) {
      clearTimeout(undoProduit.timer);
      undoProduit = null;
    }
    // Sauvegarde le produit complet pour pouvoir le restaurer
    const { id: _id, ordre: _ordre, ...rest } = p;
    void _id; void _ordre;
    produitsStore.removeProduit(selectedListeId, p.id);
    const timer = setTimeout(() => { undoProduit = null; }, 5000);
    undoProduit = { produit: rest, timer };
  }

  function handleUndoDelete() {
    if (!undoProduit) return;
    clearTimeout(undoProduit.timer);
    produitsStore.addProduit(selectedListeId, undoProduit.produit);
    undoProduit = null;
  }
</script>

<!-- Taux périmé warning -->
{#if tauxPerime}
  <div class="flex items-center gap-2 px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-amber-400 text-xs flex-shrink-0">
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
    </svg>
    Taux de change obsolètes ({Math.round(tauxAge)}h) —
    <button
      onclick={() => onOpenSettings?.()}
      class="underline hover:no-underline ml-1 font-medium transition-all"
    >Mettre à jour →</button>
  </div>
{/if}

<!-- Recherche + filtres -->
{#if selectedListe.produits.length > 2}
  <div class="flex items-center gap-2 px-3 py-1.5 border-b border-[var(--color-border)] bg-[var(--color-surface)] flex-shrink-0">
    <Search size={11} class="text-[var(--color-muted)] shrink-0" />
    <input
      type="text"
      bind:value={searchProduit}
      placeholder="Rechercher réf, description…"
      class="flex-1 bg-transparent text-xs text-[var(--color-text)] outline-none placeholder:text-[var(--color-muted)]"
    />
    {#if hasActiveFiltres}
      <span class="text-[10px] text-[var(--color-muted)] shrink-0 tabular-nums">
        {displayedProduits.length}/{selectedListe.produits.length}
      </span>
      <button
        onclick={resetFiltres}
        class="text-[10px] text-[var(--color-warning)] hover:text-[var(--color-text)] transition-colors shrink-0 flex items-center gap-0.5"
      ><ArrowUpDown size={10} /> Tout ↺</button>
    {/if}
    <!-- Reset column order -->
    <button
      onclick={resetColOrder}
      class="shrink-0 ml-1 text-[10px] text-[var(--color-muted)] hover:text-[var(--color-text)] transition-colors"
      title="Réinitialiser l'ordre des colonnes"
    >⊞ cols ↺</button>
  </div>
  <div class="flex items-center gap-1.5 px-3 py-1 border-b border-[var(--color-border)] bg-[var(--color-surface)] flex-shrink-0 overflow-x-auto">
    {#each (['CNY', 'USD', 'EUR'] as const) as dev}
      <button
        onclick={() => { filterDevise = filterDevise === dev ? '' : dev; }}
        class="shrink-0 px-2 py-0.5 rounded text-[10px] font-medium transition-colors
               {filterDevise === dev ? 'bg-[var(--color-primary)] text-white' : 'border border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
      >{dev}</button>
    {/each}
    <span class="w-px h-3 bg-[var(--color-border)] shrink-0"></span>
    <button onclick={() => { filterCbm = filterCbm === 'avec' ? '' : 'avec'; }}
      class="shrink-0 px-2 py-0.5 rounded text-[10px] font-medium transition-colors
             {filterCbm === 'avec' ? 'bg-[var(--color-success)] text-white' : 'border border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
    >CBM ✓</button>
    <button onclick={() => { filterCbm = filterCbm === 'sans' ? '' : 'sans'; }}
      class="shrink-0 px-2 py-0.5 rounded text-[10px] font-medium transition-colors
             {filterCbm === 'sans' ? 'bg-[var(--color-warning)] text-white' : 'border border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
    >CBM ✗</button>
    <span class="w-px h-3 bg-[var(--color-border)] shrink-0"></span>
    <button onclick={() => { filterHs = filterHs === 'avec' ? '' : 'avec'; }}
      class="shrink-0 px-2 py-0.5 rounded text-[10px] font-medium transition-colors
             {filterHs === 'avec' ? 'bg-[var(--color-success)] text-white' : 'border border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
    >HS ✓</button>
    <button onclick={() => { filterHs = filterHs === 'sans' ? '' : 'sans'; }}
      class="shrink-0 px-2 py-0.5 rounded text-[10px] font-medium transition-colors
             {filterHs === 'sans' ? 'bg-[var(--color-warning)] text-white' : 'border border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}"
    >HS ✗</button>
    {#if fragileCount > 0}
      <span class="w-px h-3 bg-[var(--color-border)] shrink-0"></span>
      <button onclick={() => { filterFragile = !filterFragile; }}
        class="shrink-0 px-2 py-0.5 rounded text-[10px] font-medium transition-colors
               {filterFragile ? 'bg-amber-500 text-white' : 'border border-amber-500/50 text-amber-400 hover:bg-amber-500/10'}"
        title="Filtrer les produits fragiles"
      >⚠ {fragileCount} fragile{fragileCount > 1 ? 's' : ''}</button>
    {/if}
  </div>
{/if}

<!-- Table produits -->
<div class="flex-1 overflow-y-auto">
  <table class="w-full text-xs border-collapse table-fixed">
    <thead class="sticky top-0 bg-[var(--color-surface)] z-10">
      <tr class="border-b border-[var(--color-border)]">
        {#each colOrder as col, i}
          {@const meta = COL_META[col]}
          {@const isSorted = meta.sortable !== undefined && sortCol === meta.sortable}
          <th
            data-col-idx={i}
            onclick={() => { if (meta.sortable) toggleSort(meta.sortable); }}
            style="width: {colPct(col)}"
            class="px-2 py-2 font-medium select-none transition-colors col-header
                   text-{meta.align}
                   {meta.bg ? 'bg-[var(--color-card)]/40' : ''}
                   {isSorted ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}
                   {meta.sortable ? 'cursor-pointer' : ''}
                   {draggedIdx === i ? 'being-dragged' : ''}
                   {dragOverIdx === i && draggedIdx !== i ? 'drag-target' : ''}"
          >
            {#if col === 'qte_unite_ctn'}
              {template === 'chaussures' ? 'Paires/ctn' : template === 'vetements' ? 'Pièces/ctn' : meta.label}
            {:else}
              {meta.label}
            {/if}
            {#if isSorted}{sortDir === 'asc' ? ' ↑' : ' ↓'}{/if}
            <span class="drag-grip" title="Glisser pour déplacer la colonne" onpointerdown={(e) => onGripPointerDown(e, i)}>⠿</span>
          </th>
        {/each}
        <th class="w-8"></th>
      </tr>
    </thead>
    <tbody>
      {#each displayedProduits as p (p.id)}
        {@const pEur         = calcPrixEur(p.pa_devise, p.devise)}
        {@const pCible       = calcPrixCible(p.pa_devise, p.devise, p.marge, selectedListe.marge_globale)}
        {@const margeInvalid = p.marge !== null && (p.marge < 0 || p.marge >= 100)}
        {@const qtyInvalid   = p.qte_carton !== null && p.qte_carton <= 0}
        {@const vErrs        = validerProduit(p)}
        {@const paErr        = vErrs.find(e => e.champ === "pa_devise")}
        {@const cbmErr       = vErrs.find(e => e.champ === "cbm_carton")}
        {@const hsInfo       = getChapitreInfo(p.hs_code)}
        {@const cbmTotal       = p.cbm_carton != null && p.qte_carton != null
          ? Math.round(p.cbm_carton * p.qte_carton * 1e4) / 1e4 : null}
        {@const kgTotal        = p.poids_brut_kg != null && p.qte_carton != null
          ? Math.round(p.poids_brut_kg * p.qte_carton * 10) / 10 : null}
        {@const qteUniteTotal  = p.qte_carton != null && p.qte_unite_ctn != null
          ? p.qte_carton * p.qte_unite_ctn : null}
        {@const paCtnDevise = p.pa_devise != null && p.pa_devise > 0 && p.qte_unite_ctn
          ? Math.round(p.pa_devise * p.qte_unite_ctn * 100) / 100 : null}
        {@const paCtnEur    = pEur != null && p.qte_unite_ctn
          ? Math.round(pEur * p.qte_unite_ctn * 100) / 100 : null}
        {@const pvCtn       = pCible != null && p.qte_unite_ctn
          ? Math.round(pCible * p.qte_unite_ctn * 100) / 100 : null}
        {@const totalAchat  = paCtnEur != null && p.qte_carton != null
          ? Math.round(paCtnEur * p.qte_carton * 100) / 100 : null}
        {@const totalVente  = pvCtn != null && p.qte_carton != null
          ? Math.round(pvCtn * p.qte_carton * 100) / 100 : null}
        <tr class="border-b border-[var(--color-border)]/50 hover:bg-[var(--color-card)]/30 group/row
                   {p.fragile ? 'bg-amber-500/5' : ''}
                   {vErrs.length > 0 ? 'border-l-2 border-[var(--color-warning)]' : ''}">

          {#each colOrder as col}
            {#if col === 'ref'}
              <td class="px-1 py-0.5">
                <input type="text" value={p.ref}
                  onblur={(e) => upd(p.id, { ref: e.currentTarget.value })}
                  class="cell-input w-full {dupRefs.has(p.ref.trim()) ? 'text-[var(--color-warning)]' : ''}"
                  placeholder="REF-001"
                  title={dupRefs.has(p.ref.trim()) ? '⚠ Référence en double dans cette liste' : ''} />
              </td>

            {:else if col === 'hs'}
              <td class="px-1 py-0.5">
                <div class="flex flex-col items-center gap-0.5">
                  <input type="text" value={p.hs_code ?? ''}
                    onblur={(e) => { const v = e.currentTarget.value.trim() || null; upd(p.id, { hs_code: v }); }}
                    class="cell-input w-full text-center font-mono" placeholder="—" maxlength="10"
                    title={hsInfo ? `Ch.${hsInfo.chapitre} — ${hsInfo.description} — ${hsInfo.taux_mfn}% MFN` : 'Code HS 4-8 chiffres'} />
                  {#if hsInfo}
                    <span class="text-[9px] font-semibold leading-none tabular-nums"
                          style="color: {hsInfo.taux_mfn > 0 ? '#f59e0b' : 'var(--color-success)'}">
                      {hsInfo.taux_mfn}%
                    </span>
                  {/if}
                </div>
              </td>

            {:else if col === 'gout'}
              <td class="px-1 py-0.5">
                <input type="text" value={p.gout ?? ""}
                  onblur={(e) => upd(p.id, { gout: e.currentTarget.value || null })}
                  class="cell-input w-full" placeholder="Cola, Orange…" />
              </td>

            {:else if col === 'pack_format'}
              <td class="px-1 py-0.5">
                <select value={p.description || PACK_FORMATS[0]}
                  onchange={(e) => applyPackFormat(p.id, e.currentTarget.value)}
                  class="cell-input w-full"
                  title={PACK_DIMS[p.description] ? `${PACK_DIMS[p.description].l}×${PACK_DIMS[p.description].l2}×${PACK_DIMS[p.description].h} cm — ${PACK_DIMS[p.description].cbm} m³` : ""}>
                  {#each PACK_FORMAT_GROUPS as grp (grp.label)}
                    <optgroup label={grp.label}>
                      {#each grp.formats as fmt}
                        <option value={fmt}>{fmt}{PACK_DIMS[fmt] ? ' ✓' : ''}</option>
                      {/each}
                    </optgroup>
                  {/each}
                </select>
              </td>

            {:else if col === 'description'}
              <td class="px-1 py-0.5">
                <input type="text" value={p.description}
                  onblur={(e) => upd(p.id, { description: e.currentTarget.value })}
                  class="cell-input w-full" placeholder="Description du produit" />
              </td>

            {:else if col === 'taille'}
              <td class="px-1 py-0.5">
                <select value={p.taille ?? "M"} onchange={(e) => upd(p.id, { taille: e.currentTarget.value })} class="cell-input w-full text-center">
                  {#each TAILLES_VETEMENTS as t}<option value={t}>{t}</option>{/each}
                </select>
              </td>

            {:else if col === 'pointure'}
              <td class="px-1 py-0.5">
                <select value={p.taille ?? "42"} onchange={(e) => upd(p.id, { taille: e.currentTarget.value })} class="cell-input w-full text-center">
                  {#each POINTURES as pt}<option value={pt}>{pt}</option>{/each}
                </select>
              </td>

            {:else if col === 'qte_carton'}
              <td class="px-1 py-0.5">
                <input type="number" step="1" min="1" value={p.qte_carton ?? ""}
                  onblur={(e) => upd(p.id, { qte_carton: parseNum(e.currentTarget.value) })}
                  class="cell-input w-full text-right {qtyInvalid ? 'text-[var(--color-danger)]' : ''}" placeholder="—"
                  title="Nombre de cartons commandés" />
              </td>

            {:else if col === 'moq'}
              <td class="px-1 py-0.5">
                <input type="text" value={p.moq ?? ''}
                  onblur={(e) => upd(p.id, { moq: parseNum(e.currentTarget.value) })}
                  class="cell-input w-full text-right" placeholder="—"
                  title="Minimum Order Quantity" />
              </td>

            {:else if col === 'qte_unite_ctn'}
              <td class="px-1 py-0.5">
                <input type="number" step="1" min="1" value={p.qte_unite_ctn ?? ""}
                  onblur={(e) => upd(p.id, { qte_unite_ctn: parseNum(e.currentTarget.value) })}
                  class="cell-input w-full text-right" placeholder="—"
                  title="Nombre d'unités par carton" />
              </td>

            {:else if col === 'qte_unite_total'}
              <td class="px-1 py-0.5 bg-[var(--color-card)]/40">
                <input type="number" step="1" min="1"
                  value={qteUniteTotal ?? ""}
                  onblur={(e) => onQteUniteTotalBlur(p, e.currentTarget.value)}
                  class="cell-input w-full text-right font-mono"
                  placeholder="—"
                  title={p.qte_unite_ctn ? 'Saisir total → calcule Nb ctn automatiquement' : p.qte_carton ? 'Saisir total → calcule Unités/ctn automatiquement' : 'Renseigner Unités/ctn ou Nb ctn d\'abord'} />
              </td>

            {:else if col === 'pa_devise'}
              <td class="px-1 py-0.5">
                <input type="number" step="0.01" min="0" value={p.pa_devise || ""}
                  onblur={(e) => { const v = parseNum(e.currentTarget.value); if (v !== null) upd(p.id, { pa_devise: v }); }}
                  class="cell-input w-full text-right
                    {paErr?.niveau === 'erreur' ? 'text-[var(--color-danger)]' : paErr?.niveau === 'avertissement' ? 'text-amber-400' : ''}"
                  title={paErr?.message} placeholder="0.00" />
              </td>

            {:else if col === 'devise'}
              <td class="px-1 py-0.5">
                <select value={p.devise} onchange={(e) => upd(p.id, { devise: e.currentTarget.value })} class="cell-input w-full text-center">
                  <option value="CNY">CNY</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                </select>
              </td>

            {:else if col === 'marge'}
              <td class="px-1 py-0.5">
                <input type="number" step="0.5" min="0" max="99.9" value={p.marge ?? ""}
                  onblur={(e) => upd(p.id, { marge: parseNum(e.currentTarget.value) })}
                  class="cell-input w-full text-right {margeInvalid ? 'text-[var(--color-danger)]' : ''}"
                  placeholder={String(selectedListe.marge_globale)} />
              </td>

            {:else if col === 'pa_eur'}
              <td class="px-2 py-0.5 text-right bg-[var(--color-card)]/40 text-[var(--color-muted)] select-none">
                {#if pEur !== null}
                  <span class="font-mono">{fmtNum(pEur)}</span>
                {:else}
                  <span class="text-[var(--color-danger)] text-[10px]">taux ?</span>
                {/if}
              </td>

            {:else if col === 'prix_cible'}
              <td class="px-2 py-0.5 text-right bg-[var(--color-card)]/40 font-medium text-[var(--color-text)] select-none"
                  title="Prix de vente suggéré par pièce (PA/pcs EUR ÷ (1 − marge))">
                {#if pCible !== null}
                  <span class="font-mono">{fmtNum(pCible)}</span>
                {:else}
                  <span class="text-[var(--color-muted)]">—</span>
                {/if}
              </td>

            {:else if col === 'pa_ctn_devise'}
              <td class="px-2 py-0.5 text-right bg-[var(--color-card)]/40 text-[var(--color-muted)] select-none"
                  title="Prix d'achat par carton dans la devise fournisseur (PA/pcs × unités/ctn)">
                {#if paCtnDevise !== null}
                  <span class="font-mono">{fmtNum(paCtnDevise)}</span>
                {:else}
                  <span class="opacity-40">—</span>
                {/if}
              </td>

            {:else if col === 'pa_ctn_eur'}
              <td class="px-2 py-0.5 text-right bg-[var(--color-card)]/40 text-[var(--color-muted)] select-none"
                  title="Prix d'achat par carton converti en EUR (PA/pcs EUR × unités/ctn)">
                {#if paCtnEur !== null}
                  <span class="font-mono">{fmtNum(paCtnEur)}</span>
                {:else if pEur === null && p.pa_devise != null && p.pa_devise > 0 && p.qte_unite_ctn}
                  <span class="text-[var(--color-danger)] text-[10px]">taux ?</span>
                {:else}
                  <span class="opacity-40">—</span>
                {/if}
              </td>

            {:else if col === 'pv_ctn'}
              <td class="px-2 py-0.5 text-right bg-[var(--color-card)]/40 font-medium text-[var(--color-text)] select-none"
                  title="Prix de vente suggéré par carton (PV/pcs × unités/ctn)">
                {#if pvCtn !== null}
                  <span class="font-mono">{fmtNum(pvCtn)}</span>
                {:else}
                  <span class="text-[var(--color-muted)]">—</span>
                {/if}
              </td>

            {:else if col === 'total_achat'}
              <td class="px-2 py-0.5 text-right bg-[var(--color-card)]/40 font-semibold select-none"
                  style="color: var(--color-success)"
                  title="Coût total d'achat pour ce produit (PA/pcs EUR × unités/ctn × nb cartons)">
                {#if totalAchat !== null}
                  <span class="font-mono">{fmtNum(totalAchat)}</span>
                {:else}
                  <span class="text-[var(--color-muted)]">—</span>
                {/if}
              </td>

            {:else if col === 'total_vente'}
              <td class="px-2 py-0.5 text-right bg-[var(--color-card)]/40 font-semibold select-none"
                  style="color: var(--color-primary)"
                  title="Revenu potentiel pour ce produit (PV/pcs × unités/ctn × nb cartons)">
                {#if totalVente !== null}
                  <span class="font-mono">{fmtNum(totalVente)}</span>
                {:else}
                  <span class="text-[var(--color-muted)]">—</span>
                {/if}
              </td>

            {:else if col === 'forme'}
              <td class="px-1 py-0.5 text-center">
                <select value={p.shape ?? ""}
                  onchange={(e) => { const v = e.currentTarget.value; upd(p.id, { shape: v ? v as "box"|"cylinder"|"sphere" : null }); }}
                  class="cell-input w-full text-center">
                  <option value="">—</option>
                  <option value="box">▬</option>
                  <option value="cylinder">⬭</option>
                  <option value="sphere">●</option>
                </select>
              </td>

            {:else if col === 'cbm_carton'}
              <td class="px-1 py-0.5">
                <input type="number" step="0.001" min="0" value={p.cbm_carton ?? ""}
                  onblur={(e) => upd(p.id, { cbm_carton: parseNum(e.currentTarget.value) })}
                  class="cell-input w-full text-right
                    {cbmErr?.niveau === 'erreur' ? 'text-[var(--color-danger)]' : cbmErr?.niveau === 'avertissement' ? 'text-amber-400' : ''}"
                  title={cbmErr?.message} placeholder="—" />
              </td>

            {:else if col === 'cbm_total'}
              <!-- Editable — back-calcule cbm_carton = total / qte -->
              <td class="px-1 py-0.5 bg-[var(--color-card)]/40">
                <input type="number" step="0.001" min="0"
                  value={cbmTotal ?? ""}
                  onblur={(e) => onCbmTotalBlur(p, e.currentTarget.value)}
                  class="cell-input w-full text-right font-mono"
                  placeholder="—"
                  title={p.qte_carton ? 'Saisir CBM total → calcule CBM/ctn automatiquement' : 'Renseigner la quantité/ctn d\'abord'} />
              </td>

            {:else if col === 'poids_carton'}
              <td class="px-1 py-0.5">
                <input type="number" step="0.1" min="0" value={p.poids_brut_kg ?? ""}
                  onblur={(e) => upd(p.id, { poids_brut_kg: parseNum(e.currentTarget.value) })}
                  class="cell-input w-full text-right" placeholder="—" title="Poids brut par carton (kg)" />
              </td>

            {:else if col === 'kg_total'}
              <!-- Editable — back-calcule poids_brut_kg = total / qte -->
              <td class="px-1 py-0.5 bg-[var(--color-card)]/40">
                <input type="number" step="0.1" min="0"
                  value={kgTotal ?? ""}
                  onblur={(e) => onKgTotalBlur(p, e.currentTarget.value)}
                  class="cell-input w-full text-right font-mono"
                  placeholder="—"
                  title={p.qte_carton ? 'Saisir kg total → calcule poids/ctn automatiquement' : 'Renseigner la quantité/ctn d\'abord'} />
              </td>

            {:else if col === 'dim_l'}
              <td class="px-1 py-0.5">
                <input type="number" step="0.1" min="0" value={p.dim_l_cm ?? ""}
                  onblur={(e) => {
                    const v = parseNum(e.currentTarget.value);
                    const partial: Partial<Produit> = { dim_l_cm: v };
                    const l2 = p.dim_l2_cm; const h = p.dim_h_cm;
                    if (v && l2 && h) partial.cbm_carton = Math.round(v * l2 * h / 1e6 * 1e6) / 1e6;
                    upd(p.id, partial);
                  }}
                  class="cell-input w-full text-right" placeholder="—" title="Longueur (cm)" />
              </td>

            {:else if col === 'dim_l2'}
              <td class="px-1 py-0.5">
                <input type="number" step="0.1" min="0" value={p.dim_l2_cm ?? ""}
                  onblur={(e) => {
                    const v = parseNum(e.currentTarget.value);
                    const partial: Partial<Produit> = { dim_l2_cm: v };
                    const l = p.dim_l_cm; const h = p.dim_h_cm;
                    if (l && v && h) partial.cbm_carton = Math.round(l * v * h / 1e6 * 1e6) / 1e6;
                    upd(p.id, partial);
                  }}
                  class="cell-input w-full text-right" placeholder="—" title="Largeur (cm)" />
              </td>

            {:else if col === 'dim_h'}
              <td class="px-1 py-0.5">
                <input type="number" step="0.1" min="0" value={p.dim_h_cm ?? ""}
                  onblur={(e) => {
                    const v = parseNum(e.currentTarget.value);
                    const partial: Partial<Produit> = { dim_h_cm: v };
                    const l = p.dim_l_cm; const l2 = p.dim_l2_cm;
                    if (l && l2 && v) partial.cbm_carton = Math.round(l * l2 * v / 1e6 * 1e6) / 1e6;
                    upd(p.id, partial);
                  }}
                  class="cell-input w-full text-right" placeholder="—" title="Hauteur (cm)" />
              </td>

            {:else if col === 'fragile'}
              <td class="px-1 py-0.5 text-center">
                <input type="checkbox" checked={p.fragile}
                  onchange={(e) => upd(p.id, { fragile: e.currentTarget.checked })}
                  class="cursor-pointer accent-amber-400"
                  title="Carton fragile — placé en dernier (dessus)" />
              </td>

            {:else if col === 'notes'}
              <td class="px-1 py-0.5">
                <input type="text" value={p.notes}
                  onblur={(e) => upd(p.id, { notes: e.currentTarget.value })}
                  class="cell-input w-full text-[var(--color-muted)]" placeholder="—" />
              </td>
            {/if}
          {/each}

          <!-- Actions : Dupliquer + Supprimer (fixes, toujours à droite) -->
          <td class="px-1 py-0.5">
            <div class="flex items-center gap-0.5">
              <button
                onclick={() => handleDupliquerProduit(p)}
                class="opacity-0 group-hover/row:opacity-100 text-[var(--color-muted)]
                       hover:text-[var(--color-primary)] transition-all p-0.5 rounded"
                title="Dupliquer la ligne">
                <Copy size={12} />
              </button>
              <button
                onclick={() => handleSupprimerProduit(p)}
                class="opacity-0 group-hover/row:opacity-100 text-[var(--color-muted)]
                       hover:text-[var(--color-danger)] transition-all p-0.5 rounded"
                title="Supprimer la ligne">
                <Trash2 size={12} />
              </button>
            </div>
          </td>
        </tr>
      {/each}
    </tbody>
    <tfoot>
      <tr class="border-t-2 border-[var(--color-border)] bg-[var(--color-card)]/20 font-semibold text-[var(--color-text)]">
        {#each colOrder as col}
          {#if col === 'qte_carton'}
            <td class="px-2 py-1 text-right tabular-nums">
              {footerTotals.qte_carton !== null ? footerTotals.qte_carton : '—'}
            </td>
          {:else if col === 'cbm_total'}
            <td class="px-2 py-1 text-right tabular-nums bg-[var(--color-card)]/40">
              {footerTotals.cbm_total !== null ? footerTotals.cbm_total.toFixed(4) : '—'}
            </td>
          {:else if col === 'kg_total'}
            <td class="px-2 py-1 text-right tabular-nums bg-[var(--color-card)]/40">
              {footerTotals.kg_total !== null ? footerTotals.kg_total.toFixed(1) : '—'}
            </td>
          {:else if col === 'qte_unite_total'}
            <td class="px-2 py-1 text-right tabular-nums bg-[var(--color-card)]/40">
              {footerTotals.qte_unite_total !== null ? footerTotals.qte_unite_total : '—'}
            </td>
          {:else if col === 'pa_eur' || col === 'prix_cible' || col === 'pa_ctn_devise' || col === 'pa_ctn_eur' || col === 'pv_ctn'}
            <td class="px-2 py-1 text-right text-[var(--color-muted)] text-[10px]">∑</td>
          {:else if col === 'total_achat'}
            <td class="px-2 py-1 text-right tabular-nums bg-[var(--color-card)]/40 font-bold"
                style="color: var(--color-success)"
                title="Coût total d'achat EUR — toute la commande (PA/pcs EUR × unités/ctn × nb cartons)">
              {footerTotals.total_achat !== null ? footerTotals.total_achat.toFixed(2) : '—'}
            </td>
          {:else if col === 'total_vente'}
            <td class="px-2 py-1 text-right tabular-nums bg-[var(--color-card)]/40 font-bold"
                style="color: var(--color-primary)"
                title="Revenu potentiel total EUR — toute la commande (PV/pcs × unités/ctn × nb cartons)">
              {footerTotals.pv_total != null ? footerTotals.pv_total.toFixed(2) : '—'}
            </td>
          {:else if col === 'pa_devise' || col === 'marge' || col === 'cbm_carton' || col === 'poids_carton'}
            <td class="px-2 py-1 text-right text-[var(--color-muted)] text-[10px]">∑</td>
          {:else}
            <td></td>
          {/if}
        {/each}
        <!-- empty cell for actions column -->
        <td></td>
      </tr>
    </tfoot>
  </table>

  <!-- Ajouter ligne / gamme -->
  <div class="border-t border-[var(--color-border)]/50 flex">
    <button
      onclick={handleAjouterProduit}
      class="flex-1 flex items-center gap-2 px-3 py-2.5 text-xs text-[var(--color-muted)]
             hover:text-[var(--color-text)] hover:bg-[var(--color-card)]/50 transition-colors"
    >
      <Plus size={12} />
      Ajouter une ligne
    </button>
    <button
      onclick={handleAjouterGamme}
      class="flex items-center gap-1.5 px-4 py-2.5 text-xs text-[var(--color-primary)]
             border-l border-[var(--color-border)]/50 hover:bg-[var(--color-primary)]/10 transition-colors"
      title={GAMME_ACTIONS[template].title}
    >
      <Plus size={12} />
      {GAMME_ACTIONS[template].label}
    </button>
  </div>

  {#if undoProduit}
    <div class="flex items-center gap-3 px-4 py-2 bg-[var(--color-card)] border-t border-[var(--color-border)] text-xs">
      <span class="text-[var(--color-muted)]">Produit supprimé.</span>
      <button
        onclick={handleUndoDelete}
        class="text-[var(--color-primary)] font-medium hover:underline transition-colors"
      >Annuler</button>
      <div class="ml-auto w-24 h-1 bg-[var(--color-border)] rounded-full overflow-hidden">
        <div class="h-full bg-[var(--color-primary)] rounded-full undo-progress"></div>
      </div>
    </div>
  {/if}
</div>

<style>
  .cell-input {
    background: transparent;
    border: none;
    outline: none;
    color: var(--color-text);
    font-size: 0.75rem;
    padding: 2px 4px;
    border-radius: 3px;
  }
  .cell-input:focus {
    background: var(--color-card);
    outline: 1px solid var(--color-primary);
    outline-offset: -1px;
  }
  .cell-input::placeholder {
    color: var(--color-muted);
    opacity: 0.5;
  }

  /* Drag & drop column styles */
  .col-header {
    position: relative;
    transition: opacity 0.15s, border-left 0.1s;
  }
  .col-header.being-dragged {
    opacity: 0.35;
  }
  .col-header.drag-target {
    border-left: 2px solid var(--color-primary);
  }
  .drag-grip {
    display: inline-block;
    margin-left: 4px;
    font-size: 10px;
    opacity: 0.25;
    cursor: grab;
    vertical-align: middle;
    user-select: none;
    touch-action: none;
  }
  .col-header:hover .drag-grip {
    opacity: 0.6;
  }

  .undo-progress {
    animation: undo-shrink 5s linear forwards;
    width: 100%;
  }
  @keyframes undo-shrink {
    from { width: 100%; }
    to   { width: 0%; }
  }
</style>
