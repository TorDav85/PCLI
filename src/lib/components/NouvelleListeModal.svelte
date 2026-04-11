<script lang="ts">
  import Modal from "./Modal.svelte";
  import { settingsStore } from "../stores/settings.store";
  import type { ListeTemplate } from "../stores/produits.store";

  interface Props {
    open: boolean;
    onClose: () => void;
    onConfirm: (data: { titre: string; devise: string; marge_globale: number; template: ListeTemplate }) => void;
  }

  let { open, onClose, onConfirm }: Props = $props();

  let titre         = $state("");
  let devise        = $state("CNY");
  let marge_globale = $state($settingsStore.marge_defaut);
  let template      = $state<ListeTemplate>("standard");
  let errors        = $state<Record<string, string>>({});

  interface TemplateDef { value: ListeTemplate; icon: string; label: string; desc: string }
  interface TemplateGroup { label: string; templates: TemplateDef[] }

  const TEMPLATE_GROUPS: TemplateGroup[] = [
    {
      label: "Général",
      templates: [
        { value: "standard",  icon: "📦", label: "Standard",  desc: "Produits génériques" },
      ],
    },
    {
      label: "Boissons & Alimentation",
      templates: [
        { value: "boissons",  icon: "🥤", label: "Boissons",  desc: "Goût, format, unités/ctn" },
      ],
    },
    {
      label: "Mode & Textile",
      templates: [
        { value: "vetements",     icon: "👕", label: "Vêtements",       desc: "Tailles XS → XXXL" },
        { value: "chaussures",    icon: "👟", label: "Chaussures",      desc: "Pointures 35 → 47" },
        { value: "bijoux_montres",icon: "⌚", label: "Bijoux & Montres", desc: "Matière, finition, taille" },
        { value: "sacs_bagagerie",icon: "👜", label: "Sacs & Bagagerie", desc: "Volume, matériau, usage" },
      ],
    },
    {
      label: "High-Tech",
      templates: [
        { value: "electronique", icon: "📱", label: "Électronique",  desc: "Modèle, capacité, prise" },
        { value: "informatique", icon: "💻", label: "Informatique",  desc: "CPU / RAM / Stockage" },
        { value: "audio",        icon: "🎧", label: "Audio",         desc: "Type, connexion, autonomie" },
        { value: "photo_video",  icon: "📷", label: "Photo & Vidéo", desc: "Capteur, objectif, résolution" },
        { value: "gaming",       icon: "🎮", label: "Gaming",        desc: "Plateforme, édition, région" },
      ],
    },
    {
      label: "Maison",
      templates: [
        { value: "maison_deco", icon: "🏠", label: "Maison & Déco", desc: "Dimensions, matière, poids" },
        { value: "ameublement", icon: "🛋️", label: "Ameublement",   desc: "Colisage, montage, gabarit" },
        { value: "eclairage",   icon: "💡", label: "Éclairage",     desc: "Culot, lumens, K" },
        { value: "cuisine",     icon: "🍳", label: "Cuisine",       desc: "Capacité, matériau, compatibilité" },
        { value: "literie",     icon: "🛏️", label: "Literie",       desc: "Taille, densité, compressé" },
      ],
    },
    {
      label: "Beauté & Santé",
      templates: [
        { value: "beaute_cosmetiques",   icon: "💄", label: "Cosmétiques", desc: "Contenance, teinte, type peau" },
        { value: "sante_parapharmacie",  icon: "💊", label: "Santé",       desc: "Dosage, conformité, DLC" },
      ],
    },
    {
      label: "Sport & Loisirs",
      templates: [
        { value: "sport_fitness",   icon: "🏋️", label: "Sport & Fitness",   desc: "Taille, poids, niveau" },
        { value: "camping_outdoor", icon: "⛺", label: "Camping & Outdoor", desc: "Saison, imperméabilité" },
      ],
    },
    {
      label: "Enfants & Animaux",
      templates: [
        { value: "jouets",  icon: "🧸", label: "Jouets",   desc: "Âge, matière, sécurité" },
        { value: "bebe",    icon: "👶", label: "Bébé",     desc: "Âge, lavage, conformité" },
        { value: "animaux", icon: "🐾", label: "Animaux",  desc: "Espèce, taille, usage" },
      ],
    },
    {
      label: "Divers",
      templates: [
        { value: "auto_moto",        icon: "🚗", label: "Auto & Moto",        desc: "Compatibilité véhicule" },
        { value: "jardinage",        icon: "🌿", label: "Jardinage",          desc: "Usage, dimensions, saison" },
        { value: "bricolage_outils", icon: "🔧", label: "Bricolage & Outils", desc: "Puissance, compatibilité" },
        { value: "papeterie_bureau", icon: "✏️", label: "Papeterie & Bureau", desc: "Format, lot, couleur" },
        { value: "livres",           icon: "📚", label: "Livres",             desc: "ISBN, format, langue" },
      ],
    },
  ];

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!titre.trim()) e.titre = "Le titre est requis";
    if (marge_globale < 0 || marge_globale >= 100) e.marge = "La marge doit être entre 0 et 99%";
    errors = e;
    return Object.keys(e).length === 0;
  }

  function handleConfirm() {
    if (!validate()) return;
    onConfirm({ titre: titre.trim(), devise, marge_globale, template });
    reset();
  }

  function handleClose() { reset(); onClose(); }

  function reset() {
    titre         = "";
    devise        = "CNY";
    marge_globale = $settingsStore.marge_defaut;
    template      = "standard";
    errors        = {};
  }
