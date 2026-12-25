import * as XLSX from 'xlsx';  
  
export interface ExcelData { headers: string[]; rows: (string | number | null)[][]; }  
export function readExcelRaw(buffer: ArrayBuffer): (string | number | null)[][] { const wb = XLSX.read(buffer, { type: 'array' }); const sheet = wb.Sheets[wb.SheetNames[0]]; return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: false }); }  
export function readExcel(buffer: ArrayBuffer): ExcelData { const aoa = readExcelRaw(buffer); if (aoa.length === 0) return { headers: [], rows: [] }; const headers = (aoa[0] ?? []).map((h) => String(h ?? '')); return { headers, rows: aoa.slice(1) }; }  
export function findHeaderRow(aoa: (string | number | null)[][], detectFn: (headers: string[]) => { confiance_pct: number }, maxRows = 15): number { let bestRow = 0; let bestScore = -1; for (let i = 0; i < Math.min(maxRows, aoa.length); i++) { const headers = aoa[i].map((h) => String(h ?? '')); const { confiance_pct } = detectFn(headers); if (confiance_pct > bestScore) { bestScore = confiance_pct; bestRow = i; } } return bestRow; }  
export interface ExcelMeta { taux?: string; date?: string; regle_arrondi?: string; }  
export function writeExcel(headers: string[], rows: (string | number | null)[][], meta?: ExcelMeta): Uint8Array { const metaRows: (string | null)[][] = []; if (meta) { if (meta.date) metaRows.push(['Date export:', meta.date]); if (meta.taux) metaRows.push(['Taux utilis�s:', meta.taux]); if (meta.regle_arrondi) metaRows.push(['Arrondi:', meta.regle_arrondi]); if (metaRows.length > 0) metaRows.push([null]); } const aoa: (string | number | null)[][] = [...metaRows, headers, ...rows]; const ws = XLSX.utils.aoa_to_sheet(aoa); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Liste de prix'); return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as Uint8Array; }  
 
export interface ListeExcelRow {
  ref:        string;
  description: string;
  qteCtn:     number | null;  // nb cartons
  uniteCtn:   number | null;  // unités/carton
  cbm:        number | null;  // CBM/carton
  poids:      number | null;  // poids brut/carton kg
  paEur:      number | null;  // PA/pcs EUR
  prixCible:  number | null;  // PV/pcs EUR
  marge:      number;
}

export function writeListeExcel(
  titre: string,
  rows: ListeExcelRow[],
): Uint8Array {
  const HEADERS = [
    'Réf', 'Description',
    'Nb ctn', 'Unités/ctn', 'Total unités',
    'CBM/ctn (m³)', 'CBM total (m³)',
    'Poids/ctn (kg)', 'Poids total (kg)',
    'PA/pcs EUR', 'PV/pcs EUR',
    'Total achat EUR', 'Total vente EUR', 'Marge %',
  ];

  let totalCbm = 0, totalPoids = 0, totalAchat = 0, totalVente = 0, sumMarge = 0;

  const dataRows = rows.map((p) => {
    const qte         = p.qteCtn   ?? 1;
    const unite       = p.uniteCtn ?? 1;
    const totalUnites = qte * unite;
    const cbmTot      = (p.cbm   ?? 0) * qte;
    const poidsTot    = (p.poids ?? 0) * qte;
    const achat       = p.paEur    != null ? parseFloat((p.paEur    * totalUnites).toFixed(2)) : null;
    const vente       = p.prixCible != null ? parseFloat((p.prixCible * totalUnites).toFixed(2)) : null;
    totalCbm   += cbmTot;
    totalPoids += poidsTot;
    if (achat != null) totalAchat += achat;
    if (vente != null) totalVente += vente;
    sumMarge   += p.marge;
    return [
      p.ref, p.description,
      p.qteCtn, p.uniteCtn ?? null, totalUnites,
      p.cbm, cbmTot > 0 ? parseFloat(cbmTot.toFixed(4)) : null,
      p.poids, poidsTot > 0 ? parseFloat(poidsTot.toFixed(2)) : null,
      p.paEur, p.prixCible,
      achat, vente, p.marge,
    ];
  });

  const avgMarge = rows.length ? parseFloat((sumMarge / rows.length).toFixed(2)) : 0;
  const summaryRow = [
    'TOTAL / MOYENNE', '',
    '', '', '',
    '', parseFloat(totalCbm.toFixed(4)),
    '', parseFloat(totalPoids.toFixed(2)),
    '', '',
    parseFloat(totalAchat.toFixed(2)), parseFloat(totalVente.toFixed(2)), avgMarge,
  ];

  const sheetName = titre.slice(0, 31);

  const aoa: (string | number | null)[][] = [HEADERS, ...dataRows, summaryRow];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Freeze first row
  (ws as Record<string, unknown>)['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft', state: 'frozen' };

  ws['!cols'] = [
    { wch: 12 }, { wch: 36 },
    { wch: 8  }, { wch: 10 }, { wch: 11 },
    { wch: 12 }, { wch: 13 },
    { wch: 12 }, { wch: 13 },
    { wch: 12 }, { wch: 12 },
    { wch: 14 }, { wch: 14 }, { wch: 9  },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as Uint8Array;
}

import type { LandedCostResult } from './landed-cost';
import { IS_TAURI } from '$lib/utils/platform';

/**
 * Save an Excel file.
 * - In Tauri: writes to the app data directory via write_binary_file invoke.
 * - In browser/dev: falls back to blob download.
 * Returns the full path (Tauri) or filename (web).
 */
export async function saveExcelFile(bytes: Uint8Array, filename: string): Promise<string> {
  if (IS_TAURI) {
    const { invoke } = await import('@tauri-apps/api/core');
    const appDataDir: string = await invoke('get_app_data_dir');
    const sep = appDataDir.includes('\\') ? '\\' : '/';
    const fullPath = `${appDataDir}${sep}${filename}`;
    await invoke('write_binary_file', { path: fullPath, bytes: Array.from(bytes) });
    return fullPath;
  } else {
    downloadExcel(bytes, filename);
    return filename;
  }
}

/**
 * Génère un fichier Excel du tableau Landed Cost.
 * Colonnes : Réf, Description, PA×Qté (€), CBM (m³), Fret alloué (€),
 *            Code HS, Taux douane %, Droits douane (€), Coût total (€), /CTN (€), % Fret
 */
export function writeLandedCostExcel(
  titreListe: string,
  result: LandedCostResult,
  meta: { pol: string; pod: string; container: string },
): Uint8Array {
  const HEADERS = [
    'Réf', 'Description',
    'PA×Qté (€)', 'CBM (m³)', 'Fret alloué (€)',
    'Code HS', 'Taux douane (%)', 'Droits douane (€)', 'Antidumping (%)', 'Antidumping (€)',
    'Coût total (€)', '/CTN (€)', '% Fret',
  ];

  const dataRows = result.lines.map(l => [
    l.produit.ref ?? '',
    l.produit.description ?? '',
    l.pa_eur_total,
    l.cbm_produit,
    l.fret_alloue_eur,
    l.produit.hs_code ?? '',
    l.droits_taux,
    l.droits_eur,
    l.antidumping_taux,
    l.antidumping_eur,
    l.cout_total_eur,
    l.cout_total_par_carton,
    l.pct_fret,
  ]);

  const totalRow = [
    'TOTAL', '',
    result.pa_total_eur,
    result.cbm_total,
    result.freight_eur,
    '', '',
    result.droits_total_eur,
    '', result.antidumping_total_eur,
    result.total_final_eur,
    '', result.pct_fret_global,
  ];

  const metaRows: (string | number | null)[][] = [
    [`Landed Cost — ${titreListe}`, null, null, null, null, null, null, null, null, null, null],
    [`Route : ${meta.pol} → ${meta.pod}  |  Conteneur : ${meta.container}  |  Fret : $${result.freight_usd.toLocaleString('fr-FR')} = €${result.freight_eur.toFixed(2)}`, null, null, null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null, null, null, null],
  ];

  const aoa: (string | number | null)[][] = [
    ...metaRows,
    HEADERS,
    ...dataRows,
    totalRow,
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  ws['!cols'] = [
    { wch: 12 }, { wch: 36 }, { wch: 13 }, { wch: 10 }, { wch: 14 },
    { wch: 10 }, { wch: 15 }, { wch: 15 }, { wch: 16 }, { wch: 16 }, { wch: 13 }, { wch: 10 }, { wch: 8 },
  ];

  const sheetName = titreListe.slice(0, 28) + ' LC';

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as Uint8Array;
}

// ─────────────────────────────────────────────────────────────────────────────
// Export Fournisseurs
// ─────────────────────────────────────────────────────────────────────────────

export interface FournisseurExcelRow {
  ref: string;
  nom: string;
  pays: string;
  ville: string;
  province: string;
  categorie: string;
  specialite: string;
  incoterms: string;
  conditions_paiement: string;
  delai_production_jours: number | null;
  note: number | null;
  notes: string;
  contacts: Array<{ nom: string; role: string; email: string; wechat: string; tel: string }>;
}

/**
 * Génère un fichier Excel du catalogue fournisseurs.
 * Une ligne par fournisseur (contact principal en colonnes dédiées).
 */
export function writeFournisseursExcel(fournisseurs: FournisseurExcelRow[]): Uint8Array {
  const HEADERS = [
    'Réf', 'Nom', 'Pays', 'Ville', 'Province',
    'Catégorie', 'Spécialité', 'Incoterms', 'Conditions paiement',
    'Délai prod. (j)', 'Note /5',
    'Contact', 'Rôle', 'Email', 'WeChat', 'Tél',
    'Notes',
  ];

  const rows: (string | number | null)[][] = fournisseurs.map((f) => {
    const c = f.contacts[0] ?? null;
    return [
      f.ref, f.nom, f.pays, f.ville, f.province,
      f.categorie, f.specialite, f.incoterms, f.conditions_paiement,
      f.delai_production_jours, f.note ?? null,
      c?.nom ?? '', c?.role ?? '', c?.email ?? '', c?.wechat ?? '', c?.tel ?? '',
      f.notes,
    ];
  });

  const aoa: (string | number | null)[][] = [HEADERS, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  ws['!cols'] = [
    { wch: 10 }, { wch: 30 }, { wch: 6  }, { wch: 14 }, { wch: 14 },
    { wch: 18 }, { wch: 28 }, { wch: 7  }, { wch: 18 },
    { wch: 12 }, { wch: 8  },
    { wch: 20 }, { wch: 18 }, { wch: 26 }, { wch: 14 }, { wch: 14 },
    { wch: 30 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Fournisseurs');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as Uint8Array;
}

export function downloadExcel(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
