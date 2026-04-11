/**
 * Single source of truth for Tauri runtime detection.
 * Use this everywhere instead of repeating __TAURI_INTERNALS__ checks.
 */
export const IS_TAURI: boolean = !!(
  (globalThis as Record<string, unknown>).__TAURI_INTERNALS__ &&
  typeof (
    (globalThis as Record<string, unknown>).__TAURI_INTERNALS__ as Record<string, unknown>
  ).invoke === 'function'
);
