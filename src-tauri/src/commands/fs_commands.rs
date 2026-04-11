use std::fs;
use std::path::{Component, Path, PathBuf};
use tauri::Manager;

/// Normalise un chemin sans nécessiter que les composants existent sur le disque
/// (résout les `.` et `..` manuellement, sans `canonicalize`).
fn normalize_path(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for component in path.components() {
        match component {
            Component::ParentDir => {
                out.pop();
            }
            Component::CurDir => {}
            other => out.push(other),
        }
    }
    out
}

/// Vérifie que `path` est contenu dans le répertoire de données de l'application.
/// - Si le chemin existe déjà : utilise `canonicalize()` pour résoudre les symlinks.
/// - Sinon : normalisation manuelle (gestion de `..` sans I/O).
/// Retourne le chemin sûr normalisé, ou une erreur générique côté frontend.
fn check_in_app_dir(app: &tauri::AppHandle, path: &str) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| {
            eprintln!("[fs] app_data_dir inaccessible : {e}");
            "Répertoire application inaccessible".to_string()
        })?;

    let target = Path::new(path);

    // Résoudre les chemins relatifs depuis app_data_dir
    let abs_target = if target.is_absolute() {
        target.to_path_buf()
    } else {
        base.join(target)
    };

    // Canonicalize si le chemin existe (résout les symlinks), sinon normalisation manuelle.
    // Pour un fichier nouveau, on canonicalise le répertoire parent (qui existe déjà)
    // puis on ré-attache le nom de fichier — évite le décalage UNC (\\?\) sur Windows.
    let norm_target = if abs_target.exists() {
        abs_target.canonicalize().map_err(|e| {
            eprintln!("[fs] canonicalize échoué pour '{}' : {e}", abs_target.display());
            "Chemin invalide".to_string()
        })?
    } else if let (Some(parent), Some(name)) = (abs_target.parent(), abs_target.file_name()) {
        if parent.exists() {
            parent
                .canonicalize()
                .unwrap_or_else(|_| normalize_path(parent))
                .join(name)
        } else {
            normalize_path(&abs_target)
        }
    } else {
        normalize_path(&abs_target)
    };

    // Canonicalize la base si elle existe (résout les symlinks côté app dir)
    let norm_base = if base.exists() {
        base.canonicalize().unwrap_or_else(|_| normalize_path(&base))
    } else {
        normalize_path(&base)
    };

    if !norm_target.starts_with(&norm_base) {
        eprintln!(
            "[fs] accès refusé : '{}' hors du sandbox '{}'",
            norm_target.display(),
            norm_base.display()
        );
        return Err("Accès refusé".to_string());
    }

    Ok(norm_target)
}

#[tauri::command]
pub fn get_app_data_dir(app: tauri::AppHandle) -> Result<String, String> {
    app.path()
        .app_data_dir()
        .map(|p| p.to_string_lossy().to_string())
        .map_err(|e| {
            eprintln!("[fs] get_app_data_dir échoué : {e}");
            "Répertoire application inaccessible".to_string()
        })
}

#[tauri::command]
pub fn read_text_file(app: tauri::AppHandle, path: String) -> Result<String, String> {
    let safe_path = check_in_app_dir(&app, &path)?;
    fs::read_to_string(&safe_path).map_err(|e| {
        eprintln!("[fs] read_text_file '{}' : {e}", safe_path.display());
        "Erreur lecture fichier".to_string()
    })
}

#[tauri::command]
pub fn write_text_file(
    app: tauri::AppHandle,
    path: String,
    content: String,
) -> Result<(), String> {
    let safe_path = check_in_app_dir(&app, &path)?;
    if let Some(parent) = safe_path.parent() {
        fs::create_dir_all(parent).map_err(|e| {
            eprintln!("[fs] create_dir_all '{}' : {e}", parent.display());
            "Erreur création répertoire".to_string()
        })?;
    }
    fs::write(&safe_path, content).map_err(|e| {
        eprintln!("[fs] write_text_file '{}' : {e}", safe_path.display());
        "Erreur écriture fichier".to_string()
    })
}

#[tauri::command]
pub fn path_exists(app: tauri::AppHandle, path: String) -> bool {
    // En cas d'accès refusé ou chemin invalide → false (pas de panic)
    check_in_app_dir(&app, &path)
        .map(|p| p.exists())
        .unwrap_or(false)
}

#[tauri::command]
pub fn create_dir_all(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let safe_path = check_in_app_dir(&app, &path)?;
    fs::create_dir_all(&safe_path).map_err(|e| {
        eprintln!("[fs] create_dir_all '{}' : {e}", safe_path.display());
        "Erreur création répertoire".to_string()
    })
}

#[tauri::command]
pub fn write_binary_file(
    app: tauri::AppHandle,
    path: String,
    bytes: Vec<u8>,
) -> Result<(), String> {
    let safe_path = check_in_app_dir(&app, &path)?;
    if let Some(parent) = safe_path.parent() {
        fs::create_dir_all(parent).map_err(|e| {
            eprintln!("[fs] create_dir_all '{}' : {e}", parent.display());
            "Erreur création répertoire".to_string()
        })?;
    }
    fs::write(&safe_path, bytes).map_err(|e| {
        eprintln!("[fs] write_binary_file '{}' : {e}", safe_path.display());
        "Erreur écriture fichier binaire".to_string()
    })
}
