-- Migration 001 — Schéma complet PCLI (Ph11)
-- Mis à jour pour correspondre aux interfaces TS Ph1–Ph13
-- Version: 2 — 2026-03-18

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

-- ── Listes de prix ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS listes_prix (
    id             TEXT PRIMARY KEY,
    titre          TEXT NOT NULL DEFAULT '',
    template       TEXT NOT NULL DEFAULT 'standard',
    devise         TEXT NOT NULL DEFAULT 'CNY',
    marge_globale  REAL NOT NULL DEFAULT 0,
    fournisseur_id TEXT,
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL
);

-- ── Produits (incl. Ph13 : hs_code, fragile ; Ph10 : shape, qte_unite_ctn) ─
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
    shape           TEXT CHECK(shape IN ('box','cylinder','sphere')),
    gout            TEXT,
    taille          TEXT,
    moq             REAL,
    notes           TEXT NOT NULL DEFAULT '',
    hs_code         TEXT,
    fragile         INTEGER NOT NULL DEFAULT 0   -- boolean 0/1
);

-- ── Clients ─────────────────────────────────────────────────────────────────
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
);

-- ── Projets (liés à un client) ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS projets (
    id        TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    date      TEXT NOT NULL,
    sujet     TEXT NOT NULL DEFAULT '',
    statut    TEXT NOT NULL DEFAULT 'en_cours'
              CHECK(statut IN ('en_cours','envoye','accepte','annule')),
    liste_id  TEXT
);

-- ── Fournisseurs (Ph12) ──────────────────────────────────────────────────────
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
);

-- ── Contacts fournisseur ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS contacts_fournisseur (
    id             TEXT PRIMARY KEY,
    fournisseur_id TEXT NOT NULL REFERENCES fournisseurs(id) ON DELETE CASCADE,
    nom            TEXT NOT NULL DEFAULT '',
    role           TEXT NOT NULL DEFAULT '',
    email          TEXT NOT NULL DEFAULT '',
    tel            TEXT NOT NULL DEFAULT '',
    wechat         TEXT NOT NULL DEFAULT ''
);

-- ── Produits catalogue fournisseur ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fournisseur_produits (
    id             TEXT PRIMARY KEY,
    fournisseur_id TEXT NOT NULL REFERENCES fournisseurs(id) ON DELETE CASCADE,
    ref            TEXT NOT NULL DEFAULT '',
    nom            TEXT NOT NULL DEFAULT '',
    description    TEXT NOT NULL DEFAULT '',
    photo          TEXT,                         -- base64 data URL (nullable)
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
);

INSERT OR IGNORE INTO app_meta (key, value) VALUES ('schema_version', '2');