</script>

<Modal {open} title="Nouvelle liste de prix" onClose={handleClose} onConfirm={handleConfirm} confirmLabel="Créer" wide>
  {#snippet children()}
    <div class="flex flex-col gap-4 text-sm w-full min-w-0">

      <!-- Template selector -->
      <div class="flex flex-col gap-1.5">
        <p class="text-xs font-medium text-[var(--color-muted)]">Type de liste</p>
        <div class="template-scroll overflow-y-auto overflow-x-hidden flex flex-col gap-3 pr-4 w-full min-w-0" style="max-height: 260px;">
          {#each TEMPLATE_GROUPS as group (group.label)}
            <div>
              <p class="text-[10px] uppercase tracking-widest font-semibold text-[var(--color-muted)] mb-1.5 px-0.5">
                {group.label}
              </p>
              <div class="grid gap-1.5 {group.templates.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}">
                {#each group.templates as t (t.value)}
                  <button
                    onclick={() => (template = t.value)}
                    class="flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors
                           {template === t.value
                             ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                             : 'border-[var(--color-border)] hover:border-[var(--color-primary)]/40 hover:bg-[var(--color-card)]'}"
                  >
                    <span class="text-lg leading-none shrink-0">{t.icon}</span>
                    <span class="flex flex-col min-w-0">
                      <span class="text-xs font-semibold text-[var(--color-text)] truncate">{t.label}</span>
                      <span class="text-[10px] text-[var(--color-muted)] truncate">{t.desc}</span>
                    </span>
                  </button>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      </div>

      <!-- Titre -->
      <div class="flex flex-col gap-1.5">
        <label for="nl-titre" class="text-xs font-medium text-[var(--color-muted)]">Titre *</label>
        <input
          id="nl-titre"
          type="text"
          placeholder="Ex: Canton Printemps 2026"
          bind:value={titre}
          class="w-full px-3 py-2 bg-[var(--color-card)] border rounded-lg text-[var(--color-text)]
                 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]
                 {errors.titre ? 'border-[var(--color-danger)]' : 'border-[var(--color-border)]'}"
        />
        {#if errors.titre}
          <p class="text-xs text-[var(--color-danger)]">{errors.titre}</p>
        {/if}
      </div>

      <!-- Devise + Marge -->
      <div class="flex gap-3">
        <div class="flex flex-col gap-1.5 flex-1">
          <label for="nl-devise" class="text-xs font-medium text-[var(--color-muted)]">Devise fournisseur</label>
          <select
            id="nl-devise"
            bind:value={devise}
            class="px-3 py-2 bg-[var(--color-card)] border border-[var(--color-border)] rounded-lg
                   text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
          >
            <option value="CNY">CNY — Yuan</option>
            <option value="USD">USD — Dollar</option>
            <option value="EUR">EUR — Euro</option>
          </select>
        </div>

        <div class="flex flex-col gap-1.5 w-32">
          <label for="nl-marge" class="text-xs font-medium text-[var(--color-muted)]">Marge globale (%)</label>
          <input
            id="nl-marge"
            type="number"
            step="0.5"
            min="0"
            max="99"
            bind:value={marge_globale}
            class="w-full px-3 py-2 bg-[var(--color-card)] border rounded-lg text-[var(--color-text)]
                   focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]
                   {errors.marge ? 'border-[var(--color-danger)]' : 'border-[var(--color-border)]'}"
          />
          {#if errors.marge}
            <p class="text-xs text-[var(--color-danger)]">{errors.marge}</p>
          {/if}
        </div>
      </div>

    </div>
  {/snippet}
</Modal>

<style>
  .template-scroll {
    scrollbar-width: thin;
    scrollbar-color: var(--color-border) transparent;
  }
  .template-scroll::-webkit-scrollbar {
    width: 5px;
  }
  .template-scroll::-webkit-scrollbar-track {
    background: transparent;
  }
  .template-scroll::-webkit-scrollbar-thumb {
    background: var(--color-border);
    border-radius: 99px;
  }
  .template-scroll::-webkit-scrollbar-thumb:hover {
    background: var(--color-muted);
  }
</style>
