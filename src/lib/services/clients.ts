/**
 * Service clients — gestion arborescence dossiers
 * Structure: clients/[REF]_[Nom]/projets/[DATE]_[Ref]_[Sujet]/
 */

export interface ClientInfo {
  ref: string;
  nom: string;
}

export interface ProjetInfo {
  date: string;
  ref: string;
  sujet: string;
}

/**
 * Sanitise un nom de dossier (supprime caractères invalides Windows/Unix)
 */
export function sanitiserNomDossier(nom: string): string {
  return nom
    .trim()
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .replace(/\s+/g, "_")
    .slice(0, 100);
}

/**
 * Génère le chemin du dossier client
 * Format: [dossierRacine]/[REF]_[Nom]/
 */
export function cheminClient(dossierRacine: string, client: ClientInfo): string {
  const nom = sanitiserNomDossier(`${client.ref}_${client.nom}`);
  return `${dossierRacine}/${nom}`;
}

/**
 * Génère le chemin d'un projet
 * Format: [dossierClient]/projets/[DATE]_[Ref]_[Sujet]/
 */
export function cheminProjet(
  dossierRacine: string,
  client: ClientInfo,
  projet: ProjetInfo
): string {
  const base = cheminClient(dossierRacine, client);
  const nomProjet = sanitiserNomDossier(
    `${projet.date}_${projet.ref}_${projet.sujet}`
  );
  return `${base}/projets/${nomProjet}`;
}

/**
 * Prévisualise l'arborescence à créer (dry-run)
 */
export function previewArborescence(
  dossierRacine: string,
  client: ClientInfo,
  projet?: ProjetInfo
): string[] {
  const chemins: string[] = [];
  const base = cheminClient(dossierRacine, client);
  chemins.push(base);
  chemins.push(`${base}/projets`);
  chemins.push(`${base}/documents`);
  chemins.push(`${base}/contacts`);

  if (projet) {
    const p = cheminProjet(dossierRacine, client, projet);
    chemins.push(p);
    chemins.push(`${p}/listes_prix`);
    chemins.push(`${p}/bons_commande`);
    chemins.push(`${p}/correspondance`);
  }

  return chemins;
}
