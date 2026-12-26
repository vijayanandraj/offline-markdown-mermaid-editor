//! Windows shell for the editor. The page has no general file access: it can only read and write
//! Markdown files the user chose in a dialog or opened from Explorer. That list is kept between runs
//! so Ctrl+S still works after a restart.
//!
//! SciePad was first released as "Offline Markdown Editor". The app identifier in tauri.conf.json and the storage names in
//! index.html still carry that name on purpose: changing either would leave people's documents behind.

use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};

use serde::Serialize;
use tauri::{ipc, AppHandle, Emitter, Manager, State, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

const MARKDOWN: &[&str] = &["md", "markdown", "txt"];
const REMEMBERED_FILES: usize = 200;

type CommandResult<T> = Result<T, String>;

/// Files the user has given the editor, oldest first, and files waiting to be shown.
#[derive(Default)]
struct Files {
    allowed: Mutex<Vec<PathBuf>>,
    waiting: Mutex<Vec<PathBuf>>,
}

#[derive(Serialize)]
struct TextFile {
    path: String,
    name: String,
    contents: String,
}

#[derive(Serialize)]
struct SavedFile {
    path: String,
    name: String,
}

#[derive(Serialize)]
struct OpenedFiles {
    files: Vec<TextFile>,
    errors: Vec<String>,
}

fn name_of(path: &Path) -> String {
    path.file_name().unwrap_or(path.as_os_str()).to_string_lossy().into_owned()
}

fn is_markdown(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| MARKDOWN.iter().any(|known| known.eq_ignore_ascii_case(ext)))
}

fn read_text(path: &Path) -> CommandResult<TextFile> {
    let name = name_of(path);
    let bytes = fs::read(path).map_err(|error| format!("{name}: {error}"))?;
    let text = String::from_utf8(bytes).map_err(|_| format!("{name} is not UTF-8 text"))?;
    Ok(TextFile {
        path: path.to_string_lossy().into_owned(),
        name,
        contents: text.strip_prefix('\u{feff}').map(str::to_owned).unwrap_or(text),
    })
}

#[link(name = "kernel32")]
extern "system" {
    fn GetCurrentPackageFamilyName(length: *mut u32, name: *mut u16) -> i32;
}

/// The name Windows gives the Microsoft Store version, or nothing for the version from the installer.
fn store_package() -> Option<String> {
    // A program started by a Store app can inherit that app's name, so make sure this one came in a package.
    if !std::env::current_exe().ok()?.with_file_name("AppxManifest.xml").is_file() {
        return None;
    }
    let (mut name, mut length) = ([0u16; 128], 128);
    // SAFETY: `length` is the size of `name`, which Windows fills with a name ending in a zero.
    let result = unsafe { GetCurrentPackageFamilyName(&mut length, name.as_mut_ptr()) };
    (result == 0 && length > 1).then(|| String::from_utf16_lossy(&name[..length as usize - 1]))
}

/// Where documents and settings are kept. The Store version has a folder of its own: Windows would otherwise split its
/// changes between the installer version's folder and a private copy, which could damage the documents in both.
fn data_dir(app: &AppHandle) -> Option<PathBuf> {
    match store_package() {
        Some(package) => Some(app.path().local_data_dir().ok()?.join("Packages").join(package).join("LocalState")),
        None => app.path().app_local_data_dir().ok(),
    }
}

