mod commands;

use commands::settings_commands::{get_settings, save_settings};
use commands::fs_commands::{get_app_data_dir, read_text_file, write_text_file, path_exists, create_dir_all, write_binary_file};
use commands::xlsx_commands::xlsx_placeholder;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            get_settings,
            save_settings,
            get_app_data_dir,
            read_text_file,
            write_text_file,
            path_exists,
            create_dir_all,
            write_binary_file,
            xlsx_placeholder,
        ])
        .run(tauri::generate_context!())
        .expect("Impossible de démarrer ANICO Manager");
}
