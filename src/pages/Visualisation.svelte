<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { Download, FileText, Columns2, Calculator } from "lucide-svelte";
  import TopBar from "../lib/components/TopBar.svelte";
  import { printDocument, buildPackingReportHTML } from "../lib/services/print";
  import ContainerScene from "../lib/components/ContainerScene.svelte";
  import Modal from "../lib/components/Modal.svelte";
  import CargoPreviewCalculator from "../lib/components/CargoPreviewCalculator.svelte";
  import CargoTransportCompare from "../lib/components/CargoTransportCompare.svelte";
  import CargoClientStudio from "../lib/components/CargoClientStudio.svelte";
  import { volumeScale } from "../lib/services/cargo-preview";
  import { produitsStore } from "../lib/stores/produits.store";
  import { CONTENEURS, conteneurOptimal, couleurRemplissage } from "../lib/services/logistique";
  import {
    packMultiple, produitToBox, PALETTE,
    computeCoG, computeBalanceScore,
    type BoxToPlace, type BoxShape, type PackingMode, type ContainerDims, type PlacedBox,
  } from "../lib/services/packing";

  interface Props {
    onShowToast: (msg: string, type: "success" | "error" | "info" | "warning") => void;
    onNavigate: (route: string, opts?: { listeId?: string; clientId?: string }) => void;
  }

  let { onShowToast, onNavigate }: Props = $props();
  void onShowToast;

  let selectedListeId       = $state<string | null>(null);
  let selectedConteneurCode = $state("40HC");
  let boxShape              = $state<BoxShape>("box");
  let packingMode           = $state<PackingMode>("optimal");
  /** true si l'utilisateur a manuellement choisi un mode — désactive l'auto-sélection */
  let packingModeManual     = $state(false);
  let highlightedLegendId   = $state<string | null>(null);
  let resetSignal           = $state(0);
  let activeContainerIdx    = $state(0);
  let sceneRef              = $state<{ exportPng: () => void } | null>(null);
  let showCargoCalculator   = $state(false);
  let showTransportCompare = $state(false);
  let showClientStudio = $state(true);
  let volumeIncrease      = $state(0);
  let applyVolumeIncrease = $state(false);
  const sceneScale = $derived(applyVolumeIncrease ? volumeScale(volumeIncrease) : 1);

  // --- Ordre des produits (drag & drop pointer-based) ---
  let productOrder  = $state<string[]>([]);
  let dragFromIndex = $state<number | null>(null);
  let dragOverIndex = $state<number | null>(null);
  let isDragging    = $state(false);
  let listEl        = $state<HTMLUListElement | null>(null);

  // --- Surcharge des quantités (indépendant du store) ---
  let quantityOverrides = $state(new Map<string, number>());

  // --- Split screen (comparaison 2 conteneurs) ---
  let isSplitScreen           = $state(false);
  let splitConteneurCode      = $state("20GP");
  let splitContainers         = $state<PlacedBox[][]>([]);
  let isSplitComputing        = $state(false);
  let splitActiveContainerIdx = $state(0);
  let splitResetSignal        = $state(0);
  let splitPackTimer: ReturnType<typeof setTimeout> | null = null;

  const conteneurs = Object.values(CONTENEURS);

  const listes        = $derived($produitsStore);
  const selectedListe = $derived(listes.find((l) => l.id === selectedListeId) ?? null);
  const conteneur     = $derived(CONTENEURS[selectedConteneurCode]);

  // Reset ordre + quantités quand on change de liste
  $effect(() => {
    const id = selectedListeId;
    untrack(() => {
      const liste = listes.find((l) => l.id === id);
      const nextOrder = liste?.produits.map((p) => p.id) ?? [];
      if (productOrder.join() !== nextOrder.join()) productOrder = nextOrder;
      if (quantityOverrides.size !== 0) quantityOverrides = new Map();
      if (activeContainerIdx !== 0) activeContainerIdx = 0;
      if (splitActiveContainerIdx !== 0) splitActiveContainerIdx = 0;
      packingModeManual = false; // réactive l'auto-sélection pour la nouvelle liste
    });
  });

  // Couleurs stables par produit (position d'origine dans le store)
  const produitColorMap = $derived(
    new Map(
      (selectedListe?.produits ?? []).map((p, i) => [p.id, PALETTE[i % PALETTE.length]])
    )
  );

  // Produits triés selon l'ordre personnalisé ; nouveaux produits ajoutés en fin
  const sortedProduits = $derived.by(() => {
    if (!selectedListe) return [];
    const byId    = new Map(selectedListe.produits.map((p) => [p.id, p]));
    const ordered = productOrder.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
    const added   = selectedListe.produits.filter((p) => !productOrder.includes(p.id));
    return [...ordered, ...added];
  });

  // Auto-sélection du mode selon le nombre de produits distincts
  // "pack" (blocs groupés) quand 1 seul produit — "optimal" sinon
  // Ne s'applique pas si l'utilisateur a manuellement choisi un mode
  $effect(() => {
    const n = sortedProduits.length;
    if (packingModeManual) return;
    untrack(() => { packingMode = n === 1 ? "pack" : "optimal"; });
  });

  /** Quantité effective = override si existant, sinon valeur du store */
  function getQty(productId: string, storeQty: number): number {
    return quantityOverrides.has(productId) ? quantityOverrides.get(productId)! : storeQty;
  }

  function adjustQty(productId: string, storeQty: number, delta: number) {
    const current = getQty(productId, storeQty);
    const next    = Math.max(0, current + delta);
    const m       = new Map(quantityOverrides);
    if (next === storeQty) m.delete(productId); else m.set(productId, next);
    quantityOverrides = m;
  }

  // Cartons à placer — ordre = priorité de chargement, quantités possiblement surchargées
  const boxesToPlace = $derived.by((): BoxToPlace[] => {
    const result: BoxToPlace[] = [];
    sortedProduits.forEach((p) => {
      const color    = produitColorMap.get(p.id) ?? PALETTE[0];
      const box      = produitToBox(p, color);
      if (!box) return;
      const storeQty = Math.max(1, Math.round(p.qte_carton ?? 1));
      const n        = getQty(p.id, storeQty);
      for (let k = 0; k < n; k++) {
        result.push({
          ...box,
          id: `${box.id}-${k}`,
          depth: box.depth * sceneScale,
          width: box.width * sceneScale,
          height: box.height * sceneScale,
          cbmCarton: (p.cbm_carton && p.cbm_carton > 0 ? p.cbm_carton : box.depth * box.width * box.height) * sceneScale ** 3,
          poidsKg:   p.poids_brut_kg ?? 0,
        });
      }
    });
    return result;
  });

  // --- Multi-conteneurs (Web Worker — ne bloque pas le thread UI) ---
  let allContainers  = $state<PlacedBox[][]>([]);
  let isComputing    = $state(false);
  let packTimer: ReturnType<typeof setTimeout> | null = null;
  let workerUnavailable = $state(false);
  /** Numéro de génération — permet d'ignorer les réponses périmées */
  let packGeneration = 0;
  /** Référence au worker ; null avant onMount ou après démontage */
  let packWorker: Worker | null = null;

  function computePackingSync(boxes: BoxToPlace[], dims: ContainerDims, mode: PackingMode) {
    allContainers = packMultiple(boxes, dims, { mode });
    isComputing = false;
  }

  onMount(() => {
    const w = new Worker(
      new URL("../lib/workers/packing.worker.ts", import.meta.url),
      { type: "module" },
    );
    w.onmessage = (e: MessageEvent<{ result: PlacedBox[][]; gen: number }>) => {
      if (e.data.gen !== packGeneration) return; // réponse périmée, on ignore
      allContainers = e.data.result;
      isComputing   = false;
    };
    w.onerror = () => {
      workerUnavailable = true;
      isComputing = false;
      packWorker = null;
      w.terminate();

      // Fallback robuste pour environnements où le module Worker est indisponible.
      const dims: ContainerDims = {
        length: conteneur.longueur_int_m,
        width: conteneur.largeur_int_m,
        height: conteneur.hauteur_int_m,
      };
      computePackingSync(boxesToPlace, dims, packingMode);
    };
    packWorker = w;
    return () => { w.terminate(); packWorker = null; };
  });

  $effect(() => {
    if (showTransportCompare || showClientStudio) return;
    const boxes = boxesToPlace;
    const mode  = packingMode;
    const dims: ContainerDims = {
      length: conteneur.longueur_int_m,
      width:  conteneur.largeur_int_m,
      height: conteneur.hauteur_int_m,
    };
    isComputing = true;
    if (packTimer) clearTimeout(packTimer);
    packTimer = setTimeout(() => {
      const gen = ++packGeneration;
      if (!workerUnavailable && packWorker) {
        try {
          packWorker.postMessage({ boxes, dims, options: { mode }, gen });
        } catch {
          workerUnavailable = true;
          computePackingSync(boxes, dims, mode);
        }
      } else {
        // Fallback synchrone si le worker n'est pas dispo
        computePackingSync(boxes, dims, mode);
      }
      packTimer = null;
    }, 60);
    return () => { if (packTimer) { clearTimeout(packTimer); packTimer = null; } };
  });

  const activeIdx        = $derived(Math.min(activeContainerIdx, Math.max(0, allContainers.length - 1)));
  const activePlacedBoxes = $derived(allContainers[activeIdx] ?? []);

  /** Met à jour la position d'un produit déplacé manuellement.
   *  Si fromCi !== toCi : transfert du carton d'un conteneur à l'autre. */
  function handleBoxMove(fromCi: number, boxId: string, toCi: number, x: number, y: number, z: number) {
    if (fromCi === toCi) {
      // Même conteneur — mise à jour position uniquement
      allContainers = allContainers.map((cBoxes, i) =>
        i !== fromCi ? cBoxes : cBoxes.map(b => b.id === boxId ? { ...b, x, y, z } : b)
      );
    } else {
      // Transfert inter-conteneur : retirer de la source, ajouter dans la destination
      let movedBox: PlacedBox | undefined;
      const updated = allContainers.map((cBoxes, i) => {
        if (i !== fromCi) return cBoxes;
        const found = cBoxes.find(b => b.id === boxId);
        if (found) movedBox = { ...found, x, y, z, placed: true };
        return cBoxes.filter(b => b.id !== boxId);
      });
      if (movedBox && updated[toCi]) {
        updated[toCi] = [...updated[toCi], movedBox];
      }
      allContainers = updated;
    }
  }

  /** Ensemble de tous les ids placés dans N'IMPORTE quel conteneur */
  const allPlacedBoxIds = $derived(
    new Set(allContainers.flatMap((c) => c.filter((b) => b.placed).map((b) => b.id)))
  );

  /** Taux de remplissage (0-100) de chaque conteneur */
  const containerFills = $derived(
    allContainers.map((boxes) => {
      const cbm = boxes
        .filter((b) => b.placed)
        .reduce((s, b) => s + (b.cbmCarton ?? b.depth * b.width * b.height), 0);
      return conteneur.volume_m3 > 0 ? Math.min(100, (cbm / conteneur.volume_m3) * 100) : 0;
    })
  );

  const stats = $derived.by(() => {
    // CBM et kg du conteneur actif uniquement
    const placed = activePlacedBoxes.filter((b) => b.placed);
    const activeCbm = placed.reduce((s, b) => s + (b.cbmCarton ?? b.depth * b.width * b.height), 0);
    const activeKg  = placed.reduce((s, b) => s + (b.poidsKg ?? 0), 0);

    const total       = boxesToPlace.length;
    const remplissage = conteneur.volume_m3 > 0
      ? Math.min(100, (activeCbm / conteneur.volume_m3) * 100)
      : 0;
    return { activeCbm, activeKg, placed: placed.length, total, remplissage };
  });

  // CoG + balance (conteneur actif)
  const activePlaced    = $derived(activePlacedBoxes.filter((b) => b.placed));
  const cogReport       = $derived(computeCoG(activePlaced));
  const balanceReport   = $derived.by(() => {
    const dims: ContainerDims = {
      length: conteneur.longueur_int_m,
      width:  conteneur.largeur_int_m,
      height: conteneur.hauteur_int_m,
    };
    return computeBalanceScore(activePlaced, dims);
  });
  const cogAlert = $derived(
    activePlaced.length > 0 && (
      Math.abs(cogReport.x - conteneur.longueur_int_m / 2) / conteneur.longueur_int_m > 0.20 ||
      Math.abs(cogReport.z - conteneur.largeur_int_m  / 2) / conteneur.largeur_int_m  > 0.20
    )
  );

  // --- Split screen : derived + effect ---

  const splitConteneur         = $derived(CONTENEURS[splitConteneurCode]);
  const splitActiveIdx         = $derived(Math.min(splitActiveContainerIdx, Math.max(0, splitContainers.length - 1)));
  const splitActivePlacedBoxes = $derived(splitContainers[splitActiveIdx] ?? []);

  const splitStats = $derived.by(() => {
    const placed    = splitActivePlacedBoxes.filter((b) => b.placed);
    const activeCbm = placed.reduce((s, b) => s + (b.cbmCarton ?? b.depth * b.width * b.height), 0);
    const activeKg  = placed.reduce((s, b) => s + (b.poidsKg ?? 0), 0);
    const total     = boxesToPlace.length;
    const remplissage = splitConteneur.volume_m3 > 0
      ? Math.min(100, (activeCbm / splitConteneur.volume_m3) * 100) : 0;
    return { activeCbm, activeKg, placed: placed.length, total, remplissage };
  });

  const splitFillColor = $derived.by((): string => {
    const c = couleurRemplissage(splitStats.remplissage);
    if (c === "vert")   return "#16a34a";
    if (c === "orange") return "#f59e0b";
    return "#dc2626";
  });

  const splitAllPlacedBoxIds = $derived(
    new Set(splitContainers.flatMap((c) => c.filter((b) => b.placed).map((b) => b.id)))
  );
  const splitTotalPlacedAll = $derived(splitAllPlacedBoxIds.size);
  const splitHorsConteneur  = $derived(splitStats.total - splitTotalPlacedAll);

  const splitContainerFills = $derived(
    splitContainers.map((boxes) => {
      const cbm = boxes
        .filter((b) => b.placed)
        .reduce((s, b) => s + (b.cbmCarton ?? b.depth * b.width * b.height), 0);
      return splitConteneur.volume_m3 > 0 ? Math.min(100, (cbm / splitConteneur.volume_m3) * 100) : 0;
    })
  );

  const splitActivePlaced  = $derived(splitActivePlacedBoxes.filter((b) => b.placed));
  const splitCogReport     = $derived(computeCoG(splitActivePlaced));
  const splitBalanceReport = $derived.by(() => {
    const dims: ContainerDims = {
      length: splitConteneur.longueur_int_m,
      width:  splitConteneur.largeur_int_m,
      height: splitConteneur.hauteur_int_m,
    };
    return computeBalanceScore(splitActivePlaced, dims);
  });
  const splitCogAlert = $derived(
    splitActivePlaced.length > 0 && (
      Math.abs(splitCogReport.x - splitConteneur.longueur_int_m / 2) / splitConteneur.longueur_int_m > 0.20 ||
      Math.abs(splitCogReport.z - splitConteneur.largeur_int_m  / 2) / splitConteneur.largeur_int_m  > 0.20
    )
  );

  // Packing synchrone pour le côté droit (debounce 80ms)
  $effect(() => {
    if (!isSplitScreen) return;
    const boxes = boxesToPlace;
    const mode  = packingMode;
    const dims: ContainerDims = {
      length: splitConteneur.longueur_int_m,
      width:  splitConteneur.largeur_int_m,
      height: splitConteneur.hauteur_int_m,
    };
    isSplitComputing = true;
    if (splitPackTimer) clearTimeout(splitPackTimer);
    splitPackTimer = setTimeout(() => {
      splitContainers  = packMultiple(boxes, dims, { mode });
      isSplitComputing = false;
      splitPackTimer   = null;
    }, 80);
    return () => { if (splitPackTimer) { clearTimeout(splitPackTimer); splitPackTimer = null; } };
  });

  function handleSplitBoxMove(fromCi: number, boxId: string, toCi: number, x: number, y: number, z: number) {
    if (fromCi === toCi) {
      splitContainers = splitContainers.map((cBoxes, i) =>
        i !== fromCi ? cBoxes : cBoxes.map(b => b.id === boxId ? { ...b, x, y, z } : b)
      );
    } else {
      let movedBox: PlacedBox | undefined;
      const updated = splitContainers.map((cBoxes, i) => {
        if (i !== fromCi) return cBoxes;
        const found = cBoxes.find(b => b.id === boxId);
        if (found) movedBox = { ...found, x, y, z, placed: true };
        return cBoxes.filter(b => b.id !== boxId);
      });
      if (movedBox && updated[toCi]) {
        updated[toCi] = [...updated[toCi], movedBox];
      }
      splitContainers = updated;
    }
  }

  const MODE_LABELS: Record<PackingMode, string> = {
    optimal: 'Optimal', colonnes: 'Colonnes', couches: 'Couches',
    strates: 'Strates', pack: 'Par produit', manual: 'Manuel',
  };

  function handlePrintReport() {
    if (!selectedListe || legend.length === 0) return;
    const balanceScore = activePlaced.length > 0 ? Math.round(balanceReport.score) : null;
    const rows = legend.map(item => ({
      label:          item.label,
      color:          item.color,
      qty:            item.total,
      placed:         item.placed,
      cbm:            item.cbm,
      kg:             activePlacedBoxes.filter(b => b.id.startsWith(item.id) && b.placed).reduce((s, b) => s + (b.poidsKg ?? 0), 0),
      fragile:        !!sortedProduits.find(p => p.id === item.id)?.fragile,
      stabilityScore: null,
    }));
    const containers = allContainers.map(cBoxes => {
      const cbm = cBoxes.filter(b => b.placed).reduce((s, b) => s + (b.cbmCarton ?? b.depth * b.width * b.height), 0);
      const kg  = cBoxes.filter(b => b.placed).reduce((s, b) => s + (b.poidsKg ?? 0), 0);
      return {
        cbm,
        kg,
        fillPct: conteneur.volume_m3 > 0 ? Math.min(100, cbm / conteneur.volume_m3 * 100) : 0,
        kgPct:   conteneur.charge_max_kg > 0 ? Math.min(100, kg / conteneur.charge_max_kg * 100) : 0,
      };
    });
    const html = buildPackingReportHTML({
      listeTitre:     selectedListe.titre,
      conteneurCode:  conteneur.code,
      mode:           MODE_LABELS[packingMode],
      fillRateVolPct: stats.remplissage,
      fillRateKgPct:  conteneur.charge_max_kg > 0 ? Math.min(100, stats.activeKg / conteneur.charge_max_kg * 100) : 0,
      usedCbm:        stats.activeCbm,
      totalCbm:       conteneur.volume_m3,
      usedKg:         stats.activeKg,
      maxKg:          conteneur.charge_max_kg,
      cogX:           activePlaced.length > 0 ? cogReport.x : null,
      cogY:           activePlaced.length > 0 ? cogReport.y : null,
      cogZ:           activePlaced.length > 0 ? cogReport.z : null,
      balanceScore,
      rows,
      containers,
    });
    printDocument(html);
  }

  interface LegendItem {
    id: string;
    label: string;
    color: string;
    storeQty: number;   // quantité d'origine (store)
    total: number;      // quantité effective (peut être surchargée)
    placed: number;
    cbm: number;
    modified: boolean;  // true si la quantité a été modifiée
  }

  const legend = $derived.by((): LegendItem[] =>
    sortedProduits
      .map((p) => {
        const color    = produitColorMap.get(p.id) ?? PALETTE[0];
        const box      = produitToBox(p, color);
        if (!box) return null;
        const storeQty = Math.max(1, Math.round(p.qte_carton ?? 1));
        const n        = getQty(p.id, storeQty);
        let placed = 0;
        for (let k = 0; k < n; k++) {
          if (allPlacedBoxIds.has(`${box.id}-${k}`)) placed++;
        }
        return {
          id:       p.id,
          label:    p.description || p.ref || "Produit",
          color,
          storeQty,
          total:    n,
          placed,
          cbm:      (p.cbm_carton ?? 0) * n,
          modified: quantityOverrides.has(p.id),
        };
      })
      .filter(Boolean) as LegendItem[]
  );

  const fillColor = $derived.by((): string => {
    const c = couleurRemplissage(stats.remplissage);
    if (c === "vert")   return "#16a34a";
    if (c === "orange") return "#f59e0b";
    return "#dc2626";
  });

  const pctPoids = $derived(
    conteneur.charge_max_kg > 0
      ? Math.min(100, (stats.activeKg / conteneur.charge_max_kg) * 100)
      : 0
  );

  function poidsColor(pct: number): string {
    if (pct < 80)  return "#16a34a";
    if (pct <= 95) return "#f59e0b";
    return "#dc2626";
  }

  // --- Drag & drop (pointer events — compatible Tauri/WebView2) ---

  function commitDrop(targetIdx: number) {
    if (dragFromIndex === null || dragFromIndex === targetIdx) { endDrag(); return; }
    const ids     = legend.map((item) => item.id);
    const [moved] = ids.splice(dragFromIndex, 1);
    ids.splice(targetIdx, 0, moved);
    productOrder = ids;
    endDrag();
  }

  function endDrag() {
    dragFromIndex = null;
    dragOverIndex = null;
    isDragging    = false;
  }

  function onHandlePointerDown(e: PointerEvent, idx: number) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragFromIndex = idx;
    isDragging    = true;
  }

  function onHandlePointerMove(e: PointerEvent) {
    if (!isDragging || !listEl) return;
    // elementsFromPoint traverse tout le z-stack, on prend le premier <li> enfant du listEl
    const hits = document.elementsFromPoint(e.clientX, e.clientY);
    const li   = hits.find((el) => el.tagName === "LI" && listEl!.contains(el)) as HTMLElement | undefined;
    if (!li) return;
    const idx = Array.from(listEl.children).indexOf(li);
    if (idx >= 0 && idx !== dragFromIndex) dragOverIndex = idx;
  }

  function onHandlePointerUp(e: PointerEvent) {
    if (!isDragging) return;
    (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    commitDrop(dragOverIndex ?? dragFromIndex!);
  }

  function resetOrder() {
    productOrder = selectedListe?.produits.map((p) => p.id) ?? [];
  }

  const orderModified = $derived(
    productOrder.join() !== (selectedListe?.produits.map((p) => p.id).join() ?? "")
  );

  const hasQuantityOverrides = $derived(quantityOverrides.size > 0);
  const totalPlacedAll = $derived(allPlacedBoxIds.size);
  const horsConteneur  = $derived(stats.total - totalPlacedAll);

  // --- Auto-sélections ---

  $effect(() => {
    if (!selectedListe || selectedListe.produits.length === 0) return;
    const cbm = selectedListe.produits.reduce((s, p) => s + (p.cbm_carton ?? 0) * (p.qte_carton ?? 1), 0);
    const kg  = selectedListe.produits.reduce((s, p) => s + (p.poids_brut_kg ?? 0), 0);
    const res = conteneurOptimal(cbm, kg);
    if (res.conteneur && res.conteneur.code !== selectedConteneurCode) {
      const next = res.conteneur.code;
      queueMicrotask(() => {
        if (selectedConteneurCode !== next) selectedConteneurCode = next;
      });
    }
  });

  $effect(() => {
    if (listes.length > 0 && selectedListeId === null) {
      const latest = [...listes].sort(
        (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      )[0];
      queueMicrotask(() => {
        if (selectedListeId === null) selectedListeId = latest.id;
      });
    }
  });
</script>

{#if showClientStudio}
  <CargoClientStudio {listes} bind:selectedListeId onCatalog={() => onNavigate('catalogue')}
    onAdvanced={() => { showClientStudio = false; showTransportCompare = true; }}
    onClose={() => (showClientStudio = false)} />
{:else if showTransportCompare}
  <CargoTransportCompare {listes} bind:selectedListeId onClose={() => { showTransportCompare = false; showClientStudio = true; }} />
{:else}
<div class="flex flex-col h-full overflow-hidden">
  <TopBar title="Visualisation 3D" subtitle="Chargement conteneur">
    {#snippet actions()}
      <button onclick={() => (showClientStudio = true)}
        class="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-text)] hover:border-[var(--color-primary)]">
        Comparer avion / conteneur
      </button>
      <button
        onclick={() => (showCargoCalculator = true)}
        class="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-text)] hover:border-[var(--color-primary)]"
      >
        <Calculator size={15} /> Calculateur cargo
      </button>
      <select
        bind:value={selectedListeId}
        class="text-sm bg-[var(--color-card)] border border-[var(--color-border)]
               text-[var(--color-text)] rounded-lg px-2 py-1.5 focus:outline-none
               focus:ring-2 focus:ring-[var(--color-primary)]"
        aria-label="Liste de prix"
      >
        {#if listes.length === 0}
          <option value={null}>Aucune liste</option>
        {:else}
          {#each listes as liste (liste.id)}
            <option value={liste.id}>{liste.titre}</option>
          {/each}
        {/if}
      </select>
      <select
        bind:value={selectedConteneurCode}
        class="text-sm bg-[var(--color-card)] border border-[var(--color-border)]
               text-[var(--color-text)] rounded-lg px-2 py-1.5 focus:outline-none
               focus:ring-2 focus:ring-[var(--color-primary)]"
        aria-label="Type de conteneur"
      >
        {#each conteneurs as ctn (ctn.code)}
          <option value={ctn.code}>{ctn.label} — {ctn.volume_m3} m³</option>
        {/each}
      </select>
      <button
        onclick={() => (isSplitScreen = !isSplitScreen)}
        class="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border transition-colors
               {isSplitScreen
                 ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/15 text-[var(--color-primary)]'
                 : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-primary)]'}"
        title={isSplitScreen ? "Quitter la comparaison" : "Comparer deux conteneurs"}
        aria-pressed={isSplitScreen}
      >
        <Columns2 size={13} />
        Comparer
      </button>
      {#if stats.total > 0}
        <button
          onclick={handlePrintReport}
          class="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border
                 border-[var(--color-border)] bg-[var(--color-card)]
                 text-[var(--color-muted)] hover:text-[var(--color-text)]
                 hover:border-[var(--color-primary)] transition-colors"
          title="Imprimer le rapport de chargement"
        >
          <FileText size={13} />
          Rapport
        </button>
        <button
          onclick={() => sceneRef?.exportPng()}
          class="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border
                 border-[var(--color-border)] bg-[var(--color-card)]
                 text-[var(--color-muted)] hover:text-[var(--color-text)]
                 hover:border-[var(--color-primary)] transition-colors"
          title="Exporter en PNG"
          aria-label="Exporter la scène en PNG"
        >
          <Download size={13} />
          PNG
        </button>
      {/if}
    {/snippet}
  </TopBar>

  {#if applyVolumeIncrease && volumeIncrease > 0}
    <div class="flex items-center justify-between gap-3 px-4 py-2 text-xs bg-[var(--color-card)] text-[var(--color-muted)]">
      <span>Placement 3D avec majoration de volume de {volumeIncrease} %</span>
      <button class="text-[var(--color-primary)] hover:underline" onclick={() => (applyVolumeIncrease = false)}>Désactiver</button>
    </div>
  {/if}

  <div class="flex flex-1 overflow-hidden">
    <!-- Panneau gauche -->
    <aside
      class="w-64 shrink-0 flex flex-col gap-3 p-4 bg-[var(--color-surface)]
             border-r border-[var(--color-border)] overflow-hidden"
    >
      <!-- Conteneur info -->
      <div>
        <p class="text-xs text-[var(--color-muted)] uppercase tracking-wide mb-1">
          Conteneur
          {#if allContainers.length > 1}
            <span class="ml-1 font-semibold text-[var(--color-primary)]">
              {activeIdx + 1}/{allContainers.length}
            </span>
          {/if}
        </p>
        <p class="text-sm font-semibold text-[var(--color-text)]">
          {conteneur.code} — {conteneur.volume_m3} m³
        </p>
        <p class="text-xs text-[var(--color-muted)]">{conteneur.label}</p>
      </div>

      <!-- CBM -->
      <div>
        <p class="text-xs text-[var(--color-muted)] mb-1">
          Volume CBM
          <span class="text-[var(--color-text)] font-medium">
            {stats.activeCbm.toFixed(2)} / {conteneur.volume_m3} m³
          </span>
        </p>
        <div class="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
          <div
            class="h-full rounded-full transition-all duration-500"
            style="width: {stats.remplissage.toFixed(1)}%; background: {fillColor};"
          ></div>
        </div>
        <p class="text-xs mt-0.5 font-medium" style="color: {fillColor};">
          {stats.remplissage.toFixed(1)}%
        </p>
      </div>

      <!-- Poids -->
      <div>
        <p class="text-xs text-[var(--color-muted)] mb-1">
          Poids
          <span class="text-[var(--color-text)] font-medium">
            {stats.activeKg.toFixed(0)} / {conteneur.charge_max_kg.toLocaleString()} kg
          </span>
        </p>
        <div class="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
          <div
            class="h-full rounded-full transition-all duration-500"
            style="width: {pctPoids.toFixed(1)}%; background: {poidsColor(pctPoids)};"
          ></div>
        </div>
        <p class="text-xs mt-0.5 font-medium" style="color: {poidsColor(pctPoids)};">
          {pctPoids.toFixed(1)}%
        </p>
      </div>

      <!-- Équilibre par quadrants -->
      <div>
        <div class="flex items-center justify-between mb-1.5">
          <p class="text-xs text-[var(--color-muted)] uppercase tracking-wide">Équilibre</p>
          {#if activePlaced.length > 0}
            {#if balanceReport.ok}
              <span class="text-[9px] font-medium" style="color:#16a34a;">✓ OK · {balanceReport.score}/100</span>
            {:else}
              <span class="text-[9px] font-medium text-amber-400">⚠ {balanceReport.score}/100</span>
            {/if}
          {/if}
        </div>
        {#if activePlaced.length > 0}
          {@const q = balanceReport.quadrants}
          <div class="grid grid-cols-2 gap-px">
            {#each [
              { label: 'AV-G', pct: q.frontLeft  },
              { label: 'AV-D', pct: q.frontRight },
              { label: 'AR-G', pct: q.rearLeft   },
              { label: 'AR-D', pct: q.rearRight  },
            ] as cell (cell.label)}
              {@const bad = cell.pct > 0.30}
              <div class="flex flex-col items-center py-1.5 rounded text-[9px]
                          {bad
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-[var(--color-card)] text-[var(--color-muted)]'}">
                <span class="leading-none mb-0.5">{cell.label}</span>
                <span class="font-semibold leading-none
                             {bad ? 'text-amber-400' : 'text-[var(--color-text)]'}">
                  {(cell.pct * 100).toFixed(0)}%
                </span>
              </div>
            {/each}
          </div>
          <p class="text-[9px] text-[var(--color-muted)] mt-1 text-right">
            CoG · X {cogReport.x.toFixed(2)} m · Y {cogReport.y.toFixed(2)} m
          </p>
        {:else}
          <p class="text-[10px] text-[var(--color-muted)]">Aucun carton placé</p>
        {/if}
      </div>

      <!-- Forme -->
      <div>
        <p class="text-xs text-[var(--color-muted)] uppercase tracking-wide mb-1.5">Forme</p>
        <div class="flex gap-1">
          {#each [
            { value: "box",      label: "▬", title: "Carton (rectangle)" },
            { value: "cylinder", label: "⬭", title: "Cylindre / fût" },
            { value: "sphere",   label: "●", title: "Sphère / balle" },
          ] as shape (shape.value)}
            <button
              onclick={() => (boxShape = shape.value as BoxShape)}
              title={shape.title}
              class="flex-1 py-1.5 text-sm rounded-lg border transition-colors
                     {boxShape === shape.value
                       ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/15 text-[var(--color-primary)]'
                       : 'border-[var(--color-border)] text-[var(--color-muted)] hover:bg-[var(--color-card)]'}"
            >
              {shape.label}
            </button>
          {/each}
        </div>
      </div>

      <!-- Mode empilement -->
      <div>
        <p class="text-xs text-[var(--color-muted)] uppercase tracking-wide mb-1.5">Empilement</p>
        <div class="flex flex-col gap-1">
          {#each [
            { value: "optimal",  icon: "⚡", label: "Optimal",      desc: "Densité max — gravité + LVF + support" },
            { value: "colonnes", icon: "⬆",  label: "Colonnes",     desc: "Empilage vertical — colonnes stables" },
            { value: "couches",  icon: "≋",  label: "Couches",      desc: "Couche par couche — boîtes plates d'abord" },
            { value: "strates",  icon: "☰",  label: "Strates",      desc: "Tiers ±10 cm — strates visuelles nettes" },
            { value: "pack",     icon: "⊟",  label: "Par produit",  desc: "Blocs groupés — lourds au fond" },
            { value: "manual",   icon: "≡",  label: "Manuel",       desc: "Ordre légende — fragiles en dernier" },
          ] as m (m.value)}
            {@const active = packingMode === m.value}
            <button
              onclick={() => { packingModeManual = true; packingMode = m.value as typeof packingMode; }}
              class="flex items-center gap-2.5 px-2.5 py-2 rounded-lg border text-left transition-colors
                     {active
                       ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                       : 'border-[var(--color-border)] hover:bg-[var(--color-card)]'}"
            >
              <span class="text-sm w-4 text-center shrink-0 leading-none
                           {active ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)]'}"
              >{m.icon}</span>
              <div class="flex-1 min-w-0">
                <p class="text-xs font-medium leading-none mb-0.5
                          {active ? 'text-[var(--color-primary)]' : 'text-[var(--color-text)]'}"
                >{m.label}</p>
                <p class="text-[10px] text-[var(--color-muted)] leading-snug">{m.desc}</p>
              </div>
              {#if active}
                <span class="text-[var(--color-primary)] text-xs shrink-0 leading-none">
                  {packingModeManual ? "✓" : "✦"}
                </span>
              {/if}
            </button>
          {/each}
        </div>
      </div>

      <!-- Onglets conteneurs (stats par conteneur) -->
      {#if allContainers.length > 1}
        <div>
          <p class="text-xs text-[var(--color-muted)] uppercase tracking-wide mb-1.5">Conteneurs</p>
          <div class="flex flex-wrap gap-1 mb-2">
            {#each allContainers as _, i (i)}
              <button
                onclick={() => (activeContainerIdx = i)}
                class="text-[10px] px-2 py-1 rounded border transition-colors
                       {activeIdx === i
                         ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/15 text-[var(--color-primary)] font-semibold'
                         : 'border-[var(--color-border)] text-[var(--color-muted)] hover:bg-[var(--color-card)]'}"
              >
                Ctn {i + 1} — {(containerFills[i] ?? 0).toFixed(0)}%
              </button>
            {/each}
          </div>
          <!-- Mini-table stats par conteneur -->
          <table class="w-full text-[10px] border-collapse">
            <thead>
              <tr class="text-[var(--color-muted)] border-b border-[var(--color-border)]">
                <th class="text-left py-0.5 pr-2 font-medium">Ctn</th>
                <th class="text-right py-0.5 px-1 font-medium">CBM (m³)</th>
                <th class="text-right py-0.5 px-1 font-medium">Vol %</th>
                <th class="text-right py-0.5 px-1 font-medium">Kg</th>
                <th class="text-right py-0.5 pl-1 font-medium">Kg %</th>
              </tr>
            </thead>
            <tbody>
              {#each allContainers as cBoxes, i (i)}
                {@const cCbm = cBoxes.filter(b => b.placed).reduce((s, b) => s + (b.cbmCarton ?? b.depth * b.width * b.height), 0)}
                {@const cKg  = cBoxes.filter(b => b.placed).reduce((s, b) => s + (b.poidsKg ?? 0), 0)}
                {@const vPct = conteneur.volume_m3 > 0 ? Math.min(100, cCbm / conteneur.volume_m3 * 100) : 0}
                {@const kPct = conteneur.charge_max_kg > 0 ? Math.min(100, cKg / conteneur.charge_max_kg * 100) : 0}
                <tr class="border-b border-[var(--color-border)]/30
                           {activeIdx === i ? 'bg-[var(--color-primary)]/5' : ''}">
                  <td class="py-0.5 pr-2 font-medium text-[var(--color-text)]">{i + 1}</td>
                  <td class="py-0.5 px-1 text-right text-[var(--color-text)] tabular-nums">{cCbm.toFixed(2)}/{conteneur.volume_m3}</td>
                  <td class="py-0.5 px-1 text-right tabular-nums font-medium
                             {vPct >= 85 ? 'text-amber-400' : vPct >= 60 ? 'text-green-400' : 'text-[var(--color-muted)]'}">{vPct.toFixed(0)}%</td>
                  <td class="py-0.5 px-1 text-right text-[var(--color-text)] tabular-nums">{cKg.toFixed(0)}</td>
                  <td class="py-0.5 pl-1 text-right tabular-nums font-medium
                             {kPct >= 90 ? 'text-amber-400' : 'text-[var(--color-muted)]'}">{kPct.toFixed(0)}%</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}

      <!-- Légende + drag & drop + contrôles quantité -->
      {#if legend.length > 0}
        <div class="flex-1 min-h-0 flex flex-col">

          <!-- En-tête -->
          <div class="flex items-center justify-between mb-1.5 shrink-0">
            <p class="text-xs text-[var(--color-muted)] uppercase tracking-wide">Légende</p>
            <div class="flex gap-1">
              {#if highlightedLegendId !== null}
                <button
                  onclick={() => (highlightedLegendId = null)}
                  class="text-[10px] text-[var(--color-muted)] hover:text-[var(--color-text)]
                         px-1.5 py-0.5 rounded border border-[var(--color-border)] transition-colors"
                  title="Effacer la surbrillance"
                >✕</button>
              {/if}
              {#if orderModified || hasQuantityOverrides}
                <button
                  onclick={() => { resetOrder(); quantityOverrides = new Map(); }}
                  class="text-[10px] text-[var(--color-muted)] hover:text-[var(--color-text)]
                         px-1.5 py-0.5 rounded border border-[var(--color-border)] transition-colors"
                  title="Remettre l'ordre et les quantités d'origine"
                >↺ reset</button>
              {/if}
            </div>
          </div>

          <!-- Liste draggable -->
          <ul
            bind:this={listEl}
            class="flex flex-col gap-1 overflow-y-auto flex-1 min-h-0 pr-0.5"
            onmouseleave={() => { if (!isDragging) highlightedLegendId = null; }}
            role="list"
          >
            {#each legend as item, idx (item.id)}
              {@const pct       = item.total > 0 ? (item.placed / item.total) * 100 : 0}
              {@const allPlaced = item.placed === item.total && item.total > 0}
              {@const isBeingDragged = dragFromIndex === idx}
              {@const isDropTarget   = dragOverIndex === idx && dragFromIndex !== idx}

              <li
                onmouseenter={() => { if (!isDragging) highlightedLegendId = item.id; }}
                class="rounded-md px-2 py-1.5 select-none transition-all
                       {isBeingDragged  ? 'opacity-40 scale-95' : ''}
                       {isDropTarget    ? 'ring-1 ring-[var(--color-primary)] bg-[var(--color-primary)]/10' : ''}
                       {!isBeingDragged && !isDropTarget
                         ? highlightedLegendId === item.id
                           ? 'bg-[var(--color-card)] ring-1 ring-[var(--color-border)]'
                           : 'hover:bg-[var(--color-card)]/70'
                         : ''}"
              >
                <!-- Ligne 1 : handle + couleur + label + [−] qty [+] -->
                <div class="flex items-center gap-1 min-w-0">
                  <!-- Drag handle — pointer events (compatible Tauri/WebView2) -->
                  <span
                    onpointerdown={(e) => onHandlePointerDown(e, idx)}
                    onpointermove={onHandlePointerMove}
                    onpointerup={onHandlePointerUp}
                    onpointercancel={endDrag}
                    class="text-[var(--color-muted)]/40 hover:text-[var(--color-muted)]
                           text-base leading-none shrink-0 px-0.5 touch-none
                           {isDragging && dragFromIndex === idx ? 'cursor-grabbing' : 'cursor-grab'}"
                    title="Glisser pour réordonner"
                  >⠿</span>

                  <button
                    type="button"
                    onclick={() => (highlightedLegendId = highlightedLegendId === item.id ? null : item.id)}
                    class="flex items-center gap-1 min-w-0 flex-1 text-left"
                    aria-pressed={highlightedLegendId === item.id}
                    title="Surbrillance"
                  >
                    <!-- Couleur -->
                    <span
                      class="w-2.5 h-2.5 rounded-sm shrink-0"
                      style="background: {item.color};"
                    ></span>

                    <!-- Label -->
                    <span
                      class="text-xs text-[var(--color-text)] truncate flex-1 min-w-0"
                      title={item.label}
                    >{item.label}</span>
                  </button>

                  <!-- Contrôles quantité -->
                  <div
                    class="flex items-center gap-px shrink-0"
                    draggable="false"
                    ondragstart={(e) => e.stopPropagation()}
                    role="group"
                    aria-label="Quantité"
                  >
                    <button
                      onclick={(e) => { e.stopPropagation(); adjustQty(item.id, item.storeQty, -1); }}
                      disabled={item.total === 0}
                      class="w-4 h-4 flex items-center justify-center rounded text-[10px] leading-none
                             border border-[var(--color-border)] transition-colors
                             {item.total === 0
                               ? 'opacity-30 cursor-default'
                               : 'hover:bg-[var(--color-card)] hover:text-[var(--color-text)]'}
                             text-[var(--color-muted)]"
                      title="Réduire la quantité"
                      aria-label="Réduire"
                    >−</button>

                    <span
                      class="text-[10px] w-6 text-center leading-none
                             {item.modified ? 'text-amber-400 font-semibold' : 'text-[var(--color-muted)]'}"
                      title="{item.modified ? `Modifié (origine : ${item.storeQty})` : 'Quantité d\'origine'}"
                    >{item.total}</span>

                    <button
                      onclick={(e) => { e.stopPropagation(); adjustQty(item.id, item.storeQty, +1); }}
                      class="w-4 h-4 flex items-center justify-center rounded text-[10px] leading-none
                             border border-[var(--color-border)] transition-colors
                             hover:bg-[var(--color-card)] hover:text-[var(--color-text)]
                             text-[var(--color-muted)]"
                      title="Augmenter la quantité"
                      aria-label="Augmenter"
                    >+</button>
                  </div>
                </div>

                <!-- Barre placed/total (masquée si qty=0) -->
                {#if item.total > 0}
                  <div class="mt-1 h-1 rounded-full bg-[var(--color-border)] overflow-hidden">
                    <div
                      class="h-full rounded-full transition-all duration-300"
                      style="width: {pct.toFixed(0)}%; background: {allPlaced ? item.color : '#f59e0b'};"
                    ></div>
                  </div>

                  <!-- Compteurs + CBM -->
                  <div class="flex justify-between mt-0.5">
                    <span class="text-[10px] {allPlaced ? 'text-[var(--color-muted)]' : 'text-amber-400'}">
                      {item.placed}/{item.total} ctn
                    </span>
                    {#if item.cbm > 0}
                      <span class="text-[10px] text-[var(--color-muted)]">
                        {item.cbm.toFixed(2)} m³
                      </span>
                    {/if}
                  </div>
                {:else}
                  <p class="text-[10px] text-[var(--color-muted)]/60 mt-1 italic">Exclu du chargement</p>
                {/if}
              </li>
            {/each}
          </ul>

          <!-- Résumé total -->
          <div class="mt-2 pt-2 border-t border-[var(--color-border)] shrink-0">
            <div class="flex justify-between text-xs">
              <span class="text-[var(--color-muted)]">Total cartons</span>
              <span
                class="font-semibold {horsConteneur > 0 ? 'text-amber-400' : ''}"
                style={horsConteneur === 0 && stats.total > 0 ? "color: #16a34a;" : ""}
              >
                {totalPlacedAll}/{stats.total}
              </span>
            </div>
            {#if allContainers.length > 1}
              <p class="text-[10px] text-[var(--color-primary)]/80 mt-0.5">
                {allContainers.length} conteneurs nécessaires
              </p>
            {/if}
            {#if horsConteneur > 0}
              <p class="text-[10px] text-amber-400/80 mt-0.5">
                {horsConteneur} carton{horsConteneur > 1 ? "s" : ""} hors conteneur
              </p>
            {/if}
          </div>
        </div>

      {:else if stats.total === 0 && selectedListe}
        <p class="text-xs text-[var(--color-muted)] mt-1">
          Aucun produit avec dimensions ou CBM
        </p>
      {/if}
    </aside>

    {#if isSplitScreen}
      <!-- ══════ Mode split-screen : 2 conteneurs côte à côte ══════ -->
      <div class="flex-1 grid grid-cols-2 overflow-hidden">

        <!-- ── Panneau gauche (primaire) ── -->
        <div class="relative overflow-hidden border-r border-[var(--color-border)]">
          <!-- Mini header gauche -->
          <div class="absolute top-0 left-0 right-0 z-20 h-8 flex items-center
                       px-3 bg-[var(--color-surface)]/90 border-b border-[var(--color-border)]
                       backdrop-blur-sm">
            <span class="text-xs font-semibold text-[var(--color-primary)]">{conteneur.code}</span>
            <span class="text-[10px] text-[var(--color-muted)] ml-1.5">
              {conteneur.volume_m3} m³ · {conteneur.charge_max_kg.toLocaleString()} kg
            </span>
          </div>

          {#if !selectedListe}
            <div class="h-full flex items-center justify-center text-[var(--color-muted)] text-sm"
                 style="background: #0a0f1a;">
              Sélectionnez une liste
            </div>
          {:else if stats.total === 0}
            <div class="h-full flex items-center justify-center text-[var(--color-muted)] text-sm"
                 style="background: #0a0f1a;">
              Aucun produit avec dimensions
            </div>
          {:else}
            <ContainerScene
              bind:this={sceneRef}
              {conteneur}
              allContainersBoxes={allContainers}
              {boxShape}
              highlightedProductId={highlightedLegendId}
              activeContainerIdx={activeIdx}
              {resetSignal}
              onBoxMove={handleBoxMove}
            />
            {#if isComputing}
              <div class="absolute inset-0 z-30 flex items-center justify-center
                           bg-[#0a0f1a]/60 backdrop-blur-sm pointer-events-none">
                <div class="flex items-center gap-2 text-sm text-[var(--color-muted)]
                             px-4 py-2 rounded-lg bg-[var(--color-surface)]/80
                             border border-[var(--color-border)]">
                  <svg class="animate-spin w-4 h-4 shrink-0" xmlns="http://www.w3.org/2000/svg"
                       fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10"
                            stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                  Calcul…
                </div>
              </div>
            {/if}
            <!-- HUD gauche -->
            <div class="absolute top-11 left-3 z-10 flex items-center gap-2 pointer-events-none flex-wrap">
              <div class="px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)]/90
                          border border-[var(--color-border)] backdrop-blur-sm
                          text-xs flex items-center gap-2">
                <span class="w-2 h-2 rounded-full shrink-0" style="background: {fillColor}"></span>
                <span class="font-semibold tabular-nums" style="color: {fillColor}">
                  {stats.remplissage.toFixed(0)}%
                </span>
                <span class="text-[var(--color-border)]">·</span>
                <span class="tabular-nums {horsConteneur > 0 ? 'text-amber-400' : 'text-[var(--color-muted)]'}">
                  {totalPlacedAll}/{stats.total}
                </span>
                <span class="text-[var(--color-border)]">·</span>
                <span class="text-[var(--color-muted)] tabular-nums">{stats.activeCbm.toFixed(2)} m³</span>
                {#if stats.activeKg > 0}
                  <span class="text-[var(--color-border)]">·</span>
                  <span class="text-[var(--color-muted)] tabular-nums">{stats.activeKg.toFixed(0)} kg</span>
                {/if}
              </div>
              {#if cogAlert}
                <div class="px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5
                            bg-amber-500/20 border border-amber-500/50 text-amber-400">
                  CoG off
                </div>
              {/if}
              {#if activePlaced.length > 0 && !balanceReport.ok}
                <div class="px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5
                            bg-orange-500/20 border border-orange-500/50 text-orange-400">
                  Déséquil.
                </div>
              {/if}
            </div>
            {#if allContainers.length > 1}
              <div class="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2">
                <button
                  onclick={() => (activeContainerIdx = Math.max(0, activeContainerIdx - 1))}
                  disabled={activeIdx === 0}
                  class="w-7 h-7 flex items-center justify-center rounded-lg
                         bg-[var(--color-surface)]/90 border border-[var(--color-border)]
                         text-[var(--color-muted)] hover:text-[var(--color-text)]
                         disabled:opacity-30 transition-colors backdrop-blur-sm text-base"
                >‹</button>
                <span class="px-3 py-1 rounded-lg bg-[var(--color-surface)]/90
                             border border-[var(--color-border)] backdrop-blur-sm
                             text-xs text-[var(--color-text)]">
                  {activeIdx + 1}/{allContainers.length}
                  <span class="text-[var(--color-muted)] ml-1">({(containerFills[activeIdx] ?? 0).toFixed(0)}%)</span>
                </span>
                <button
                  onclick={() => (activeContainerIdx = Math.min(allContainers.length - 1, activeContainerIdx + 1))}
                  disabled={activeIdx === allContainers.length - 1}
                  class="w-7 h-7 flex items-center justify-center rounded-lg
                         bg-[var(--color-surface)]/90 border border-[var(--color-border)]
                         text-[var(--color-muted)] hover:text-[var(--color-text)]
                         disabled:opacity-30 transition-colors backdrop-blur-sm text-base"
                >›</button>
              </div>
            {/if}
            <button
              onclick={() => resetSignal++}
              class="absolute top-11 right-3 z-10 p-2 rounded-lg
                     bg-[var(--color-surface)]/80 border border-[var(--color-border)]
                     text-[var(--color-muted)] hover:text-[var(--color-text)]
                     hover:bg-[var(--color-card)] transition-colors backdrop-blur-sm"
              title="Reset caméra" aria-label="Reset caméra gauche"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14"
                   viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          {/if}
        </div>

        <!-- ── Panneau droit (comparaison) ── -->
        <div class="relative overflow-hidden">
          <!-- Mini header droit : sélection conteneur -->
          <div class="absolute top-0 left-0 right-0 z-20 h-8 flex items-center gap-2
                       px-3 bg-[var(--color-surface)]/90 border-b border-[var(--color-border)]
                       backdrop-blur-sm">
            <select
              bind:value={splitConteneurCode}
              class="text-xs bg-[var(--color-card)] border border-[var(--color-border)]
                     text-[var(--color-text)] rounded px-1.5 py-0.5 focus:outline-none
                     focus:ring-1 focus:ring-[var(--color-primary)]"
              aria-label="Conteneur comparaison"
            >
              {#each conteneurs as ctn (ctn.code)}
                <option value={ctn.code}>{ctn.code} — {ctn.volume_m3} m³</option>
              {/each}
            </select>
            <span class="text-[10px] text-[var(--color-muted)]">
              {splitConteneur.charge_max_kg.toLocaleString()} kg
            </span>
          </div>

          {#if !selectedListe || splitStats.total === 0}
            <div class="h-full flex items-center justify-center text-[var(--color-muted)] text-sm"
                 style="background: #0a0f1a;">
              {#if !selectedListe}Sélectionnez une liste{:else}Aucun produit avec dimensions{/if}
            </div>
          {:else}
            <ContainerScene
              conteneur={splitConteneur}
              allContainersBoxes={splitContainers}
              {boxShape}
              highlightedProductId={highlightedLegendId}
              activeContainerIdx={splitActiveIdx}
              resetSignal={splitResetSignal}
              onBoxMove={handleSplitBoxMove}
            />
            {#if isSplitComputing}
              <div class="absolute inset-0 z-30 flex items-center justify-center
                           bg-[#0a0f1a]/60 backdrop-blur-sm pointer-events-none">
                <div class="flex items-center gap-2 text-sm text-[var(--color-muted)]
                             px-4 py-2 rounded-lg bg-[var(--color-surface)]/80
                             border border-[var(--color-border)]">
                  <svg class="animate-spin w-4 h-4 shrink-0" xmlns="http://www.w3.org/2000/svg"
                       fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10"
                            stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                  Calcul…
                </div>
              </div>
            {/if}
            <!-- HUD droit -->
            <div class="absolute top-11 left-3 z-10 flex items-center gap-2 pointer-events-none flex-wrap">
              <div class="px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)]/90
                          border border-[var(--color-border)] backdrop-blur-sm
                          text-xs flex items-center gap-2">
                <span class="w-2 h-2 rounded-full shrink-0" style="background: {splitFillColor}"></span>
                <span class="font-semibold tabular-nums" style="color: {splitFillColor}">
                  {splitStats.remplissage.toFixed(0)}%
                </span>
                <span class="text-[var(--color-border)]">·</span>
                <span class="tabular-nums {splitHorsConteneur > 0 ? 'text-amber-400' : 'text-[var(--color-muted)]'}">
                  {splitTotalPlacedAll}/{splitStats.total}
                </span>
                <span class="text-[var(--color-border)]">·</span>
                <span class="text-[var(--color-muted)] tabular-nums">{splitStats.activeCbm.toFixed(2)} m³</span>
                {#if splitStats.activeKg > 0}
                  <span class="text-[var(--color-border)]">·</span>
                  <span class="text-[var(--color-muted)] tabular-nums">{splitStats.activeKg.toFixed(0)} kg</span>
                {/if}
              </div>
              {#if splitCogAlert}
                <div class="px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5
                            bg-amber-500/20 border border-amber-500/50 text-amber-400">
                  CoG off
                </div>
              {/if}
              {#if splitActivePlaced.length > 0 && !splitBalanceReport.ok}
                <div class="px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5
                            bg-orange-500/20 border border-orange-500/50 text-orange-400">
                  Déséquil.
                </div>
              {/if}
            </div>
            {#if splitContainers.length > 1}
              <div class="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2">
                <button
                  onclick={() => (splitActiveContainerIdx = Math.max(0, splitActiveContainerIdx - 1))}
                  disabled={splitActiveIdx === 0}
                  class="w-7 h-7 flex items-center justify-center rounded-lg
                         bg-[var(--color-surface)]/90 border border-[var(--color-border)]
                         text-[var(--color-muted)] hover:text-[var(--color-text)]
                         disabled:opacity-30 transition-colors backdrop-blur-sm text-base"
                >‹</button>
                <span class="px-3 py-1 rounded-lg bg-[var(--color-surface)]/90
                             border border-[var(--color-border)] backdrop-blur-sm
                             text-xs text-[var(--color-text)]">
                  {splitActiveIdx + 1}/{splitContainers.length}
                  <span class="text-[var(--color-muted)] ml-1">({(splitContainerFills[splitActiveIdx] ?? 0).toFixed(0)}%)</span>
                </span>
                <button
                  onclick={() => (splitActiveContainerIdx = Math.min(splitContainers.length - 1, splitActiveContainerIdx + 1))}
                  disabled={splitActiveIdx === splitContainers.length - 1}
                  class="w-7 h-7 flex items-center justify-center rounded-lg
                         bg-[var(--color-surface)]/90 border border-[var(--color-border)]
                         text-[var(--color-muted)] hover:text-[var(--color-text)]
                         disabled:opacity-30 transition-colors backdrop-blur-sm text-base"
                >›</button>
              </div>
            {/if}
            <button
              onclick={() => splitResetSignal++}
              class="absolute top-11 right-3 z-10 p-2 rounded-lg
                     bg-[var(--color-surface)]/80 border border-[var(--color-border)]
                     text-[var(--color-muted)] hover:text-[var(--color-text)]
                     hover:bg-[var(--color-card)] transition-colors backdrop-blur-sm"
              title="Reset caméra" aria-label="Reset caméra droite"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14"
                   viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          {/if}
        </div>

      </div>

    {:else}
      <!-- ══════ Mode normal : scène 3D pleine largeur ══════ -->
      <div class="flex-1 overflow-hidden relative">
        {#if !selectedListe}
          <div
            class="h-full flex items-center justify-center text-[var(--color-muted)] text-sm"
            style="background: #0a0f1a;"
          >
            Sélectionnez une liste de prix pour visualiser le chargement
          </div>
        {:else if stats.total === 0}
          <div
            class="h-full flex items-center justify-center text-[var(--color-muted)] text-sm"
            style="background: #0a0f1a;"
          >
            Aucun produit avec dimensions (L/l/H cm) ou CBM dans cette liste
          </div>
        {:else}
          <ContainerScene
            bind:this={sceneRef}
            {conteneur}
            allContainersBoxes={allContainers}
            {boxShape}
            highlightedProductId={highlightedLegendId}
            activeContainerIdx={activeIdx}
            {resetSignal}
            onBoxMove={handleBoxMove}
          />

          <!-- Overlay calcul packing -->
          {#if isComputing}
            <div class="absolute inset-0 z-30 flex items-center justify-center
                         bg-[#0a0f1a]/60 backdrop-blur-sm pointer-events-none">
              <div class="flex items-center gap-2 text-sm text-[var(--color-muted)]
                           px-4 py-2 rounded-lg bg-[var(--color-surface)]/80
                           border border-[var(--color-border)]">
                <svg class="animate-spin w-4 h-4 shrink-0" xmlns="http://www.w3.org/2000/svg"
                     fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10"
                          stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                </svg>
                Calcul en cours…
              </div>
            </div>
          {/if}

          <!-- HUD stats (haut gauche) -->
          <div class="absolute top-3 left-3 z-10 flex items-center gap-2 pointer-events-none flex-wrap">
            <div class="px-2.5 py-1.5 rounded-lg bg-[var(--color-surface)]/90
                        border border-[var(--color-border)] backdrop-blur-sm
                        text-xs flex items-center gap-2">
              <span class="w-2 h-2 rounded-full shrink-0" style="background: {fillColor}"></span>
              <span class="font-semibold tabular-nums" style="color: {fillColor}">
                {stats.remplissage.toFixed(0)}%
              </span>
              <span class="text-[var(--color-border)]">·</span>
              <span class="tabular-nums {horsConteneur > 0 ? 'text-amber-400' : 'text-[var(--color-muted)]'}">
                {totalPlacedAll}/{stats.total} ctn
              </span>
              <span class="text-[var(--color-border)]">·</span>
              <span class="text-[var(--color-muted)] tabular-nums">
                {stats.activeCbm.toFixed(2)} m³
              </span>
              {#if stats.activeKg > 0}
                <span class="text-[var(--color-border)]">·</span>
                <span class="text-[var(--color-muted)] tabular-nums">
                  {stats.activeKg.toFixed(0)} kg
                </span>
              {/if}
            </div>

            <!-- CoG alert chip -->
            {#if cogAlert}
              <div class="px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5
                          bg-amber-500/20 border border-amber-500/50 text-amber-400">
                ⚠ CoG décentré
              </div>
            {/if}

            <!-- Balance chip -->
            {#if activePlaced.length > 0 && !balanceReport.ok}
              <div class="px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5
                          bg-orange-500/20 border border-orange-500/50 text-orange-400">
                ⚖ Déséquilibre
              </div>
            {/if}
          </div>

          <!-- Navigation conteneurs (bas centré) — visible si N > 1 -->
          {#if allContainers.length > 1}
            <div class="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2">
              <button
                onclick={() => (activeContainerIdx = Math.max(0, activeContainerIdx - 1))}
                disabled={activeIdx === 0}
                class="w-7 h-7 flex items-center justify-center rounded-lg
                       bg-[var(--color-surface)]/90 border border-[var(--color-border)]
                       text-[var(--color-muted)] hover:text-[var(--color-text)]
                       disabled:opacity-30 transition-colors backdrop-blur-sm text-base"
              >‹</button>
              <span class="px-3 py-1 rounded-lg bg-[var(--color-surface)]/90
                           border border-[var(--color-border)] backdrop-blur-sm
                           text-xs text-[var(--color-text)]">
                Conteneur <span class="font-semibold text-[var(--color-primary)]">{activeIdx + 1}</span>
                / {allContainers.length}
                <span class="text-[var(--color-muted)] ml-1">
                  ({(containerFills[activeIdx] ?? 0).toFixed(0)}%)
                </span>
              </span>
              <button
                onclick={() => (activeContainerIdx = Math.min(allContainers.length - 1, activeContainerIdx + 1))}
                disabled={activeIdx === allContainers.length - 1}
                class="w-7 h-7 flex items-center justify-center rounded-lg
                       bg-[var(--color-surface)]/90 border border-[var(--color-border)]
                       text-[var(--color-muted)] hover:text-[var(--color-text)]
                       disabled:opacity-30 transition-colors backdrop-blur-sm text-base"
              >›</button>
            </div>
          {/if}

          <!-- Reset caméra -->
          <button
            onclick={() => resetSignal++}
            class="absolute top-3 right-3 z-10 p-2 rounded-lg
                   bg-[var(--color-surface)]/80 border border-[var(--color-border)]
                   text-[var(--color-muted)] hover:text-[var(--color-text)]
                   hover:bg-[var(--color-card)] transition-colors backdrop-blur-sm"
            title="Réinitialiser la caméra"
            aria-label="Réinitialiser la caméra"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg" width="14" height="14"
              viewBox="0 0 24 24" fill="none" stroke="currentColor"
              stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
            >
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
        {/if}
      </div>
    {/if}
  </div>
</div>

<Modal open={showCargoCalculator} title="Calculateur aérien et cargo" wide onClose={() => (showCargoCalculator = false)}>
  <CargoPreviewCalculator produits={selectedListe?.produits ?? []} bind:percentage={volumeIncrease} bind:applyToScene={applyVolumeIncrease} />
</Modal>
{/if}