fn copy_dir(from: &Path, to: &Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

/// Copies the documents of the installer version the first time the Store version starts. The originals are left alone.
fn bring_documents(from: &Path, to: &Path) -> std::io::Result<()> {
    let documents = Path::new("EBWebView").join("Default").join("Local Storage");
    if to.join("EBWebView").exists() || !from.join(&documents).is_dir() {
        return Ok(());
    }
    // Copied under another name first, so that stopping halfway never leaves half of the documents in place.
    let partial = to.join("bringing-documents");
    if partial.exists() {
        fs::remove_dir_all(&partial)?;
    }
    copy_dir(&from.join(&documents), &partial.join("Default").join("Local Storage"))?;
    if from.join("known-files.json").is_file() {
        fs::copy(from.join("known-files.json"), to.join("known-files.json"))?;
    }
    fs::rename(partial, to.join("EBWebView"))
}

fn store_path(app: &AppHandle) -> Option<PathBuf> {
    data_dir(app).map(|dir| dir.join("known-files.json"))
}

fn allow(app: &AppHandle, path: &Path) {
    let files = app.state::<Files>();
    let mut allowed = files.allowed.lock().unwrap();
    allowed.retain(|known| known != path);
    allowed.push(path.to_path_buf());
    let excess = allowed.len().saturating_sub(REMEMBERED_FILES);
    allowed.drain(..excess);
    if let (Some(store), Ok(json)) = (store_path(app), serde_json::to_vec(&*allowed)) {
        if let Some(dir) = store.parent() {
            let _ = fs::create_dir_all(dir);
        }
        let _ = fs::write(store, json);
    }
}

fn permitted(files: &Files, path: &str) -> CommandResult<PathBuf> {
    let path = PathBuf::from(path);
    if files.allowed.lock().unwrap().contains(&path) {
        Ok(path)
    } else {
        Err("Open or save this file from the editor first".into())
    }
}

/// Collects Markdown files from command line arguments, as passed by Explorer.
fn queue_arguments(app: &AppHandle, args: impl IntoIterator<Item = String>, cwd: &Path) -> bool {
    let paths: Vec<PathBuf> = args
        .into_iter()
        .map(|arg| cwd.join(arg))
        .filter(|path| is_markdown(path) && path.is_file())
        .collect();
    let any = !paths.is_empty();
    for path in &paths {
        allow(app, path);
    }
    app.state::<Files>().waiting.lock().unwrap().extend(paths);
    any
}

#[tauri::command]
async fn open_file_dialog(app: AppHandle, window: WebviewWindow) -> CommandResult<Option<TextFile>> {
    let picked = app
        .dialog()
        .file()
        .set_parent(&window)
        .add_filter("Markdown", MARKDOWN)
        .blocking_pick_file();
    let Some(picked) = picked else { return Ok(None) };
    let path = picked.into_path().map_err(|error| error.to_string())?;
    let file = read_text(&path)?;
    allow(&app, &path);
    Ok(Some(file))
}

#[tauri::command]
async fn save_file_dialog(
    app: AppHandle,
    window: WebviewWindow,
    suggested_name: String,
    contents: String,
) -> CommandResult<Option<SavedFile>> {
    let picked = app
        .dialog()
        .file()
        .set_parent(&window)
        .add_filter("Markdown", MARKDOWN)
        .set_file_name(suggested_name)
        .blocking_save_file();
    let Some(picked) = picked else { return Ok(None) };
    let path = picked.into_path().map_err(|error| error.to_string())?;
    fs::write(&path, contents).map_err(|error| error.to_string())?;
    allow(&app, &path);
    Ok(Some(SavedFile { path: path.to_string_lossy().into_owned(), name: name_of(&path) }))
}

#[tauri::command]
async fn read_file(files: State<'_, Files>, path: String) -> CommandResult<TextFile> {
    read_text(&permitted(&files, &path)?)
}

#[tauri::command]
async fn save_file(files: State<'_, Files>, path: String, contents: String) -> CommandResult<()> {
    fs::write(permitted(&files, &path)?, contents).map_err(|error| error.to_string())
}

/// Saves an exported document or picture wherever the user chooses.
#[tauri::command]
async fn export_file(
    app: AppHandle,
    window: WebviewWindow,
    request: ipc::Request<'_>,
) -> CommandResult<Option<String>> {
    let ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected file contents".into());
    };
    let name = request
        .headers()
        .get("x-file-name")
        .and_then(|value| value.to_str().ok())
        .map(decode_name)
        .unwrap_or_else(|| "export".into());
    let extension = Path::new(&name).extension().and_then(|ext| ext.to_str()).unwrap_or("*").to_owned();
    let picked = app
        .dialog()
        .file()
        .set_parent(&window)
        .add_filter(extension.to_uppercase(), &[extension.as_str()])
        .set_file_name(&name)
        .blocking_save_file();
    let Some(picked) = picked else { return Ok(None) };
    let path = picked.into_path().map_err(|error| error.to_string())?;
    fs::write(&path, bytes).map_err(|error| error.to_string())?;
    Ok(Some(name_of(&path)))
}

/// Undoes encodeURIComponent, which keeps the file name safe inside a header.
fn decode_name(text: &str) -> String {
    let (raw, mut bytes, mut i) = (text.as_bytes(), Vec::with_capacity(text.len()), 0);
    while i < raw.len() {
        let hex = (raw[i] == b'%')
            .then(|| raw.get(i + 1..i + 3))
            .flatten()
            .and_then(|pair| std::str::from_utf8(pair).ok())
            .and_then(|pair| u8::from_str_radix(pair, 16).ok());
        bytes.push(hex.unwrap_or(raw[i]));
        i += if hex.is_some() { 3 } else { 1 };
    }
    String::from_utf8_lossy(&bytes).into_owned()
}

#[tauri::command]
async fn take_opened_files(files: State<'_, Files>) -> CommandResult<OpenedFiles> {
    let paths = std::mem::take(&mut *files.waiting.lock().unwrap());
    let mut opened = OpenedFiles { files: Vec::new(), errors: Vec::new() };
    for path in paths {
        match read_text(&path) {
            Ok(file) => opened.files.push(file),
            Err(error) => opened.errors.push(error),
        }
    }
    Ok(opened)
}

fn is_web_link(url: &str) -> bool {
    tauri::Url::parse(url).is_ok_and(|url| matches!(url.scheme(), "http" | "https" | "mailto"))
}

