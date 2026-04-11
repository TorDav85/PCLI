/**
 * Branded type — seule une chaîne produite par un builder de confiance
 * (buildListePrixHTML, buildBonCommandeHTML) ou par toSafeHtml() peut être
 * passée à printDocument(). Empêche l'injection accidentelle de HTML brut.
 */
export type SafeHtmlString = string & { readonly __brand: 'SafeHtml' };

/**
 * Échappe une chaîne brute et la marque comme SafeHtmlString.
 * À utiliser pour les cas exceptionnels où on doit construire du HTML inline.
 */
export function toSafeHtml(s: string): SafeHtmlString {
  return escapeHtml(s) as SafeHtmlString;
}

/**
 * Injects HTML into the DOM and triggers window.print().
 * Hides the entire app during printing, then cleans up automatically.
 * N'accepte que du HTML produit par les builders de confiance (SafeHtmlString).
 */
export function printDocument(htmlContent: SafeHtmlString): void {
  const CONTAINER_ID = '__anico_print__';
  const STYLE_ID     = '__anico_print_style__';

  // Remove any leftover from a previous call
  document.getElementById(CONTAINER_ID)?.remove();
  document.getElementById(STYLE_ID)?.remove();

  // Build container
  const container = document.createElement('div');
  container.id = CONTAINER_ID;
  container.innerHTML = htmlContent;
  document.body.appendChild(container);

  // Build print-only CSS: hide app, show our container
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    #${CONTAINER_ID} { display: none; }
    @media print {
      body > *:not(#${CONTAINER_ID}) { display: none !important; visibility: hidden !important; }
      #${CONTAINER_ID} { display: block !important; visibility: visible !important; position: static !important; }
    }
  `;
  document.head.appendChild(style);

  // Cleanup after print dialog closes (afterprint fires in WebView2/Tauri too)
  const cleanup = () => {
    container.remove();
    style.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);

  window.print();
}

// ─────────────────────────────────────────────────────────────────────────────
// HTML helpers
// ─────────────────────────────────────────────────────────────────────────────

export function escapeHtml(str: string | null | undefined): string {
  return (str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Shared CSS used by both print templates */
const BASE_PRINT_CSS = `
  @page { size: A4 landscape; margin: 12mm 12mm 16mm 12mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #111; background: #fff; }
  h1  { text-align: center; font-size: 14pt; font-weight: bold; margin-bottom: 3px; }
  .meta { text-align: center; font-size: 8.5pt; color: #555; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; page-break-inside: auto; }
  thead tr { display: table-header-group; }
  th { background: #e4e4e4; font-weight: bold; border: 1px solid #999;
       padding: 5px 7px; text-align: left; font-size: 9pt; }
  td { border: 1px solid #ccc; padding: 4px 7px; font-size: 9pt; vertical-align: top; }
  tr:nth-child(even) td { background: #f5f5f5; }
  .r  { text-align: right; font-variant-numeric: tabular-nums; }
  .summary td { background: #d8d8d8 !important; font-weight: bold; border-top: 2px solid #888; }
  .footer { text-align: center; font-size: 7.5pt; color: #666;
            position: fixed; bottom: 8mm; left: 0; right: 0;
            border-top: 1px solid #ddd; padding-top: 4px; }
  .info-block { border: 1px solid #ccc; border-radius: 4px; padding: 10px 14px;
                margin-bottom: 14px; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; }
  .info-block .row { display: contents; }
  .info-block .lbl { font-size: 8pt; color: #555; font-weight: 600; text-transform: uppercase;
                      letter-spacing: 0.04em; }
  .info-block .val { font-size: 9.5pt; color: #111; }
  .sig-block { margin-top: 24px; display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .sig-box { border: 1px solid #ccc; border-radius: 4px; padding: 12px 14px; min-height: 72px; }
  .sig-box .sig-label { font-size: 8pt; color: #555; font-weight: 600;
                         text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px; }
`;

function printPage(title: string, subtitle: string, bodyContent: string, footerText: string): SafeHtmlString {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(title)}</title>
  <style>${BASE_PRINT_CSS}</style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p class="meta">${subtitle}</p>
  ${bodyContent}
  <div class="footer">${footerText}</div>
</body>
</html>` as SafeHtmlString;
}

// ─────────────────────────────────────────────────────────────────────────────
// Liste de Prix HTML
// ─────────────────────────────────────────────────────────────────────────────

export interface PrintProduitRow {
  ref: string;
  description: string;
  qteCtn:   number | null;  // nb cartons
  uniteCtn: number | null;  // unités/carton
  cbm:      number | null;  // CBM/carton
  poids:    number | null;  // poids brut/carton kg
  paEur:    number | null;  // PA/pcs EUR
  prixCible: number | null; // PV/pcs EUR
  marge:    number;
}

export function buildListePrixHTML(
  titre: string,
  devise: string,
  margeGlobale: number,
  rows: PrintProduitRow[],
): SafeHtmlString {
  const date = new Date().toLocaleDateString('fr-FR');

  let totalCbm      = 0;
  let totalPoids    = 0;
  let totalAchat    = 0;
  let totalVente    = 0;
  let sumMarge      = 0;
  let hasAchat      = false;
  let hasVente      = false;

  const bodyRows = rows.map((p) => {
    const qte         = p.qteCtn   ?? 1;
    const unite       = p.uniteCtn ?? 1;
    const totalUnites = qte * unite;
    const cbm         = p.cbm   ?? 0;
    const poids       = p.poids ?? 0;
    totalCbm   += cbm   * qte;
    totalPoids += poids * qte;
    sumMarge   += p.marge;
    const achat = p.paEur    != null ? p.paEur    * totalUnites : null;
    const vente = p.prixCible != null ? p.prixCible * totalUnites : null;
    if (achat != null) { totalAchat += achat; hasAchat = true; }
    if (vente != null) { totalVente += vente; hasVente = true; }
    return `<tr>
      <td>${escapeHtml(p.ref)}</td>
      <td>${escapeHtml(p.description)}</td>
      <td class="r">${p.qteCtn ?? ''}</td>
      <td class="r">${p.uniteCtn ?? ''}</td>
      <td class="r">${totalCbm > 0 || cbm > 0 ? (cbm * qte).toFixed(3) : ''}</td>
      <td class="r">${poids > 0 ? (poids * qte).toFixed(2) : ''}</td>
      <td class="r">${p.paEur != null ? p.paEur.toFixed(2) : ''}</td>
      <td class="r">${p.prixCible != null ? p.prixCible.toFixed(2) : ''}</td>
      <td class="r">${achat != null ? achat.toFixed(2) : ''}</td>
      <td class="r">${vente != null ? vente.toFixed(2) : ''}</td>
      <td class="r">${p.marge.toFixed(1)} %</td>
    </tr>`;
  }).join('\n');

  const avgMarge = rows.length ? (sumMarge / rows.length).toFixed(1) : '—';
  const summaryRow = `<tr class="summary">
    <td colspan="2"><strong>TOTAL / MOYENNE</strong></td>
    <td></td><td></td>
    <td class="r">${totalCbm.toFixed(3)} m³</td>
    <td class="r">${totalPoids.toFixed(2)} kg</td>
    <td></td><td></td>
    <td class="r">${hasAchat ? totalAchat.toFixed(2) + ' €' : ''}</td>
    <td class="r">${hasVente ? totalVente.toFixed(2) + ' €' : ''}</td>
    <td class="r">${avgMarge} %</td>
  </tr>`;

  const tableHtml = `
  <table>
    <thead>
      <tr>
        <th style="width:7%">Réf</th>
        <th>Description</th>
        <th style="width:6%" class="r">Nb ctn</th>
        <th style="width:6%" class="r">Unités/ctn</th>
        <th style="width:7%" class="r">CBM tot.</th>
        <th style="width:7%" class="r">Poids tot.</th>
        <th style="width:8%" class="r">PA/pcs EUR</th>
        <th style="width:8%" class="r">PV/pcs EUR</th>
        <th style="width:9%" class="r">Total achat</th>
        <th style="width:9%" class="r">Total vente</th>
        <th style="width:6%" class="r">Marge %</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRows}
      ${summaryRow}
    </tbody>
  </table>`;

  const subtitle = `Exporté le ${date} &nbsp;·&nbsp; Devise : ${escapeHtml(devise)} &nbsp;·&nbsp; Marge globale : ${margeGlobale} %`;
  const footer   = `PCLI &nbsp;·&nbsp; Liste de Prix &nbsp;·&nbsp; ${date}`;

  return printPage(`Liste de Prix — ${titre}`, subtitle, tableHtml, footer);
}

// ─────────────────────────────────────────────────────────────────────────────
// Bon de Commande HTML
// ─────────────────────────────────────────────────────────────────────────────

export interface BonCommandeOptions {
  titre: string;
  devise: string;
  margeGlobale: number;
  rows: PrintProduitRow[];
  clientNom: string;
  clientEmail: string;
  clientTel: string;
  clientPays: string;
  bcNumero: string;
  bcDate: string;
  bcDateLivraison: string;
  bcConditions: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Fiche Fret HTML
// ─────────────────────────────────────────────────────────────────────────────

export interface FretPrintOptions {
  polCode:       string;
  polName:       string;
  podCode:       string;
  podName:       string;
  containerType: string;
  departureDate: string;
  cbm:           number | null;
  weightKg:      number | null;
  baseRate:      number;
  baf:           number;
  thc:           number;
  eca:           number;
  total:         number;
  minRate:       number;
  maxRate:       number;
  transitDays:   number;
  currency:      string;
}

export function buildFretHTML(opts: FretPrintOptions): SafeHtmlString {
  const date = new Date().toLocaleDateString('fr-FR');

  const fmt = (n: number) => n.toLocaleString('fr-FR');

  const surchargesHtml = [
    { label: 'Taux de base',          val: opts.baseRate },
    { label: 'BAF (carburant)',        val: opts.baf },
    { label: 'THC (manutention port)', val: opts.thc },
    { label: 'ECA (zone émissions)',   val: opts.eca },
  ].map(({ label, val }) => `<tr>
    <td>${escapeHtml(label)}</td>
    <td class="r">${fmt(val)} ${escapeHtml(opts.currency)}</td>
  </tr>`).join('\n');

  const cargoLine = (opts.cbm || opts.weightKg)
    ? `${opts.cbm ? `${opts.cbm.toFixed(2)} CBM` : ''}${opts.cbm && opts.weightKg ? ' · ' : ''}${opts.weightKg ? `${Math.round(opts.weightKg).toLocaleString('fr-FR')} kg` : ''}`
    : '—';

  const bodyHtml = `
  <div class="info-block">
    <span class="lbl">Route</span>
    <span class="val">${escapeHtml(opts.polCode)} ${escapeHtml(opts.polName) ? '(' + escapeHtml(opts.polName) + ')' : ''}
      → ${escapeHtml(opts.podCode)} ${escapeHtml(opts.podName) ? '(' + escapeHtml(opts.podName) + ')' : ''}</span>
    <span class="lbl">Conteneur</span>
    <span class="val">${escapeHtml(opts.containerType)}</span>
    <span class="lbl">Date de départ</span>
    <span class="val">${escapeHtml(opts.departureDate)}</span>
    <span class="lbl">Cargo</span>
    <span class="val">${cargoLine}</span>
    <span class="lbl">Transit estimé</span>
    <span class="val">${opts.transitDays} jours</span>
    <span class="lbl">Fourchette marché</span>
    <span class="val">${fmt(opts.minRate)} – ${fmt(opts.maxRate)} ${escapeHtml(opts.currency)}</span>
  </div>

  <table>
    <thead>
      <tr>
        <th>Composant</th>
        <th class="r" style="width:160px">Montant (${escapeHtml(opts.currency)})</th>
      </tr>
    </thead>
    <tbody>
      ${surchargesHtml}
      <tr class="summary">
        <td><strong>TOTAL</strong></td>
        <td class="r"><strong>${fmt(opts.total)} ${escapeHtml(opts.currency)}</strong></td>
      </tr>
    </tbody>
  </table>

  <p style="margin-top:14px; font-size:7.5pt; color:#888;">
    Estimation indicative basée sur les indices de marché. Consultez un freight forwarder pour un tarif ferme.
  </p>`;

  const subtitle = `${escapeHtml(opts.polCode)} → ${escapeHtml(opts.podCode)} &nbsp;·&nbsp; ${escapeHtml(opts.containerType)} &nbsp;·&nbsp; Départ : ${escapeHtml(opts.departureDate)}`;
  const footer   = `PCLI &nbsp;·&nbsp; Estimation fret &nbsp;·&nbsp; ${date}`;

  return printPage('Estimation Fret Maritime', subtitle, bodyHtml, footer);
}

export function buildBonCommandeHTML(opts: BonCommandeOptions): SafeHtmlString {
  const date = new Date().toLocaleDateString('fr-FR');

  let totalCbm   = 0;
  let totalPoids = 0;
  let totalAchat = 0;
  let sumMarge   = 0;
  let hasAchat   = false;

  const bodyRows = opts.rows.map((p) => {
    const qte         = p.qteCtn   ?? 1;
    const unite       = p.uniteCtn ?? 1;
    const totalUnites = qte * unite;
    const cbm         = p.cbm   ?? 0;
    const poids       = p.poids ?? 0;
    totalCbm   += cbm   * qte;
    totalPoids += poids * qte;
    sumMarge   += p.marge;
    const achat = p.paEur     != null ? p.paEur     * totalUnites : null;
    if (achat != null) { totalAchat += achat; hasAchat = true; }
    return `<tr>
      <td>${escapeHtml(p.ref)}</td>
      <td>${escapeHtml(p.description)}</td>
      <td class="r">${p.qteCtn ?? ''}</td>
      <td class="r">${p.uniteCtn ?? ''}</td>
      <td class="r">${cbm > 0 ? (cbm * qte).toFixed(3) : ''}</td>
      <td class="r">${poids > 0 ? (poids * qte).toFixed(2) : ''}</td>
      <td class="r">${p.paEur != null ? p.paEur.toFixed(2) : ''}</td>
      <td class="r">${p.prixCible != null ? p.prixCible.toFixed(2) : ''}</td>
      <td class="r">${achat != null ? achat.toFixed(2) : ''}</td>
      <td class="r">${p.marge.toFixed(1)} %</td>
    </tr>`;
  }).join('\n');

  const avgMarge = opts.rows.length ? (sumMarge / opts.rows.length).toFixed(1) : '—';
  const summaryRow = `<tr class="summary">
    <td colspan="2"><strong>TOTAL / MOYENNE</strong></td>
    <td></td><td></td>
    <td class="r">${totalCbm.toFixed(3)} m³</td>
    <td class="r">${totalPoids.toFixed(2)} kg</td>
    <td></td><td></td>
    <td class="r">${hasAchat ? totalAchat.toFixed(2) + ' €' : ''}</td>
    <td class="r">${avgMarge} %</td>
  </tr>`;

  const infoBlock = `
  <div class="info-block">
    <span class="lbl">Client</span>      <span class="val">${escapeHtml(opts.clientNom) || '—'}</span>
    <span class="lbl">Pays</span>        <span class="val">${escapeHtml(opts.clientPays) || '—'}</span>
    <span class="lbl">Email</span>       <span class="val">${escapeHtml(opts.clientEmail) || '—'}</span>
    <span class="lbl">Téléphone</span>   <span class="val">${escapeHtml(opts.clientTel) || '—'}</span>
    <span class="lbl">N° BC</span>       <span class="val"><strong>${escapeHtml(opts.bcNumero)}</strong></span>
    <span class="lbl">Date</span>        <span class="val">${escapeHtml(opts.bcDate)}</span>
    <span class="lbl">Livraison souhaitée</span> <span class="val">${escapeHtml(opts.bcDateLivraison) || '—'}</span>
    <span class="lbl">Conditions paiement</span> <span class="val">${escapeHtml(opts.bcConditions) || '—'}</span>
  </div>`;

  const tableHtml = `
  ${infoBlock}
  <table>
    <thead>
      <tr>
        <th style="width:7%">Réf</th>
        <th>Description</th>
        <th style="width:6%" class="r">Nb ctn</th>
        <th style="width:6%" class="r">Unités/ctn</th>
        <th style="width:7%" class="r">CBM tot.</th>
        <th style="width:7%" class="r">Poids tot.</th>
        <th style="width:8%" class="r">PA/pcs EUR</th>
        <th style="width:8%" class="r">PV/pcs EUR</th>
        <th style="width:10%" class="r">Total achat</th>
        <th style="width:6%" class="r">Marge %</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRows}
      ${summaryRow}
    </tbody>
  </table>
  <div class="sig-block">
    <div class="sig-box">
      <div class="sig-label">Signature client</div>
      <div style="margin-top: 8px; color: #aaa; font-size: 8pt;">Nom : _________________________</div>
      <div style="margin-top: 8px; color: #aaa; font-size: 8pt;">Date : _________________________</div>
    </div>
    <div class="sig-box">
      <div class="sig-label">Signature PCLI</div>
      <div style="margin-top: 8px; color: #aaa; font-size: 8pt;">Nom : _________________________</div>
      <div style="margin-top: 8px; color: #aaa; font-size: 8pt;">Date : _________________________</div>
    </div>
  </div>`;

  const subtitle = `N° ${escapeHtml(opts.bcNumero)} &nbsp;·&nbsp; ${escapeHtml(opts.bcDate)} &nbsp;·&nbsp; Devise : ${escapeHtml(opts.devise)}`;
  const footer   = `PCLI &nbsp;·&nbsp; Bon de Commande ${escapeHtml(opts.bcNumero)} &nbsp;·&nbsp; ${date}`;

  return printPage(`Bon de Commande — ${opts.titre}`, subtitle, tableHtml, footer);
}

// ─────────────────────────────────────────────────────────────────────────────
// buildPackingReportHTML — rapport de chargement conteneur
// ─────────────────────────────────────────────────────────────────────────────

export interface PackingReportPrintRow {
  label:       string;
  color:       string;
  qty:         number;
  placed:      number;
  cbm:         number;
  kg:          number;
  fragile:     boolean;
  stabilityScore?: number | null;
}

export interface PackingReportPrintOpts {
  listeTitre:      string;
  conteneurCode:   string;
  mode:            string;
  fillRateVolPct:  number;
  fillRateKgPct:   number;
  usedCbm:         number;
  totalCbm:        number;
  usedKg:          number;
  maxKg:           number;
  cogX:            number | null;
  cogY:            number | null;
  cogZ:            number | null;
  balanceScore:    number | null; // 0-100
  rows:            PackingReportPrintRow[];
  containers:      Array<{ cbm: number; kg: number; fillPct: number; kgPct: number }>;
}

export function buildPackingReportHTML(opts: PackingReportPrintOpts): SafeHtmlString {
  const date = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  const rowsHtml = opts.rows.map(r => {
    const placedPct = r.qty > 0 ? Math.round(r.placed / r.qty * 100) : 0;
    const fragileTag = r.fragile ? ' <span style="color:#f59e0b;font-size:8pt">⚠</span>' : '';
    const stability = r.stabilityScore != null ? `${r.stabilityScore}%` : '—';
    return `<tr>
      <td><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${escapeHtml(r.color)};margin-right:5px;vertical-align:middle"></span>${escapeHtml(r.label)}${fragileTag}</td>
      <td class="r">${r.qty}</td>
      <td class="r">${r.placed} <span style="color:#888;font-size:8pt">(${placedPct}%)</span></td>
      <td class="r">${r.cbm.toFixed(3)}</td>
      <td class="r">${r.kg.toFixed(1)}</td>
      <td class="r">${stability}</td>
    </tr>`;
  }).join('');

  const containersHtml = opts.containers.length > 1
    ? `<h2 style="font-size:11pt;margin:16px 0 6px">Répartition par conteneur (${opts.containers.length})</h2>
       <table>
         <thead><tr><th>Ctn</th><th class="r">CBM utilisé</th><th class="r">Total CBM</th><th class="r">Vol %</th><th class="r">Poids kg</th><th class="r">Max kg</th><th class="r">Kg %</th></tr></thead>
         <tbody>${opts.containers.map((c, i) =>
           `<tr><td>${i + 1}</td><td class="r">${c.cbm.toFixed(2)}</td><td class="r">${opts.totalCbm.toFixed(2)}</td>
            <td class="r" style="${c.fillPct >= 85 ? 'color:#b45309;font-weight:bold' : ''}">${c.fillPct.toFixed(0)}%</td>
            <td class="r">${c.kg.toFixed(0)}</td><td class="r">${opts.maxKg.toLocaleString()}</td>
            <td class="r" style="${c.kgPct >= 90 ? 'color:#b45309;font-weight:bold' : ''}">${c.kgPct.toFixed(0)}%</td></tr>`
         ).join('')}</tbody>
       </table>`
    : '';

  const cogHtml = opts.cogX != null
    ? `<div style="margin-top:8px;font-size:8.5pt;color:#444">
         CoG : X&nbsp;${opts.cogX.toFixed(2)} m &nbsp;·&nbsp; Y&nbsp;${opts.cogY?.toFixed(2) ?? '—'} m &nbsp;·&nbsp; Z&nbsp;${opts.cogZ?.toFixed(2) ?? '—'} m
         ${opts.balanceScore != null ? `&nbsp;·&nbsp; Balance SOLAS ${opts.balanceScore}%` : ''}
       </div>`
    : '';

  const body = `
    <div class="info-block">
      <div class="row"><span class="lbl">Liste</span><span class="val">${escapeHtml(opts.listeTitre)}</span></div>
      <div class="row"><span class="lbl">Conteneur</span><span class="val">${escapeHtml(opts.conteneurCode)}</span></div>
      <div class="row"><span class="lbl">Mode</span><span class="val">${escapeHtml(opts.mode)}</span></div>
      <div class="row"><span class="lbl">Date</span><span class="val">${date}</span></div>
      <div class="row"><span class="lbl">Volume utilisé</span>
        <span class="val">${opts.usedCbm.toFixed(2)} / ${opts.totalCbm.toFixed(2)} m³ &nbsp;—&nbsp;
          <strong style="${opts.fillRateVolPct >= 85 ? 'color:#b45309' : opts.fillRateVolPct >= 60 ? 'color:#166534' : ''}">${opts.fillRateVolPct.toFixed(1)}%</strong>
        </span>
      </div>
      <div class="row"><span class="lbl">Poids</span>
        <span class="val">${opts.usedKg.toFixed(0)} / ${opts.maxKg.toLocaleString()} kg &nbsp;—&nbsp;
          <strong style="${opts.fillRateKgPct >= 90 ? 'color:#b45309' : ''}">${opts.fillRateKgPct.toFixed(1)}%</strong>
        </span>
      </div>
    </div>
    ${cogHtml}
    <table style="margin-top:14px">
      <thead>
        <tr>
          <th style="width:30%">Produit</th>
          <th class="r" style="width:8%">Prévu</th>
          <th class="r" style="width:12%">Placé</th>
          <th class="r" style="width:10%">CBM tot.</th>
          <th class="r" style="width:10%">Poids kg</th>
          <th class="r" style="width:10%">Stabilité</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    ${containersHtml}`;

  const subtitle = `${escapeHtml(opts.conteneurCode)} &nbsp;·&nbsp; Mode : ${escapeHtml(opts.mode)} &nbsp;·&nbsp; ${opts.fillRateVolPct.toFixed(1)}% vol &nbsp;·&nbsp; ${opts.fillRateKgPct.toFixed(1)}% poids`;

  return printPage(`Rapport de chargement — ${opts.listeTitre}`, subtitle, body,
    `PCLI &nbsp;·&nbsp; Rapport packing &nbsp;·&nbsp; ${date}`);
}
