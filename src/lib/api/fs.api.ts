import { invoke } from "@tauri-apps/api/core";

let _appDataDir: string | null = null;

export async function getAppDataDir(): Promise<string> {
  if (!_appDataDir) _appDataDir = await invoke<string>("get_app_data_dir");
  return _appDataDir;
}

export async function readTextFile(path: string): Promise<string> {
  return invoke<string>("read_text_file", { path });
}

export async function writeTextFile(path: string, content: string): Promise<void> {
  return invoke("write_text_file", { path, content });
}

export async function pathExists(path: string): Promise<boolean> {
  return invoke<boolean>("path_exists", { path });
}

export async function createDirAll(path: string): Promise<void> {
  return invoke("create_dir_all", { path });
}
