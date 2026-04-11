/**
 * Web Worker — calcul de placement 3D hors thread UI.
 *
 * Reçoit un PackRequest (boxes + dims + options + gen) via postMessage,
 * exécute packMultiple() et renvoie un PackResponse { result, gen }.
 * Le champ `gen` permet à Visualisation.svelte d'ignorer les réponses périmées
 * (ex : l'utilisateur a changé de mode pendant le calcul).
 */

import {
  packMultiple,
  type BoxToPlace,
  type ContainerDims,
  type PackOptions,
  type PlacedBox,
} from "../services/packing";
import { logger } from "../utils/logger";

export interface PackRequest {
  boxes:   BoxToPlace[];
  dims:    ContainerDims;
  options: PackOptions;
  /** Numéro de génération — renvoyé tel quel dans PackResponse */
  gen:     number;
}

export interface PackResponse {
  result: PlacedBox[][];
  gen:    number;
}

// Alias typé pour postMessage dans le contexte DedicatedWorkerGlobalScope.
// TypeScript cible le lib DOM (Window.postMessage), d'où le double cast.
type WorkerPost = (data: PackResponse) => void;
const workerPost = postMessage as unknown as WorkerPost;

addEventListener("message", (e: MessageEvent<PackRequest>) => {
  const { boxes, dims, options, gen } = e.data;
  try {
    const result: PlacedBox[][] = packMultiple(boxes, dims, options);
    workerPost({ result, gen });
  } catch (err) {
    logger.error("[packing.worker] Erreur calcul:", err);
    workerPost({ result: [], gen });
  }
});
