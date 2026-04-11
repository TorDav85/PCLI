/**
 * db.api.ts — Ph11 : couche SQLite via tauri-plugin-sql
 *
 * Point d'entrée UNIQUE pour la persistance SQLite en mode Tauri.
 * Les stores importent uniquement ce fichier — jamais Database directement.
 *
 * Schéma : src-tauri/src/db/migrations/001_init.sql
 * Migration JSON → SQLite : one-shot au premier démarrage (app_meta)
 */
import Database from '@tauri-apps/plugin-sql';
import {
  getAppDataDir,
  readTextFile,
  writeTextFile,
  pathExists,
} from './fs.api';
import type { ListePrix, Produit } from '../stores/produits.store';
import type { Client, Projet } from '../stores/clients.store';
import type { Fournisseur, ContactFournisseur, ProduitFournisseur } from '../stores/fournisseurs.store';
import { logger } from '../utils/logger';

// ── Connexion ───────────────────────────────────────────────────────────────

let _db: Database | null = null;

async function getDb(): Promise<Database> {
  if (!_db) {
    _db = await Database.load('sqlite:anico.db');
  }
  return _db;
}

// ── Création des tables ─────────────────────────────────────────────────────

async function createTables(db: Database): Promise<void> {
  await db.execute('PRAGMA foreign_keys = ON', []);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS app_meta (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`, []);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS listes_prix (
      id             TEXT PRIMARY KEY,
      titre          TEXT NOT NULL DEFAULT '',
      template       TEXT NOT NULL DEFAULT 'standard',
      devise         TEXT NOT NULL DEFAULT 'CNY',
      marge_globale  REAL NOT NULL DEFAULT 0,
      fournisseur_id TEXT,
      created_at     TEXT NOT NULL,
      updated_at     TEXT NOT NULL
    )`, []);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS produits (
      id              TEXT PRIMARY KEY,
      liste_id        TEXT NOT NULL REFERENCES listes_prix(id) ON DELETE CASCADE,
      ordre           INTEGER NOT NULL DEFAULT 0,
      ref             TEXT NOT NULL DEFAULT '',
      description     TEXT NOT NULL DEFAULT '',
      devise          TEXT NOT NULL DEFAULT 'CNY',
      pa_devise       REAL NOT NULL DEFAULT 0,
      marge           REAL,
      qte_carton      REAL,
      qte_unite_ctn   REAL,
      cbm_carton      REAL,
      poids_brut_kg   REAL,
      dim_l_cm        REAL,
      dim_l2_cm       REAL,
      dim_h_cm        REAL,
      shape           TEXT,
      gout            TEXT,
      taille          TEXT,
      moq             REAL,
      notes           TEXT NOT NULL DEFAULT '',
      hs_code         TEXT,
      fragile         INTEGER NOT NULL DEFAULT 0
    )`, []);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS clients (
      id           TEXT PRIMARY KEY,
      ref          TEXT NOT NULL,
      nom          TEXT NOT NULL DEFAULT '',
      email        TEXT NOT NULL DEFAULT '',
      tel          TEXT NOT NULL DEFAULT '',
      pays         TEXT NOT NULL DEFAULT '',
      notes        TEXT NOT NULL DEFAULT '',
      dossier_path TEXT NOT NULL DEFAULT '',
      created_at   TEXT NOT NULL,
      updated_at   TEXT NOT NULL
    )`, []);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS projets (
      id        TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      date      TEXT NOT NULL,
      sujet     TEXT NOT NULL DEFAULT '',
      statut    TEXT NOT NULL DEFAULT 'en_cours',
      liste_id  TEXT
    )`, []);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS fournisseurs (
      id                     TEXT PRIMARY KEY,
      ref                    TEXT NOT NULL,
      nom                    TEXT NOT NULL DEFAULT '',
      pays                   TEXT NOT NULL DEFAULT 'CN',
      ville                  TEXT NOT NULL DEFAULT '',
      province               TEXT NOT NULL DEFAULT '',
      categorie              TEXT NOT NULL DEFAULT 'autre',
      specialite             TEXT NOT NULL DEFAULT '',
      incoterms              TEXT NOT NULL DEFAULT 'FOB',
      conditions_paiement    TEXT NOT NULL DEFAULT 'TT_30_70',
      delai_production_jours REAL,
      note                   REAL,
      notes                  TEXT NOT NULL DEFAULT '',
      created_at             TEXT NOT NULL,
      updated_at             TEXT NOT NULL
    )`, []);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS contacts_fournisseur (
      id             TEXT PRIMARY KEY,
      fournisseur_id TEXT NOT NULL REFERENCES fournisseurs(id) ON DELETE CASCADE,
      nom            TEXT NOT NULL DEFAULT '',
      role           TEXT NOT NULL DEFAULT '',
      email          TEXT NOT NULL DEFAULT '',
      tel            TEXT NOT NULL DEFAULT '',
      wechat         TEXT NOT NULL DEFAULT ''
    )`, []);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS fournisseur_produits (
      id             TEXT PRIMARY KEY,
      fournisseur_id TEXT NOT NULL REFERENCES fournisseurs(id) ON DELETE CASCADE,
      ref            TEXT NOT NULL DEFAULT '',
      nom            TEXT NOT NULL DEFAULT '',
      description    TEXT NOT NULL DEFAULT '',
      photo          TEXT,
      pa             REAL,
      devise         TEXT NOT NULL DEFAULT 'CNY',
      moq            REAL,
      dim_l_cm       REAL,
      dim_l2_cm      REAL,
      dim_h_cm       REAL,
      poids_brut_kg  REAL,
      cbm_carton     REAL,
      notes          TEXT NOT NULL DEFAULT '',
      created_at     TEXT NOT NULL,
      updated_at     TEXT NOT NULL
    )`, []);
}

