<script lang="ts">
  import { fly } from 'svelte/transition';
  import { Calculator, X, RefreshCw } from 'lucide-svelte';
  import { settingsStore } from '../stores/settings.store';

  interface Props {
    onShowToast: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void;
  }
  let { onShowToast }: Props = $props();

  let open       = $state(false);
  let refreshing = $state(false);
  let fromDevise = $state<'EUR' | 'CNY' | 'USD'>('EUR');

  // ── État calculatrice ──────────────────────────────────────────────────────
  let display     = $state('0');       // string interne (toujours un nombre valide)
  let prevValue   = $state<number | null>(null);
  let pendingOp   = $state<string | null>(null);
  let shouldReset = $state(false);     // prochain chiffre = nouveau nombre
  let expression  = $state('');        // ligne d'expression au-dessus

  // ── Réactivité store ───────────────────────────────────────────────────────
  const taux    = $derived($settingsStore.taux);
  const tauxAge = $derived(settingsStore.tauxAgeHeures());
  const stale   = $derived(tauxAge > 48);

  // ── Le résultat de la calculatrice est la source de la conversion ──────────
  const amount = $derived(parseFloat(display) || 0);

  const inEur = $derived.by(() => {
    if (fromDevise === 'EUR') return amount;
    const rate = taux[fromDevise];
    return rate > 0 ? amount / rate : 0;
  });

  const conversions = $derived.by(() => [
    { devise: 'EUR' as const, symbol: '€', value: inEur },
    { devise: 'CNY' as const, symbol: '¥', value: inEur * (taux.CNY ?? 7.24) },
    { devise: 'USD' as const, symbol: '$', value: inEur * (taux.USD ?? 1.08) },
  ]);

  // ── Formatters ─────────────────────────────────────────────────────────────
  function fmt(n: number): string {
    return n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  /** Formate le display interne (ex: "1250.5") → "1 250,5" pour l'affichage. */
  function fmtDisplay(s: string): string {
    if (s === 'Erreur') return s;
    const isNeg = s.startsWith('-');
    const abs   = isNeg ? s.slice(1) : s;
    const [intPart, decPart] = abs.split('.');
    const intFmt = (parseInt(intPart) || 0).toLocaleString('fr-FR');
    const base   = `${isNeg ? '−' : ''}${intFmt}`;
    return decPart !== undefined ? `${base},${decPart}` : base;
  }

  function tauxAgeLabel(): string {
    const h = Math.round(tauxAge);
    if (h < 1) return "à l'instant";
    if (h === 1) return 'il y a 1h';
    return `il y a ${h}h`;
  }

  // ── Logique calculatrice ───────────────────────────────────────────────────
  function applyOp(a: number, op: string, b: number): number {
    if (op === '+') return a + b;
    if (op === '−') return a - b;
    if (op === '×') return a * b;
    if (op === '÷') return b !== 0 ? a / b : NaN;
    return b;
  }

  function safeStr(n: number): string {
    return parseFloat(n.toFixed(10)).toString();
  }

  function digit(d: string) {
    if (shouldReset) {
      display = d === '.' ? '0.' : d;
      shouldReset = false;
    } else {
      if (d === '.' && display.includes('.')) return;
      if (display.replace(/^-/, '').length >= 13) return;
      display = display === '0' && d !== '.' ? d : display + d;
    }
  }

  function pressOp(op: string) {
    const cur = parseFloat(display);
    if (pendingOp !== null && !shouldReset) {
      const res = applyOp(prevValue!, pendingOp, cur);
      if (isNaN(res)) { clear(); display = 'Erreur'; return; }
      display   = safeStr(res);
      prevValue = res;
    } else {
      prevValue = cur;
    }
    expression  = `${fmtDisplay(display)} ${op}`;
    pendingOp   = op;
    shouldReset = true;
  }

  function equal() {
    if (pendingOp === null || prevValue === null) return;
    const cur = parseFloat(display);
    const res = applyOp(prevValue, pendingOp, cur);
    if (isNaN(res)) { clear(); display = 'Erreur'; return; }
    expression  = '';
    display     = safeStr(res);
    prevValue   = null;
    pendingOp   = null;
    shouldReset = true;
  }

  function percent() {
    const v = parseFloat(display);
    const newVal = pendingOp && prevValue !== null
      ? prevValue * v / 100
      : v / 100;
    display     = safeStr(newVal);
    shouldReset = true;
  }

  function sign() {
    if (display === '0' || display === 'Erreur') return;
    display = display.startsWith('-') ? display.slice(1) : '-' + display;
  }

  function clear() {
    display     = '0';
    prevValue   = null;
    pendingOp   = null;
    expression  = '';
    shouldReset = false;
  }

  function backspace() {
    if (shouldReset || display === 'Erreur') { display = '0'; shouldReset = false; return; }
    const next = display.slice(0, -1);
    display = next === '' || next === '-' ? '0' : next;
  }

  function pressButton(key: string) {
    if (key === 'C')  return clear();
    if (key === '⌫')  return backspace();
    if (key === '%')  return percent();
    if (key === '±')  return sign();
    if (key === '=')  return equal();
    if (['+', '−', '×', '÷'].includes(key)) return pressOp(key);
    digit(key);
  }

  // ── Clavier physique ───────────────────────────────────────────────────────
  function onKeydown(e: KeyboardEvent) {
    if (!open) return;
    if ((e.target as HTMLElement)?.tagName === 'SELECT') return;
    const map: Record<string, string> = {
      '0':'0','1':'1','2':'2','3':'3','4':'4',
      '5':'5','6':'6','7':'7','8':'8','9':'9',
      '.':'.', ',':'.',
      '+':'+', '-':'−', '*':'×', '/':'÷',
      'Enter':'=', '=':'=',
      'Backspace':'⌫', 'Delete':'C', 'Escape':'C',
      '%':'%',
    };
    const k = map[e.key];
    if (!k) return;
    e.preventDefault();
    pressButton(k);
  }

  // ── Couleur bouton ─────────────────────────────────────────────────────────
  function btnClass(key: string): string {
    const isOp = ['+', '−', '×', '÷'].includes(key);
    const active = pendingOp === key;
    if (key === '=')
      return 'bg-[var(--color-primary)] text-white hover:opacity-90';
    if (isOp)
      return active
        ? 'bg-[var(--color-primary)]/25 text-[var(--color-primary)] ring-1 ring-[var(--color-primary)]/50'
        : 'bg-[var(--color-primary)]/10 text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20';
    if (key === 'C')
      return 'bg-[var(--color-danger)]/10 text-[var(--color-danger)] hover:bg-[var(--color-danger)]/20';
    if (key === '⌫')
      return 'bg-[var(--color-warning)]/10 text-[var(--color-warning)] hover:bg-[var(--color-warning)]/20';
    return 'bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-border)]';
  }

  async function handleRefresh() {
    refreshing = true;
    const r = await settingsStore.fetchTaux();
    refreshing = false;
    onShowToast(r.message, r.ok ? 'success' : 'error');
  }

  // ── Layout boutons ─────────────────────────────────────────────────────────
  const btnRows = [
    ['C', '⌫', '%', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '−'],
    ['1', '2', '3', '+'],
    ['±', '0', '.', '='],
  ];
</script>

<svelte:window onkeydown={onKeydown} />

<!-- ── Widget flottant — fixed bottom-right ─────────────────────────────── -->
<div class="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-2 pointer-events-none">

  <!-- ── Panel ── -->
  {#if open}
    <div
      class="w-80 rounded-2xl shadow-2xl overflow-hidden pointer-events-auto
             border border-[var(--color-border)] bg-[var(--color-card)]"
      transition:fly={{ y: 12, duration: 180, opacity: 0 }}
    >

      <!-- En-tête -->
      <div class="flex items-center justify-between px-4 py-3
                  bg-[var(--color-surface)] border-b border-[var(--color-border)]">
        <div>
          <p class="text-sm font-semibold text-[var(--color-text)]">Calculatrice de devises</p>
          <p class="text-[10px] font-mono mt-0.5" style="color: var(--color-muted)">
            1 € = <strong style="color: var(--color-text)">{fmt(taux.CNY)} ¥</strong>
            &thinsp;·&thinsp;
            <strong style="color: var(--color-text)">{fmt(taux.USD)} $</strong>
          </p>
        </div>
        <button
          onclick={() => (open = false)}
          class="p-1.5 rounded-lg text-[var(--color-muted)]
                 hover:bg-[var(--color-border)] hover:text-[var(--color-text)] transition-colors"
          aria-label="Fermer"
        >
          <X size={14} />
        </button>
      </div>

      <!-- ── Écran calculatrice ── -->
      <div class="px-4 pt-3 pb-2 bg-[var(--color-bg)]/40 select-none">
        <!-- Ligne expression -->
        <p class="text-right font-mono text-xs h-5 truncate pr-0.5"
           style="color: var(--color-muted)">
          {expression}
        </p>
        <!-- Résultat principal — taille adaptative -->
        <p class="text-right font-mono font-bold leading-tight truncate"
           style="color: var(--color-text); font-size: {display.length > 10 ? '1.4rem' : '2rem'}">
          {fmtDisplay(display)}
        </p>
      </div>

      <!-- ── Grille de boutons ── -->
      <div class="px-3 pb-3 pt-1 grid grid-cols-4 gap-1.5">
        {#each btnRows as row}
          {#each row as key}
            <button
              onclick={() => pressButton(key)}
              class="h-11 rounded-xl text-sm font-semibold select-none
                     transition-all duration-75 active:scale-95
                     {btnClass(key)}"
            >
              {key}
            </button>
          {/each}
        {/each}
      </div>

      <!-- ── Sélecteur devise ── -->
      <div class="mx-3 mb-3 flex items-center gap-2 px-3 py-2
                  bg-[var(--color-surface)] rounded-xl border border-[var(--color-border)]">
        <span class="text-[11px] shrink-0" style="color: var(--color-muted)">Convertir depuis</span>
        <select
          bind:value={fromDevise}
          class="flex-1 bg-transparent text-xs font-bold focus:outline-none cursor-pointer"
          style="color: var(--color-text)"
        >
          <option value="EUR">€ EUR — Euro</option>
          <option value="CNY">¥ CNY — Yuan</option>
          <option value="USD">$ USD — Dollar</option>
        </select>
      </div>

      <!-- ── Résultats conversion ── -->
      <div class="px-3 pb-3 flex flex-col gap-1.5">
        {#each conversions as c (c.devise)}
          <div
            class="flex items-center justify-between px-3 py-2.5 rounded-xl transition-colors
                   {fromDevise === c.devise
                     ? 'border border-[var(--color-primary)]/30'
                     : 'bg-[var(--color-surface)] border border-transparent'}"
            style={fromDevise === c.devise ? 'background: color-mix(in srgb, var(--color-primary) 8%, transparent)' : ''}
          >
            <div class="flex items-center gap-2">
              <span class="text-xs font-bold w-8" style="color: var(--color-muted)">{c.devise}</span>
              {#if c.devise !== 'EUR'}
                <span class="text-[9px] font-mono opacity-60" style="color: var(--color-muted)">
                  1€={c.devise === 'CNY' ? fmt(taux.CNY) : fmt(taux.USD)}
                </span>
              {:else}
                <span class="text-[9px] opacity-60" style="color: var(--color-muted)">référence</span>
              {/if}
            </div>
            <span
              class="font-mono font-bold text-sm"
              style="color: {fromDevise === c.devise ? 'var(--color-primary)' : 'var(--color-text)'}"
            >
              {c.symbol}&thinsp;{fmt(c.value)}
            </span>
          </div>
        {/each}
      </div>

      <!-- ── Pied : âge taux + refresh ── -->
      <div class="flex items-center justify-between px-4 py-2.5
                  border-t border-[var(--color-border)] bg-[var(--color-surface)]/60">
        <span
          class="text-[10px]"
          style="color: {stale ? 'var(--color-warning)' : 'var(--color-muted)'}"
        >
          {stale ? '⚠ ' : ''}Taux {tauxAgeLabel()}
        </span>
        <button
          onclick={handleRefresh}
          disabled={refreshing}
          class="flex items-center gap-1 text-[10px] hover:underline disabled:opacity-50 transition-opacity"
          style="color: var(--color-primary)"
        >
          <RefreshCw size={10} class={refreshing ? 'animate-spin' : ''} />
          Rafraîchir
        </button>
      </div>

    </div>
  {/if}

  <!-- ── FAB ── -->
  <button
    onclick={() => (open = !open)}
    class="w-12 h-12 rounded-full shadow-lg pointer-events-auto
           flex items-center justify-center transition-all duration-200"
    style="{open
      ? 'background:var(--color-surface);border:1px solid var(--color-border);color:var(--color-muted)'
      : 'background:var(--color-primary);color:white'}"
    title="Calculatrice de devises (EUR / CNY / USD) — clavier supporté"
    aria-label="Calculatrice devise"
  >
    {#if open}
      <X size={18} />
    {:else}
      <Calculator size={18} />
    {/if}
  </button>

</div>
