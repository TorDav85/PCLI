<script lang="ts">
  import { Upload, AlertTriangle, Check } from "lucide-svelte";
  import Modal from "./Modal.svelte";
  import { readExcelRaw, findHeaderRow } from "../services/excel";
  import { detecterMapping, parserLignes } from "../services/parsing";
  import { produitsStore } from "../stores/produits.store";
  import type { Produit } from "../stores/produits.store";
  import type { ColonneMapping, RapportImport } from "../services/parsing";
  import { validerProduit } from "../services/validation";

  interface Props {
    open: boolean;
    listeId: string | null;
    onClose: () => void;
    onImported: (count: number) => void;
  }

  let { open, listeId, onClose, onImported }: Props = $props();

  type Step = "upload" | "review" | "mapping";
  let step = $state<Step>("upload");
  let rawAoa = $state<(string | number | null)[][]>([]);
  let headerRowIndex = $state(0);
  let mapping = $state<ColonneMapping>({});
  let confiance = $state(0);
  let rapport = $state<RapportImport | null>(null);
  let loading = $state(false);
  let fileError = $state("");
  let dupStrategy = $state<'skip' | 'overwrite'>('skip');
const currentListe=$derived(listeId?$produitsStore.find(function(l){return l.id===listeId;})??null:null);

  // Recalcule headers + mapping quand l'utilisateur change la ligne d'en-tête
  const headers = $derived(rawAoa.length > headerRowIndex
    ? rawAoa[headerRowIndex].map((h) => String(h ?? ""))
    : []);


  const CHAMPS: { key: keyof ColonneMapping; label: string }[] = [
    { key: "ref", label: "Référence" },
    { key: "description", label: "Description" },
    { key: "qty", label: "Qté / carton" },
    { key: "prix", label: "Prix unitaire" },
    { key: "devise", label: "Devise" },
    { key: "cbm", label: "CBM / carton" },
    { key: "poids", label: "Poids brut (kg)" },
    { key: "moq", label: "MOQ" },
  ];

  // Devise inférée depuis le header de la colonne prix (ex: "UNIT PRICE IN RMB" → CNY)
  const deviseInferee = $derived((): string | null => {
    if (mapping.devise !== undefined) return null;
    const prixHeader = mapping.prix !== undefined ? (headers[mapping.prix] ?? "") : "";
    const txt = prixHeader.toUpperCase();
    if (txt.includes("EUR") || txt.includes("€")) return "EUR";
    if (txt.includes("CNY") || txt.includes("RMB") || txt.includes("¥")) return "CNY";
    if (txt.includes("USD") || txt.includes("$")) return "USD";
    return null;
  });

  async function handleFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    fileError = "";
    const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 Mo
    if (file.size > MAX_FILE_SIZE) {
      fileError = "Fichier trop volumineux (max 50 Mo).";
      return;
    }
    loading = true;
    try {
      const buffer = await file.arrayBuffer();
      const aoa = readExcelRaw(buffer);
      if (aoa.length === 0) {
        fileError = "Fichier vide ou format non reconnu.";
        return;
      }
      rawAoa = aoa;
      // Auto-détection de la ligne d'en-tête
      headerRowIndex = findHeaderRow(aoa, detecterMapping);
      applyDetection();
    } catch (err) {
      fileError = `Erreur de lecture : ${err}`;
    } finally {
      loading = false;
    }
  }

  function applyDetection() {
    const hdrs = rawAoa[headerRowIndex]?.map((h) => String(h ?? "")) ?? [];
    const { mapping: m, confiance_pct } = detecterMapping(hdrs);
    mapping = { ...m };
    confiance = confiance_pct;
    buildRapport();
    step = confiance >= 80 ? "review" : "mapping";
  }

  function buildRapport() {
    const rows = rawAoa.slice(headerRowIndex + 1);
    const { produits, ignorees } = parserLignes(rows, mapping);
    rapport = {
      nb_lignes_total: rows.length,
      nb_lignes_importees: produits.length,
      nb_lignes_ignorees: ignorees.length,
      lignes_ignorees: ignorees,
      mapping_utilise: mapping,
      confiance_pct: confiance,
    };
  }

  function handleHeaderRowChange(delta: number) {
    const next = headerRowIndex + delta;
    if (next < 0 || next >= rawAoa.length) return;
    headerRowIndex = next;
    applyDetection();
  }

  function applyMapping() {
    buildRapport();
    step = "review";
  }

  function parseAmount(v: unknown): number | null {
    if (v === null || v === undefined) return null;
    const n = parseFloat(String(v).replace(',', '.').replace(/[^0-9,.-]/g, ''));
    return Number.isFinite(n) ? n : null;
  }

  // Also checks prix column header for currency tokens (e.g. "1 CAN PRICE EUR")
  function inferDevise(rawDevise: unknown, rawPrix: unknown, prixColHeader: string, fallback: string): string {
    const txt = (String(rawDevise ?? '') + ' ' + String(rawPrix ?? '') + ' ' + prixColHeader).toUpperCase();
    if (txt.includes("EUR") || txt.includes("€")) return "EUR";
    if (txt.includes("CNY") || txt.includes("RMB") || txt.includes("¥")) return "CNY";
    if (txt.includes("USD") || txt.includes("$")) return "USD";
    return fallback;
  }

  function resoudreItem(p: Record<string, string | number | null>): Omit<Produit, "id" | "ordre"> | null {
    const hdrs = rawAoa[headerRowIndex]?.map((h) => String(h ?? "")) ?? [];
    const prixColHeader = mapping.prix !== undefined ? (hdrs[mapping.prix] ?? "") : "";
    const fallbackDevise = currentListe?.devise ?? "CNY";

    const ref = String(p.ref ?? "").trim();
    if (!ref) return null;                  // Référence obligatoire

    const pa_devise = parseAmount(p.prix);
    if (pa_devise === null) return null;    // Prix obligatoire (pas de défaut 0)

    return {
      ref,
      description: String(p.description ?? ""),
      devise: inferDevise(p.devise, p.prix, prixColHeader, fallbackDevise),
      pa_devise,
      marge: null,
      qte_carton: parseAmount(p.qty),
      qte_unite_ctn: null,
      cbm_carton: parseAmount(p.cbm),
      poids_brut_kg: parseAmount(p.poids),
      dim_l_cm: null,
      dim_l2_cm: null,
      dim_h_cm: null,
      moq: parseAmount(p.moq),
      notes: "",
      shape: null,
      gout: null,
      taille: null,
      hs_code: null,
      fragile: false,
    };
  }

  // Refs déjà présentes dans la liste cible
  const existingRefs = $derived(new Set(currentListe?.produits.map((p) => p.ref) ?? []));

  // Refs de l'import qui entrent en conflit avec la liste existante
  const dupRefs = $derived.by((): Set<string> => {
    if (!rapport) return new Set();
    const rows = rawAoa.slice(headerRowIndex + 1);
    const { produits } = parserLignes(rows, mapping);
    const dups = new Set<string>();
    for (const p of produits) {
      const item = resoudreItem(p);
      if (item && existingRefs.has(item.ref)) dups.add(item.ref);
    }
    return dups;
  });

  // Nombre réel de produits qui seront importés (après validation + stratégie dup)
  const nbValidItems = $derived.by((): number => {
    if (!rapport) return 0;
    const rows = rawAoa.slice(headerRowIndex + 1);
    const { produits } = parserLignes(rows, mapping);
    return produits
      .map(resoudreItem)
      .filter((x): x is Omit<Produit, "id" | "ordre"> => x !== null)
      .filter((item) => dupStrategy !== 'skip' || !existingRefs.has(item.ref))
      .length;
  });

  const previewRows = $derived((() => {
    if (!rapport) return [];
    const rows = rawAoa.slice(headerRowIndex + 1);
    const { produits } = parserLignes(rows, mapping);
    const valid: Array<{ item: Omit<Produit, "id" | "ordre">; errs: ReturnType<typeof validerProduit> }> = [];
    for (const p of produits) {
      if (valid.length >= 5) break;
      const item = resoudreItem(p);
      if (!item) continue;
      valid.push({ item, errs: validerProduit(item) });
    }
    return valid;
  })());

  const nbAvecAvertissements = $derived((() => {
    if (!rapport) return 0;
    const rows = rawAoa.slice(headerRowIndex + 1);
    const { produits } = parserLignes(rows, mapping);
    return produits
      .map(resoudreItem)
      .filter((item): item is Omit<Produit, "id" | "ordre"> => item !== null)
      .filter((item) => validerProduit(item).length > 0).length;
  })());

  function handleConfirm() {
    if (!listeId) return;
    const rows = rawAoa.slice(headerRowIndex + 1);
    const { produits } = parserLignes(rows, mapping);
    const allItems = produits
      .map(resoudreItem)
      .filter((x): x is Omit<Produit, "id" | "ordre"> => x !== null);

    const existingByRef = new Map(currentListe?.produits.map((p) => [p.ref, p.id]) ?? []);
    const toAdd: typeof allItems = [];
    let updated = 0;

    for (const item of allItems) {
      const existingId = existingByRef.get(item.ref);
      if (existingId) {
        if (dupStrategy === 'overwrite') {
          produitsStore.updateProduit(listeId, existingId, item);
          updated++;
        }
        // 'skip' → doublon ignoré
      } else {
        toAdd.push(item);
      }
    }
    if (toAdd.length > 0) produitsStore.addProduits(listeId, toAdd);
    onImported(toAdd.length + updated);
    reset();
  }

  function reset() {
    step = "upload";
    rawAoa = [];
    headerRowIndex = 0;
    rapport = null;
    mapping = {};
    confiance = 0;
    fileError = "";
    dupStrategy = 'skip';
  }

  function handleClose() {
    reset();
    onClose();
  }