#[tauri::command]
async fn open_external(app: AppHandle, url: String) -> CommandResult<()> {
    if !is_web_link(&url) {
        return Err("Only web and email links can be opened".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(|error| error.to_string())
}

/// The window may only show the bundled editor, never a website.
fn is_editor_page(url: &tauri::Url) -> bool {
    // "tauri dev" serves the page from a local address instead of the bundled files.
    let dev = cfg!(dev) && matches!(url.host_str(), Some("localhost" | "127.0.0.1"));
    dev || url.scheme() == "tauri" || url.host_str() == Some("tauri.localhost")
}

pub fn run() {
    tauri::Builder::default()
        // Must be registered first: a second launch hands its files to the window that is already open.
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            if queue_arguments(app, args.into_iter().skip(1), Path::new(&cwd)) {
                let _ = app.emit("files-opened", ());
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .manage(Files::default())
        .invoke_handler(tauri::generate_handler![
            open_file_dialog,
            save_file_dialog,
            read_file,
            save_file,
            export_file,
            take_opened_files,
            open_external
        ])
        .setup(|app| {
            let handle = app.handle();
            let data = data_dir(handle);
            if let (Some(_), Some(data), Ok(installed)) = (store_package(), &data, app.path().app_local_data_dir()) {
                if let Err(error) = bring_documents(&installed, data) {
                    eprintln!("Could not copy documents from the installer version: {error}");
                }
            }
            if let Some(known) = store_path(handle)
                .and_then(|path| fs::read(path).ok())
                .and_then(|json| serde_json::from_slice(&json).ok())
            {
                *app.state::<Files>().allowed.lock().unwrap() = known;
            }
            queue_arguments(handle, std::env::args().skip(1), &std::env::current_dir().unwrap_or_default());
            let mut window = WebviewWindowBuilder::from_config(handle, &app.config().app.windows[0])?
                .on_navigation(is_editor_page);
            if let Some(data) = data {
                window = window.data_directory(data);
            }
            window.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running SciePad");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_listed_files_are_permitted() {
        let files = Files::default();
        files.allowed.lock().unwrap().push(PathBuf::from(r"C:\notes\a.md"));
        assert!(permitted(&files, r"C:\notes\a.md").is_ok());
        assert!(permitted(&files, r"C:\notes\..\notes\b.md").is_err());
        assert!(permitted(&files, r"C:\Windows\win.ini").is_err());
    }

    #[test]
    fn only_web_and_mail_links_open() {
        assert!(is_web_link("https://example.com/a?b=c"));
        assert!(is_web_link("mailto:someone@example.com"));
        assert!(!is_web_link("file:///C:/Windows/System32/calc.exe"));
        assert!(!is_web_link("ms-settings:privacy"));
        assert!(!is_web_link(r"C:\Windows\System32\calc.exe"));
    }

    #[test]
    fn navigation_stays_in_the_editor() {
        assert!(is_editor_page(&"http://tauri.localhost/index.html".parse().unwrap()));
        assert!(!is_editor_page(&"https://example.com/".parse().unwrap()));
    }

    #[test]
    fn file_names_survive_the_header() {
        assert_eq!(decode_name("R%C3%A9sum%C3%A9%20100%25.docx"), "Résumé 100%.docx");
        assert_eq!(decode_name("odd%zz%"), "odd%zz%");
    }

    #[test]
    fn documents_are_brought_to_the_store_version_once() {
        let root = std::env::temp_dir().join(format!("sciepad-store-{}", std::process::id()));
        let (from, to) = (root.join("installed"), root.join("store"));
        let database = Path::new("EBWebView").join("Default").join("Local Storage").join("leveldb");
        fs::create_dir_all(from.join(&database)).unwrap();
        fs::create_dir_all(&to).unwrap();
        fs::write(from.join(&database).join("000003.log"), "first").unwrap();
        fs::write(from.join("known-files.json"), "[]").unwrap();
        bring_documents(&from, &to).unwrap();
        assert_eq!(fs::read_to_string(to.join(&database).join("000003.log")).unwrap(), "first");
        assert!(to.join("known-files.json").is_file());
        // Later starts must not replace what has been written since.
        fs::write(from.join(&database).join("000003.log"), "second").unwrap();
        bring_documents(&from, &to).unwrap();
        assert_eq!(fs::read_to_string(to.join(&database).join("000003.log")).unwrap(), "first");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn markdown_files_are_recognised_and_bom_is_removed() {
        assert!(is_markdown(Path::new("README.MD")));
        assert!(!is_markdown(Path::new("run.exe")));
        let path = std::env::temp_dir().join(format!("offline-md-{}.md", std::process::id()));
        fs::write(&path, "\u{feff}# Hi\r\n").unwrap();
        assert_eq!(read_text(&path).unwrap().contents, "# Hi\r\n");
        fs::write(&path, [0xff, 0xfe, 0x00]).unwrap();
        assert!(read_text(&path).is_err());
        fs::remove_file(path).unwrap();
    }
}