// ── Migration JSON → SQLite (one-shot) ─────────────────────────────────────

async function migrateJsonIfNeeded(db: Database): Promise<void> {
  const dir = await getAppDataDir();

  // ── Listes ────────────────────────────────────────────────────────────────
  const listesRows = await db.select<{ value: string }[]>(
    "SELECT value FROM app_meta WHERE key = 'listes_migrated'", []
  );
  if (listesRows.length === 0) {
    const jsonPath = dir + '/listes.json';
    if (await pathExists(jsonPath)) {
      try {
        const content = await readTextFile(jsonPath);
        const parsed = JSON.parse(content) as ListePrix[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          await _saveAllListes(db, parsed);
          await writeTextFile(dir + '/listes.json.bak', content);
        }
      } catch (e) { logger.error('[db] Erreur migration listes.json:', e); }
    }
    await db.execute("INSERT OR IGNORE INTO app_meta VALUES ('listes_migrated', '1')", []);
  }

  // ── Clients ───────────────────────────────────────────────────────────────
  const clientsRows = await db.select<{ value: string }[]>(
    "SELECT value FROM app_meta WHERE key = 'clients_migrated'", []
  );
  if (clientsRows.length === 0) {
    const jsonPath = dir + '/clients.json';
    if (await pathExists(jsonPath)) {
      try {
        const content = await readTextFile(jsonPath);
        const parsed = JSON.parse(content) as Client[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          await _saveAllClients(db, parsed);
          await writeTextFile(dir + '/clients.json.bak', content);
        }
      } catch (e) { logger.error('[db] Erreur migration clients.json:', e); }
    }
    await db.execute("INSERT OR IGNORE INTO app_meta VALUES ('clients_migrated', '1')", []);
  }

  // ── Fournisseurs ──────────────────────────────────────────────────────────
  const fourRows = await db.select<{ value: string }[]>(
    "SELECT value FROM app_meta WHERE key = 'fournisseurs_migrated'", []
  );
  if (fourRows.length === 0) {
    const jsonPath = dir + '/fournisseurs.json';
    if (await pathExists(jsonPath)) {
      try {
        const content = await readTextFile(jsonPath);
        const parsed = JSON.parse(content) as Fournisseur[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          await _saveAllFournisseurs(db, parsed);
          await writeTextFile(dir + '/fournisseurs.json.bak', content);
        }
      } catch (e) { logger.error('[db] Erreur migration fournisseurs.json:', e); }
    }
    await db.execute("INSERT OR IGNORE INTO app_meta VALUES ('fournisseurs_migrated', '1')", []);
  }
}

// ── Helpers internes (snapshot replace) ─────────────────────────────────────