</script>

<Modal
  open={open}
  title="Importer un fichier"
  onClose={handleClose}
  onConfirm={step === "review" ? handleConfirm : step === "mapping" ? applyMapping : undefined}
  confirmLabel={step === "review"
    ? `Importer ${nbValidItems} produit${nbValidItems !== 1 ? 's' : ''}`
    : "Valider le mapping"}
>
  {#snippet children()}
    <div class="flex flex-col gap-4 text-sm min-w-[30rem]">

      {#if step === "upload"}
        <!-- Zone de dépôt fichier -->
        <div class="flex flex-col items-center gap-3 py-8 border-2 border-dashed border-[var(--color-border)] rounded-xl">
          <Upload size={32} class="text-[var(--color-muted)]" />
          <p class="text-[var(--color-muted)]">Sélectionnez un fichier .xlsx, .xls ou .csv</p>
          <label
            class="px-4 py-2 bg-[var(--color-primary)] text-white rounded-lg cursor-pointer
                   hover:bg-[var(--color-primary-hover)] transition-colors"
          >
            {loading ? "Lecture…" : "Choisir un fichier"}
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onchange={handleFile}
              class="hidden"
              disabled={loading}
            />
          </label>
        </div>
        {#if fileError}
          <p class="text-xs text-[var(--color-danger)] flex items-center gap-1.5">
            <AlertTriangle size={12} />
            {fileError}
          </p>
        {/if}

      {:else if step === "mapping"}
        <!-- Sélecteur de ligne d'en-tête -->
        <div class="flex items-center gap-3 px-3 py-2.5 bg-[var(--color-card)] rounded-lg">
          <span class="text-xs text-[var(--color-muted)] shrink-0">Ligne d'en-tête :</span>
          <div class="flex items-center gap-2">
            <button
              onclick={() => handleHeaderRowChange(-1)}
              disabled={headerRowIndex === 0}
              class="px-2 py-0.5 rounded bg-[var(--color-border)] text-[var(--color-text)]
                     hover:bg-[var(--color-muted)]/30 disabled:opacity-30 text-xs font-mono"
            >−</button>
            <span class="text-xs font-medium text-[var(--color-text)] w-8 text-center">
              {headerRowIndex + 1}
            </span>
            <button
              onclick={() => handleHeaderRowChange(1)}
              disabled={headerRowIndex >= rawAoa.length - 1}
              class="px-2 py-0.5 rounded bg-[var(--color-border)] text-[var(--color-text)]
                     hover:bg-[var(--color-muted)]/30 disabled:opacity-30 text-xs font-mono"
            >+</button>
          </div>
          <span class="text-xs text-[var(--color-muted)] truncate flex-1" title={headers.join(", ")}>
            → {headers.filter(Boolean).slice(0, 5).join(", ")}{headers.filter(Boolean).length > 5 ? "…" : ""}
          </span>
        </div>

        <!-- Score confiance -->
        <div class="flex items-center gap-2 px-3 py-2 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-400 text-xs">
          <AlertTriangle size={14} />
          Confiance détection : {confiance}% — Vérifiez ou ajustez le mapping ci-dessous.
        </div>

        <!-- Mapping des colonnes -->
        <div class="flex flex-col gap-1.5 max-h-64 overflow-y-auto">
          {#each CHAMPS as champ}
            <div class="flex items-center gap-3">
              <span class="w-36 text-xs text-[var(--color-muted)] shrink-0">{champ.label}</span>
              <select
                value={mapping[champ.key] !== undefined ? String(mapping[champ.key]) : ""}
                onchange={(e) => {
                  const val = (e.target as HTMLSelectElement).value;
                  if (val === "") {
                    const { [champ.key]: _, ...rest } = mapping;
                    mapping = rest;
                  } else {
                    mapping = { ...mapping, [champ.key]: parseInt(val) };
                  }
                }}
                class="flex-1 px-2 py-1 bg-[var(--color-card)] border border-[var(--color-border)]
                       rounded text-[var(--color-text)] text-xs focus:outline-none
                       focus:ring-1 focus:ring-[var(--color-primary)]"
              >
                <option value="">— ignoré —</option>
                {#each headers as h, i}
                  {#if h}
                    <option value={String(i)}>{h}</option>
                  {/if}
                {/each}
              </select>
              {#if champ.key === "devise" && deviseInferee()}
                <span class="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 shrink-0"
                      title="Devise détectée depuis le nom de la colonne prix">
                  auto: {deviseInferee()}
                </span>
              {/if}
            </div>
          {/each}
        </div>

      {:else if step === "review" && rapport}
        <!-- Résumé de l'import -->
        <div class="flex items-center gap-2 px-3 py-2 rounded-lg text-xs
             {rapport.confiance_pct >= 80
               ? 'bg-green-500/10 border border-green-500/30 text-green-400'
               : 'bg-amber-500/10 border border-amber-500/30 text-amber-400'}">
          <Check size={14} />
          Confiance mapping : {rapport.confiance_pct}% · Ligne d'en-tête : {headerRowIndex + 1}
          {#if deviseInferee()}
            · Devise auto : <strong>{deviseInferee()}</strong>
          {/if}
        </div>

        <div class="grid grid-cols-3 gap-2">
          <div class="bg-[var(--color-card)] rounded-lg p-3 text-center">
            <div class="text-xl font-bold text-[var(--color-text)]">{rapport.nb_lignes_importees}</div>
            <div class="text-xs text-[var(--color-muted)]">à importer</div>
          </div>
          <div class="bg-[var(--color-card)] rounded-lg p-3 text-center">
            <div class="text-xl font-bold text-[var(--color-text)]">{rapport.nb_lignes_ignorees}</div>
            <div class="text-xs text-[var(--color-muted)]">ignorées</div>
          </div>
          <div class="bg-[var(--color-card)] rounded-lg p-3 text-center">
            <div class="text-xl font-bold text-[var(--color-text)]">{rapport.nb_lignes_total}</div>
            <div class="text-xs text-[var(--color-muted)]">total lignes</div>
          </div>
        </div>

        <!-- Avertissement : lignes ignorées par validation (ref vide ou prix absent) -->
        {#if nbValidItems < rapport.nb_lignes_importees}
          {@const nbIgnored = rapport.nb_lignes_importees - nbValidItems}
          <div class="flex items-center gap-2 px-3 py-2 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-xs">
            <AlertTriangle size={14} />
            {nbIgnored} ligne{nbIgnored > 1 ? 's' : ''} ignorée{nbIgnored > 1 ? 's' : ''} — référence vide ou prix absent
          </div>
        {/if}

        <!-- Gestion des doublons -->
        {#if dupRefs.size > 0}
          <div class="flex flex-col gap-2 px-3 py-2.5 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs">
            <div class="flex items-center gap-2 text-amber-400">
              <AlertTriangle size={14} />
              {dupRefs.size} référence{dupRefs.size > 1 ? 's' : ''} déjà présente{dupRefs.size > 1 ? 's' : ''} dans la liste
            </div>
            <div class="flex items-center gap-4 pl-5 text-[var(--color-text)]">
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" bind:group={dupStrategy} value="skip" class="accent-[var(--color-primary)]" />
                Ignorer les doublons
              </label>
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" bind:group={dupStrategy} value="overwrite" class="accent-[var(--color-primary)]" />
                Écraser les doublons
              </label>
            </div>
          </div>
        {/if}

        <!-- Table preview -->
        {#if previewRows.length > 0}
          <div>
            <div class="flex items-center gap-2 mb-1.5">
              <span class="text-xs font-medium text-[var(--color-muted)]">Aperçu</span>
              {#if nbAvecAvertissements > 0}
                <span class="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-400">
                  <AlertTriangle size={10} />
                  {nbAvecAvertissements} avertissement{nbAvecAvertissements > 1 ? "s" : ""}
                </span>
              {/if}
            </div>
            <div class="overflow-x-auto rounded-lg border border-[var(--color-border)]">
              <table class="w-full text-[11px] border-collapse">
                <thead>
                  <tr class="bg-[var(--color-card)] border-b border-[var(--color-border)]">
                    <th class="text-left px-2 py-1.5 font-medium text-[var(--color-muted)]">Description</th>
                    <th class="text-right px-2 py-1.5 font-medium text-[var(--color-muted)]">PA</th>
                    <th class="text-center px-2 py-1.5 font-medium text-[var(--color-muted)]">Devise</th>
                    <th class="text-right px-2 py-1.5 font-medium text-[var(--color-muted)]">Qté/ctn</th>
                    <th class="text-right px-2 py-1.5 font-medium text-[var(--color-muted)]">CBM</th>
                    <th class="text-right px-2 py-1.5 font-medium text-[var(--color-muted)]">Poids</th>
                    <th class="w-6"></th>
                  </tr>
                </thead>
                <tbody>
                  {#each previewRows as row}
                    {@const paErr = row.errs.find(e => e.champ === "pa_devise")}
                    {@const cbmErr = row.errs.find(e => e.champ === "cbm_carton")}
                    <tr class="border-b border-[var(--color-border)]/50 last:border-0">
                      <td class="px-2 py-1.5 text-[var(--color-text)] truncate max-w-[140px]"
                          title={row.item.description}>{row.item.description || "—"}</td>
                      <td class="px-2 py-1.5 text-right font-mono
                          {paErr?.niveau === 'erreur' ? 'text-[var(--color-danger)]'
                           : paErr?.niveau === 'avertissement' ? 'text-amber-400'
                           : 'text-[var(--color-text)]'}"
                          title={paErr?.message}>
                        {row.item.pa_devise ?? "—"}
                      </td>
                      <td class="px-2 py-1.5 text-center text-[var(--color-muted)]">{row.item.devise}</td>
                      <td class="px-2 py-1.5 text-right text-[var(--color-text)]">{row.item.qte_carton ?? "—"}</td>
                      <td class="px-2 py-1.5 text-right font-mono
                          {cbmErr?.niveau === 'erreur' ? 'text-[var(--color-danger)]'
                           : cbmErr?.niveau === 'avertissement' ? 'text-amber-400'
                           : 'text-[var(--color-text)]'}"
                          title={cbmErr?.message}>
                        {row.item.cbm_carton ?? "—"}
                      </td>
                      <td class="px-2 py-1.5 text-right text-[var(--color-text)]">{row.item.poids_brut_kg ?? "—"}</td>
                      <td class="px-2 py-1.5 text-center">
                        {#if row.errs.length > 0}
                          <AlertTriangle size={11} class="text-amber-400 inline" />
                        {/if}
                      </td>
                    </tr>
                  {/each}
                  {#if (rapport?.nb_lignes_importees ?? 0) > 5}
                    <tr>
                      <td colspan="7" class="px-2 py-1.5 text-center text-[var(--color-muted)] text-[10px]">
                        … et {(rapport?.nb_lignes_importees ?? 0) - 5} ligne{(rapport?.nb_lignes_importees ?? 0) - 5 > 1 ? "s" : ""} de plus
                      </td>
                    </tr>
                  {/if}
                </tbody>
              </table>
            </div>
          </div>
        {/if}

        {#if rapport.nb_lignes_ignorees > 0}
          <details class="text-xs">
            <summary class="cursor-pointer text-[var(--color-muted)] hover:text-[var(--color-text)]">
              Voir les {rapport.nb_lignes_ignorees} lignes ignorées
            </summary>
            <ul class="mt-2 space-y-1 max-h-32 overflow-y-auto pl-2">
              {#each rapport.lignes_ignorees as li}
                <li class="text-[var(--color-muted)]">
                  L.{li.index} — {li.raison}
                  {#if li.contenu}
                    <span class="opacity-60">({li.contenu.slice(0, 50)})</span>
                  {/if}
                </li>
              {/each}
            </ul>
          </details>
        {/if}

        <button
          onclick={() => (step = "mapping")}
          class="text-xs text-[var(--color-muted)] hover:text-[var(--color-text)] self-start"
        >
          ← Modifier le mapping
        </button>
      {/if}

    </div>
  {/snippet}
</Modal>
