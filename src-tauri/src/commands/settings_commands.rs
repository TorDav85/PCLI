use serde::{Deserialize, Serialize};
use std::fs;
use tauri::Manager;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Taux {
    #[serde(rename = "CNY")]
    pub cny: f64,
    #[serde(rename = "USD")]
    pub usd: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Settings {
    pub taux: Taux,
    pub taux_source: String,
    pub taux_horodatage: String,
    pub marge_defaut: f64,
    pub dossier_clients: String,
    pub theme: String,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            taux: Taux {
                cny: 7.24,
                usd: 1.08,
            },
            taux_source: "manuel".to_string(),
            taux_horodatage: "2026-03-07T22:00:00Z".to_string(),
            marge_defaut: 0.0,
            dossier_clients: String::new(),
            theme: "dark".to_string(),
        }
    }
}

fn settings_path(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|_| "app_data_dir indisponible".to_string())?
        .join("settings.json"))
}

#[tauri::command]
pub fn get_settings(app: tauri::AppHandle) -> Result<Settings, String> {
    let path = settings_path(&app)?;
    if !path.exists() {
        let defaults = Settings::default();
        let json = serde_json::to_string_pretty(&defaults).map_err(|e| e.to_string())?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&path, json).map_err(|e| e.to_string())?;
        return Ok(defaults);
    }
    let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    serde_json::from_str(&content).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_settings(app: tauri::AppHandle, settings: Settings) -> Result<(), String> {
    let path = settings_path(&app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())
}