async function _saveAllListes(db: Database, listes: ListePrix[]): Promise<void> {
  // Snapshot replace : on vide et reconstruit (atomique par item)
  // Les ON DELETE CASCADE s'occupent des produits
  await db.execute('DELETE FROM listes_prix', []);
  for (const l of listes) {
    await db.execute(
      `INSERT INTO listes_prix
         (id, titre, template, devise, marge_globale, fournisseur_id, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?)`,
      [l.id, l.titre, l.template, l.devise, l.marge_globale,
       l.fournisseur_id ?? null, l.created_at, l.updated_at]
    );
    for (const p of l.produits) {
      await db.execute(
        `INSERT INTO produits
           (id, liste_id, ordre, ref, description, devise, pa_devise,
            marge, qte_carton, qte_unite_ctn, cbm_carton, poids_brut_kg,
            dim_l_cm, dim_l2_cm, dim_h_cm, shape, gout, taille, moq,
            notes, hs_code, fragile)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          p.id, l.id, p.ordre, p.ref ?? '', p.description, p.devise,
          p.pa_devise ?? 0, p.marge ?? null, p.qte_carton ?? null,
          p.qte_unite_ctn ?? null, p.cbm_carton ?? null, p.poids_brut_kg ?? null,
          p.dim_l_cm ?? null, p.dim_l2_cm ?? null, p.dim_h_cm ?? null,
          p.shape ?? null, p.gout ?? null, p.taille ?? null, p.moq ?? null,
          p.notes ?? '', p.hs_code ?? null, p.fragile ? 1 : 0,
        ]
      );
    }
  }
}

async function _saveAllClients(db: Database, clients: Client[]): Promise<void> {
  await db.execute('DELETE FROM clients', []);
  for (const c of clients) {
    await db.execute(
      `INSERT INTO clients
         (id, ref, nom, email, tel, pays, notes, dossier_path, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [c.id, c.ref, c.nom, c.email ?? '', c.tel ?? '', c.pays ?? '',
       c.notes ?? '', c.dossier_path ?? '', c.created_at, c.updated_at]
    );
    for (const p of (c.projets ?? [])) {
      await db.execute(
        `INSERT INTO projets (id, client_id, date, sujet, statut, liste_id)
         VALUES (?,?,?,?,?,?)`,
        [p.id, c.id, p.date, p.sujet ?? '', p.statut ?? 'en_cours', p.liste_id ?? null]
      );
    }
  }
}

async function _saveAllFournisseurs(db: Database, fournisseurs: Fournisseur[]): Promise<void> {
  await db.execute('DELETE FROM fournisseurs', []);
  for (const f of fournisseurs) {
    await db.execute(
      `INSERT INTO fournisseurs
         (id, ref, nom, pays, ville, province, categorie, specialite,
          incoterms, conditions_paiement, delai_production_jours, note,
          notes, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        f.id, f.ref, f.nom ?? '', f.pays ?? 'CN', f.ville ?? '',
        f.province ?? '', f.categorie ?? 'autre', f.specialite ?? '',
        f.incoterms ?? 'FOB', f.conditions_paiement ?? 'TT_30_70',
        f.delai_production_jours ?? null, f.note ?? null,
        f.notes ?? '', f.created_at, f.updated_at,
      ]
    );
    for (const ct of (f.contacts ?? [])) {
      await db.execute(
        `INSERT INTO contacts_fournisseur
           (id, fournisseur_id, nom, role, email, tel, wechat)
         VALUES (?,?,?,?,?,?,?)`,
        [ct.id, f.id, ct.nom ?? '', ct.role ?? '', ct.email ?? '',
         ct.tel ?? '', ct.wechat ?? '']
      );
    }
    for (const p of (f.produits ?? [])) {
      await db.execute(
        `INSERT INTO fournisseur_produits
           (id, fournisseur_id, ref, nom, description, photo,
            pa, devise, moq, dim_l_cm, dim_l2_cm, dim_h_cm,
            poids_brut_kg, cbm_carton, notes, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          p.id, f.id, p.ref ?? '', p.nom ?? '', p.description ?? '',
          p.photo ?? null, p.pa ?? null, p.devise ?? 'CNY', p.moq ?? null,
          p.dim_l_cm ?? null, p.dim_l2_cm ?? null, p.dim_h_cm ?? null,
          p.poids_brut_kg ?? null, p.cbm_carton ?? null,
          p.notes ?? '', p.created_at, p.updated_at,
        ]
      );
    }
  }
}

// ── Helpers de conversion lignes SQL → types TS ─────────────────────────────

type ProduitRow          = Record<string, unknown>;
type ProjetRow           = Record<string, unknown>;
type ContactRow          = Record<string, unknown>;
type ProduitFournRow     = Record<string, unknown>;

function rowToProduit(r: ProduitRow): Produit {
  return {
    id:             r.id as string,
    ordre:          (r.ordre as number) ?? 0,
    ref:            (r.ref as string) ?? '',
    description:    (r.description as string) ?? '',
    devise:         (r.devise as string) ?? 'CNY',
    pa_devise:      (r.pa_devise as number) ?? 0,
    marge:          r.marge != null ? (r.marge as number) : null,
    qte_carton:     r.qte_carton != null ? (r.qte_carton as number) : null,
    qte_unite_ctn:  r.qte_unite_ctn != null ? (r.qte_unite_ctn as number) : null,
    cbm_carton:     r.cbm_carton != null ? (r.cbm_carton as number) : null,
    poids_brut_kg:  r.poids_brut_kg != null ? (r.poids_brut_kg as number) : null,
    dim_l_cm:       r.dim_l_cm != null ? (r.dim_l_cm as number) : null,
    dim_l2_cm:      r.dim_l2_cm != null ? (r.dim_l2_cm as number) : null,
    dim_h_cm:       r.dim_h_cm != null ? (r.dim_h_cm as number) : null,
    shape:          (r.shape as Produit['shape']) ?? null,
    gout:           (r.gout as string | null) ?? null,
    taille:         (r.taille as string | null) ?? null,
    moq:            r.moq != null ? (r.moq as number) : null,
    notes:          (r.notes as string) ?? '',
    hs_code:        (r.hs_code as string | null) ?? null,
    fragile:        r.fragile === 1 || r.fragile === true,
  };
}

function rowToProjet(r: ProjetRow): Projet {
  return {
    id:       r.id as string,
    date:     r.date as string,
    sujet:    (r.sujet as string) ?? '',
    statut:   (r.statut as Projet['statut']) ?? 'en_cours',
    liste_id: (r.liste_id as string | null) ?? null,
  };
}

function rowToContact(r: ContactRow): ContactFournisseur {
  return {
    id:     r.id as string,
    nom:    (r.nom as string) ?? '',
    role:   (r.role as string) ?? '',
    email:  (r.email as string) ?? '',
    tel:    (r.tel as string) ?? '',
    wechat: (r.wechat as string) ?? '',
  };
}

function rowToProduitFourn(r: ProduitFournRow): ProduitFournisseur {
  return {
    id:             r.id as string,
    fournisseur_id: r.fournisseur_id as string,
    ref:            (r.ref as string) ?? '',
    nom:            (r.nom as string) ?? '',
    description:    (r.description as string) ?? '',
    photo:          (r.photo as string | null) ?? null,
    pa:             r.pa != null ? (r.pa as number) : null,
    devise:         ((r.devise as string) ?? 'CNY') as ProduitFournisseur['devise'],
    moq:            r.moq != null ? (r.moq as number) : null,
    dim_l_cm:       r.dim_l_cm != null ? (r.dim_l_cm as number) : null,
    dim_l2_cm:      r.dim_l2_cm != null ? (r.dim_l2_cm as number) : null,
    dim_h_cm:       r.dim_h_cm != null ? (r.dim_h_cm as number) : null,
    poids_brut_kg:  r.poids_brut_kg != null ? (r.poids_brut_kg as number) : null,
    cbm_carton:     r.cbm_carton != null ? (r.cbm_carton as number) : null,
    notes:          (r.notes as string) ?? '',
    created_at:     r.created_at as string,
    updated_at:     r.updated_at as string,
  };
}

// ── API publique ─────────────────────────────────────────────────────────────

let _initDone = false;

export const dbApi = {

  /** Initialise les tables SQLite + migration JSON si premier lancement. */
  async init(): Promise<void> {
    if (_initDone) return;
    const db = await getDb();
    await createTables(db);
    await migrateJsonIfNeeded(db);
    _initDone = true;
  },

  // ── Listes de prix ────────────────────────────────────────────────────────

  async loadAllListes(): Promise<ListePrix[]> {
    const db = await getDb();
    type ListeRow = {
      id: string; titre: string; template: string; devise: string;
      marge_globale: number; fournisseur_id: string | null;
      created_at: string; updated_at: string;
    };
    const listes = await db.select<ListeRow[]>(
      'SELECT * FROM listes_prix ORDER BY created_at', []
    );
    const result: ListePrix[] = [];
    for (const l of listes) {
      const produits = await db.select<ProduitRow[]>(
        'SELECT * FROM produits WHERE liste_id = ? ORDER BY ordre', [l.id]
      );
      result.push({
        id:             l.id,
        titre:          l.titre,
        template:       l.template as ListePrix['template'],
        devise:         l.devise,
        marge_globale:  l.marge_globale,
        fournisseur_id: l.fournisseur_id ?? null,
        created_at:     l.created_at,
        updated_at:     l.updated_at,
        produits:       produits.map(rowToProduit),
      });
    }
    return result;
  },

  async saveAllListes(listes: ListePrix[]): Promise<void> {
    const db = await getDb();
    await _saveAllListes(db, listes);
  },

  // ── Clients ───────────────────────────────────────────────────────────────

  async loadAllClients(): Promise<Client[]> {
    const db = await getDb();
    type ClientRow = {
      id: string; ref: string; nom: string; email: string; tel: string;
      pays: string; notes: string; dossier_path: string;
      created_at: string; updated_at: string;
    };
    const clients = await db.select<ClientRow[]>(
      'SELECT * FROM clients ORDER BY created_at', []
    );
    const result: Client[] = [];
    for (const c of clients) {
      const projets = await db.select<ProjetRow[]>(
        'SELECT * FROM projets WHERE client_id = ? ORDER BY date', [c.id]
      );
      result.push({
        id:           c.id,
        ref:          c.ref,
        nom:          c.nom,
        email:        c.email,
        tel:          c.tel,
        pays:         c.pays,
        notes:        c.notes,
        dossier_path: c.dossier_path,
        created_at:   c.created_at,
        updated_at:   c.updated_at,
        projets:      projets.map(rowToProjet),
      });
    }
    return result;
  },

  async saveAllClients(clients: Client[]): Promise<void> {
    const db = await getDb();
    await _saveAllClients(db, clients);
  },

  // ── Fournisseurs ──────────────────────────────────────────────────────────

  async loadAllFournisseurs(): Promise<Fournisseur[]> {
    const db = await getDb();
    type FournRow = {
      id: string; ref: string; nom: string; pays: string; ville: string;
      province: string; categorie: string; specialite: string;
      incoterms: string; conditions_paiement: string;
      delai_production_jours: number | null; note: number | null;
      notes: string; created_at: string; updated_at: string;
    };
    const fournisseurs = await db.select<FournRow[]>(
      'SELECT * FROM fournisseurs ORDER BY created_at', []
    );
    const result: Fournisseur[] = [];
    for (const f of fournisseurs) {
      const contacts = await db.select<ContactRow[]>(
        'SELECT * FROM contacts_fournisseur WHERE fournisseur_id = ?', [f.id]
      );
      const produits = await db.select<ProduitFournRow[]>(
        'SELECT * FROM fournisseur_produits WHERE fournisseur_id = ? ORDER BY created_at', [f.id]
      );
      result.push({
        id:                     f.id,
        ref:                    f.ref,
        nom:                    f.nom,
        pays:                   f.pays,
        ville:                  f.ville,
        province:               f.province,
        categorie:              f.categorie as Fournisseur['categorie'],
        specialite:             f.specialite,
        incoterms:              f.incoterms as Fournisseur['incoterms'],
        conditions_paiement:    f.conditions_paiement as Fournisseur['conditions_paiement'],
        delai_production_jours: f.delai_production_jours,
        note:                   f.note,
        notes:                  f.notes,
        created_at:             f.created_at,
        updated_at:             f.updated_at,
        contacts:               contacts.map(rowToContact),
        produits:               produits.map(rowToProduitFourn),
      });
    }
    return result;
  },

  async saveAllFournisseurs(fournisseurs: Fournisseur[]): Promise<void> {
    const db = await getDb();
    await _saveAllFournisseurs(db, fournisseurs);
  },
};
