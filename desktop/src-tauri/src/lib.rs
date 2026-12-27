use std::fs;
use std::path::Path;
use tauri::Manager;

fn media_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("media"))
}

fn safe_name(name: &str) -> Result<&str, String> {
    if name.is_empty() || name.contains(['/', '\\', ':']) || name.contains("..") {
        return Err("Недопустимое имя файла".into());
    }
    Ok(name)
}

fn thumb_name(name: &str) -> String {
    let stem = std::path::Path::new(name)
        .file_stem()
        .map_or(name.into(), |s| s.to_string_lossy().to_string());
    format!("{stem}.webp")
}

fn raw_upload<'a>(request: &'a tauri::ipc::Request<'_>) -> Result<(String, &'a [u8]), String> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err("Ожидались сырые байты".into());
    };
    let name = request
        .headers()
        .get("name")
        .and_then(|v| v.to_str().ok())
        .ok_or("Нет имени файла")?;
    Ok((safe_name(name)?.to_string(), data))
}

#[tauri::command]
fn save_media(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let (name, data) = raw_upload(&request)?;
    let thumb = request.headers().get("thumb").is_some();
    let mut dir = media_dir(&app)?;
    if thumb {
        dir = dir.join("thumbs");
    }
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    fs::write(dir.join(&name), data).map_err(|e| e.to_string())?;
    Ok(name)
}

#[tauri::command]
fn list_media_thumbs(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let Ok(entries) = fs::read_dir(media_dir(&app)?.join("thumbs")) else {
        return Ok(Vec::new());
    };
    Ok(entries
        .filter_map(|e| e.ok()?.file_name().into_string().ok())
        .collect())
}

#[tauri::command]
fn snapshot_media(app: tauri::AppHandle, names: Vec<String>) -> Result<String, String> {
    let src = media_dir(&app)?;
    let dest = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("media-before-webp");
    fs::create_dir_all(&dest).map_err(|e| e.to_string())?;
    for name in names {
        let name = safe_name(&name)?;
        let to = dest.join(name);
        if !to.exists() && src.join(name).is_file() {
            fs::copy(src.join(name), to).map_err(|e| e.to_string())?;
        }
    }
    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
fn list_media_files(app: tauri::AppHandle) -> Result<Vec<(String, u64)>, String> {
    let dir = media_dir(&app)?;
    let now = std::time::SystemTime::now();
    let mut out = Vec::new();
    for sub in [dir.clone(), dir.join("thumbs")] {
        let Ok(entries) = fs::read_dir(&sub) else { continue };
        for entry in entries.flatten() {
            let Ok(meta) = entry.metadata() else { continue };
            if !meta.is_file() {
                continue;
            }
            let age = meta
                .modified()
                .ok()
                .and_then(|m| now.duration_since(m).ok())
                .map_or(0, |d| d.as_secs());
            let name = entry.file_name().to_string_lossy().to_string();
            out.push((if sub == dir { name } else { format!("thumbs/{name}") }, age));
        }
    }
    Ok(out)
}

#[tauri::command]
fn delete_media_thumb(app: tauri::AppHandle, name: String) -> Result<(), String> {
    let name = safe_name(&name)?;
    let _ = fs::remove_file(media_dir(&app)?.join("thumbs").join(name));
    Ok(())
}

#[tauri::command]
fn delete_media(app: tauri::AppHandle, name: String) -> Result<(), String> {
    let name = safe_name(&name)?;
    let dir = media_dir(&app)?;
    let _ = fs::remove_file(dir.join(name));
    let _ = fs::remove_file(dir.join("thumbs").join(thumb_name(name)));
    Ok(())
}

// WebView2 по умолчанию перехватывает акселераторы браузера (Ctrl+F, Ctrl+P, F5,
// caret browsing) до web-контента — в кастомном UI они не нужны и ломают наш Ctrl+F.
#[cfg(target_os = "windows")]
fn disable_browser_accelerator_keys(window: &tauri::WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
    use windows::core::Interface;

    let _ = window.with_webview(|webview| unsafe {
        if let Ok(core) = webview.controller().CoreWebView2()
            && let Ok(settings) = core.Settings()
                && let Ok(s3) = settings.cast::<ICoreWebView2Settings3>() {
                    let _ = s3.SetAreBrowserAcceleratorKeysEnabled(false);
                }
    });
}

// Бэкап: снимок БД делает JS (VACUUM INTO — консистентная копия при открытом коннекте),
// Rust получает готовый файл и пакует его вместе с media/ в zip.
#[tauri::command(async)]
fn create_backup(
    app: tauri::AppHandle,
    db_snapshot: String,
    dest: String,
    keep: usize,
) -> Result<String, String> {
    let snapshot = Path::new(&db_snapshot);
    let result = media_dir(&app).and_then(|media| write_backup(snapshot, &media, &dest));
    let _ = fs::remove_file(snapshot);
    result?;
    rotate_backups(&dest, keep)?;
    Ok(dest)
}

#[tauri::command(async)]
fn clean_backup_leftovers(app: tauri::AppHandle, dest_dir: String) -> Result<(), String> {
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    remove_leftovers(&data_dir, "backup-snapshot-", ".db");
    remove_leftovers(Path::new(&dest_dir), "timeline-backup-", ".zip.part");
    Ok(())
}

fn remove_leftovers(dir: &Path, prefix: &str, suffix: &str) {
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with(prefix) && name.ends_with(suffix) {
            let _ = fs::remove_file(entry.path());
        }
    }
}

fn write_backup(snapshot: &Path, media: &Path, dest: &str) -> Result<(), String> {
    if let Some(parent) = Path::new(dest).parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let part = format!("{dest}.part");
    let result = pack_backup(snapshot, media, &part)
        .and_then(|()| fs::rename(&part, dest).map_err(|e| e.to_string()));
    if result.is_err() {
        let _ = fs::remove_file(&part);
    }
    result
}

fn pack_backup(snapshot: &Path, media: &Path, part: &str) -> Result<(), String> {
    use std::io::Write;
    use zip::write::SimpleFileOptions;

    let file = fs::File::create(part).map_err(|e| e.to_string())?;
    let mut zip = zip::ZipWriter::new(file);
    let opts = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

    let db = fs::read(snapshot).map_err(|e| format!("снимок БД: {e}"))?;
    zip.start_file("timeline.db", opts).map_err(|e| e.to_string())?;
    zip.write_all(&db).map_err(|e| e.to_string())?;

    if media.is_dir() {
        for entry in fs::read_dir(media).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            if !entry.path().is_file() {
                continue;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            let data = fs::read(entry.path()).map_err(|e| e.to_string())?;
            zip.start_file(format!("media/{name}"), opts)
                .map_err(|e| e.to_string())?;
            zip.write_all(&data).map_err(|e| e.to_string())?;
        }
    }
    let file = zip.finish().map_err(|e| e.to_string())?;
    file.sync_all().map_err(|e| e.to_string())
}

// Оставляем keep свежих архивов; 0 — ротация выключена.
fn rotate_backups(dest: &str, keep: usize) -> Result<(), String> {
    if keep == 0 {
        return Ok(());
    }
    let dir = match std::path::Path::new(dest).parent() {
        Some(d) => d.to_path_buf(),
        None => return Ok(()),
    };
    let mut backups: Vec<_> = fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .filter(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            name.starts_with("timeline-backup-") && name.ends_with(".zip")
        })
        .collect();
    if backups.len() <= keep {
        return Ok(());
    }
    backups.sort_by_key(|e| e.file_name());
    for old in &backups[..backups.len() - keep] {
        let _ = fs::remove_file(old.path());
    }
    Ok(())
}

// Восстановление затирает боевые файлы, поэтому вызывающая сторона обязана подтвердить
// действие у пользователя и перезапустить приложение — коннект к старой БД уже невалиден.
#[tauri::command(async)]
fn restore_backup(app: tauri::AppHandle, zip_path: String) -> Result<(), String> {
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    stage_restore(&zip_path, &data_dir)
}

const PENDING_RESTORE: &str = "timeline.db.restore";
const FAILED_RESTORE: &str = "timeline.db.restore.failed";

fn stage_restore(zip_path: &str, data_dir: &Path) -> Result<(), String> {
    let db_part = data_dir.join("timeline.db.restore.part");
    let media_part = data_dir.join("media.restore.part");
    let result = unpack_backup(zip_path, data_dir, &db_part, &media_part).and_then(|()| {
        fs::rename(&db_part, data_dir.join(PENDING_RESTORE)).map_err(|e| e.to_string())?;
        match fs::remove_file(data_dir.join(FAILED_RESTORE)) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        }
    });
    if result.is_err() {
        let _ = fs::remove_file(&db_part);
        let _ = fs::remove_file(&media_part);
    }
    result
}

fn unpack_backup(
    zip_path: &str,
    data_dir: &Path,
    db_part: &Path,
    media_part: &Path,
) -> Result<(), String> {
    let file = fs::File::open(zip_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| format!("не архив: {e}"))?;

    let mut db = archive
        .by_name("timeline.db")
        .map_err(|_| "в архиве нет timeline.db — это не бэкап Trail")?;
    write_synced(&mut db, db_part).map_err(|e| format!("база в архиве не читается: {e}"))?;
    drop(db);
    check_db(db_part)?;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let Some(rel) = entry.enclosed_name() else {
            continue;
        };
        if !rel.to_string_lossy().replace('\\', "/").starts_with("media/") {
            continue;
        }
        let out = data_dir.join(&rel);
        if let Some(parent) = out.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        write_synced(&mut entry, media_part)
            .and_then(|()| fs::rename(media_part, &out))
            .map_err(|e| format!("{}: {e}", rel.display()))?;
    }
    Ok(())
}

fn write_synced(src: &mut impl std::io::Read, path: &Path) -> std::io::Result<()> {
    let mut dst = fs::File::create(path)?;
    std::io::copy(src, &mut dst)?;
    dst.sync_all()
}

fn check_db(path: &Path) -> Result<(), String> {
    use std::io::Read;

    let mut head = [0u8; 100];
    let mut file = fs::File::open(path).map_err(|e| e.to_string())?;
    let len = file.metadata().map_err(|e| e.to_string())?.len();
    let read = file.read_exact(&mut head);
    let page_size = match u16::from_be_bytes([head[16], head[17]]) {
        1 => 65536,
        n => u64::from(n),
    };
    let pages = u64::from(u32::from_be_bytes([head[28], head[29], head[30], head[31]]));
    if read.is_err() || !head.starts_with(b"SQLite format 3\0") || len < page_size * pages {
        return Err("база в архиве повреждена".into());
    }
    Ok(())
}

fn keep_media(media: &Path, copy: &Path) -> std::io::Result<()> {
    if !media.is_dir() {
        return Ok(());
    }
    fs::create_dir_all(copy)?;
    for entry in fs::read_dir(media)? {
        let entry = entry?;
        let to = copy.join(entry.file_name());
        if entry.path().is_file() && !to.exists() {
            fs::hard_link(entry.path(), to)?;
        }
    }
    Ok(())
}

fn apply_pending_restore(dir: &Path) -> std::io::Result<bool> {
    let pending = dir.join(PENDING_RESTORE);
    let failed = dir.join(FAILED_RESTORE);
    if !pending.is_file() {
        return Ok(false);
    }
    let result = if failed.exists() {
        Ok(false)
    } else {
        swap_restored(dir, &pending).map(|()| true)
    };
    if !matches!(result, Ok(true)) {
        let _ = fs::write(&failed, "");
        if fs::remove_file(&pending).is_ok() {
            let _ = fs::remove_file(&failed);
        }
    }
    result
}

fn swap_restored(dir: &Path, pending: &Path) -> std::io::Result<()> {
    let stamp = pending
        .metadata()?
        .modified()?
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    let files = ["", "-wal", "-shm"].map(|suffix| {
        (
            dir.join(format!("timeline.db{suffix}")),
            dir.join(format!("timeline.before-restore-{stamp}.db{suffix}")),
        )
    });
    let old_media = dir.join(format!("media.before-restore-{stamp}"));
    let swap = || {
        keep_media(&dir.join("media"), &old_media)?;
        for (live, old) in &files {
            if live.exists() {
                fs::rename(live, old)?;
            }
        }
        fs::rename(pending, dir.join("timeline.db"))
    };
    swap().inspect_err(|_| {
        for (live, old) in &files {
            let _ = fs::rename(old, live);
        }
        let _ = fs::remove_dir_all(&old_media);
    })
}

#[cfg(windows)]
#[derive(serde::Deserialize)]
struct NotifyButton {
    label: String,
    action: String,
}

#[cfg(windows)]
#[derive(Clone, serde::Serialize)]
struct NotifyActivation {
    kind: String,
    id: i64,
    action: String,
}

// AppUserModelID берётся из установленной копии: у запуска из target/* его нет в реестре,
// и тост с таким id молча не показывается — для отладки подменяем на powershell.
#[cfg(windows)]
fn toast_app_id(app: &tauri::AppHandle) -> String {
    let unpacked = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(|dir| dir.to_path_buf()))
        .map(|dir| dir.ends_with("debug") || dir.ends_with("release"))
        .unwrap_or(true);
    if unpacked {
        tauri_winrt_notification::Toast::POWERSHELL_APP_ID.to_string()
    } else {
        app.config().identifier.clone()
    }
}

// Плагин уведомлений умеет только показать тост: у него нет кнопок и реакции на клик.
// Свой toast через WinRT даёт и то и другое, пока приложение живёт в трее.
#[cfg(windows)]
#[tauri::command]
fn notify(
    app: tauri::AppHandle,
    kind: String,
    id: i64,
    title: String,
    body: Option<String>,
    buttons: Vec<NotifyButton>,
) -> Result<(), String> {
    use tauri::Emitter;
    use tauri_winrt_notification::{Duration, Toast};

    let app_id = toast_app_id(&app);
    let mut toast = Toast::new(&app_id).title(&title).duration(Duration::Long);
    if let Some(text) = body.as_deref() {
        toast = toast.text1(text);
    }
    for button in &buttons {
        toast = toast.add_button(&button.label, &button.action);
    }

    let handle = app.clone();
    toast
        .on_activated(move |action| {
            show_main(&handle);
            let _ = handle.emit(
                "notification-action",
                NotifyActivation {
                    kind: kind.clone(),
                    id,
                    action: action.unwrap_or_else(|| "open".to_string()),
                },
            );
            Ok(())
        })
        .show()
        .map_err(|e| e.to_string())
}

const TRAY: &[u8] = include_bytes!("../icons/tray.png");

fn tray_image() -> tauri::Result<tauri::image::Image<'static>> {
    tauri::image::Image::from_bytes(TRAY)
}

fn show_main(app: &tauri::AppHandle) {
    use tauri::Manager;
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

    let open = MenuItem::with_id(app, "open", "Открыть", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;

    TrayIconBuilder::with_id("main")
        .icon(tray_image()?)
        .tooltip("Trail")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_main(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
// Данные до переименования Rings → Trail лежат под старым identifier. Переносим один
// раз при старте: без этого тихое обновление поднимает приложение с пустой базой, а
// прожитая история остаётся висеть в папке старого имени.
fn migrate_legacy_app_data(app: &tauri::App) {
    let Ok(new_dir) = app.path().app_data_dir() else {
        return;
    };
    if new_dir.join("timeline.db").exists() {
        return;
    }
    let Some(old_dir) = new_dir.parent().map(|p| p.join("com.stillmvd.rings")) else {
        return;
    };
    if !old_dir.join("timeline.db").exists() {
        return;
    }
    if fs::create_dir_all(&new_dir).is_err() {
        return;
    }
    let Ok(entries) = fs::read_dir(&old_dir) else {
        return;
    };
    for entry in entries.flatten() {
        let _ = fs::rename(entry.path(), new_dir.join(entry.file_name()));
    }
}

struct Comfy(std::sync::Mutex<Option<std::process::Child>>);

fn comfy_models_yaml() -> Option<std::path::PathBuf> {
    let dir = std::path::PathBuf::from(std::env::var("APPDATA").ok()?)
        .join("Comfy Desktop")
        .join("instance-model-paths");
    fs::read_dir(dir)
        .ok()?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .find(|p| p.extension().is_some_and(|x| x == "yaml"))
}

#[tauri::command]
fn comfy_start(state: tauri::State<Comfy>, dir: String, port: u16) -> Result<(), String> {
    let mut slot = state.0.lock().map_err(|e| e.to_string())?;
    if let Some(child) = slot.as_mut()
        && matches!(child.try_wait(), Ok(None)) {
            return Ok(());
        }
    let root = std::path::Path::new(&dir);
    let python = root.join(".venv").join("Scripts").join("python.exe");
    if !python.exists() || !root.join("main.py").exists() {
        return Err(format!("Не найден ComfyUI в папке {dir}"));
    }
    let mut cmd = std::process::Command::new(python);
    cmd.current_dir(root)
        .args(["main.py", "--listen", "127.0.0.1", "--port", &port.to_string(), "--disable-auto-launch"])
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null());
    if let Some(yaml) = comfy_models_yaml() {
        cmd.arg("--extra-model-paths-config").arg(yaml);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    *slot = Some(cmd.spawn().map_err(|e| e.to_string())?);
    Ok(())
}

#[tauri::command]
fn comfy_running(state: tauri::State<Comfy>) -> bool {
    state
        .0
        .lock()
        .ok()
        .and_then(|mut slot| slot.as_mut().map(|c| matches!(c.try_wait(), Ok(None))))
        .unwrap_or(false)
}

#[tauri::command]
fn comfy_stop(state: tauri::State<Comfy>, dir: String) -> Result<(), String> {
    comfy_kill(&state);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let needle = dir.replace('\\', "/").replace('\'', "''").to_lowercase();
        let script = format!(
            "Get-CimInstance Win32_Process -Filter \"Name='python.exe'\" | Where-Object {{ $_.CommandLine -and $_.CommandLine.Replace('\\','/').ToLower() -like '*{needle}*main.py*' }} | ForEach-Object {{ Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }}"
        );
        std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
            .creation_flags(0x0800_0000)
            .status()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn comfy_kill(state: &Comfy) {
    if let Ok(mut slot) = state.0.lock()
        && let Some(mut child) = slot.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
}

fn window_flags() -> tauri_plugin_window_state::StateFlags {
    tauri_plugin_window_state::StateFlags::SIZE
        | tauri_plugin_window_state::StateFlags::POSITION
        | tauri_plugin_window_state::StateFlags::MAXIMIZED
        | tauri_plugin_window_state::StateFlags::FULLSCREEN
}

pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main(app);
        }));
    }

    builder
        .plugin(
            // Только геометрия — без VISIBLE, иначе автостарт в трей (--minimized) восстановил бы
            // показанное окно.
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(window_flags())
                .build(),
        )
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_ship::init(|app| {
            use tauri_plugin_window_state::AppHandleExt;
            let _ = app.save_window_state(window_flags());
            comfy_kill(&app.state::<Comfy>());
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_http::init())
        .manage(Comfy(std::sync::Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![
            comfy_start,
            comfy_running,
            comfy_stop,
            save_media,
            delete_media,
            list_media_thumbs,
            snapshot_media,
            list_media_files,
            delete_media_thumb,
            clean_backup_leftovers,
            create_backup,
            restore_backup,
            #[cfg(windows)]
            notify
        ])
        .setup(|app| {
            migrate_legacy_app_data(app);
            let restored = app
                .path()
                .app_data_dir()
                .map_err(|e| e.to_string())
                .and_then(|dir| apply_pending_restore(&dir).map_err(|e| e.to_string()));
            if let Err(e) = &restored {
                use tauri_plugin_notification::NotificationExt;
                let _ = app
                    .notification()
                    .builder()
                    .title("Бэкап не восстановлен")
                    .body(format!("Trail открыл прежние данные. Попробуй восстановить ещё раз. Причина: {e}"))
                    .show();
            }
            // TODO: удалить после 1.0 — превью удалённой «Сводки».
            if let Ok(dir) = app.path().app_data_dir() {
                let _ = fs::remove_dir_all(dir.join("digest-cache"));
            }
            setup_tray(app)?;

            // Автостарт поднимает приложение с --minimized: живёт в трее, окно не показываем.
            if restored != Ok(false) || !std::env::args().any(|a| a == "--minimized") {
                show_main(app.handle());
            }

            #[cfg(target_os = "windows")]
            {
                use tauri::Manager;
                if let Some(window) = app.get_webview_window("main") {
                    disable_browser_accelerator_keys(&window);
                }
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                comfy_kill(&app.state::<Comfy>());
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("trail-test-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("media")).unwrap();
        dir
    }

    fn fake_db(seed: u8) -> Vec<u8> {
        let mut db: Vec<u8> = (0..8192u32)
            .map(|i| (i.wrapping_mul(2_654_435_761) >> 13) as u8 ^ seed)
            .collect();
        db[..16].copy_from_slice(b"SQLite format 3\0");
        db[16..18].copy_from_slice(&4096u16.to_be_bytes());
        db[28..32].copy_from_slice(&2u32.to_be_bytes());
        db
    }

    fn names(dir: &Path) -> Vec<String> {
        let mut out: Vec<_> = fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        out.sort();
        out
    }

    fn archive(root: &Path, db: &[u8]) -> String {
        let src = root.join("src");
        fs::create_dir_all(src.join("media")).unwrap();
        fs::write(src.join("snapshot.db"), db).unwrap();
        fs::write(src.join("media/a.webp"), b"photo-from-archive").unwrap();
        let dest = root.join("timeline-backup-1.zip").to_string_lossy().to_string();
        write_backup(&src.join("snapshot.db"), &src.join("media"), &dest).unwrap();
        dest
    }

    fn corrupt(zip: &str, needle: &[u8], shift: usize) {
        let mut bytes = fs::read(zip).unwrap();
        let at = bytes.windows(needle.len()).position(|w| w == needle).unwrap();
        bytes[at + needle.len() + shift] ^= 0xff;
        fs::write(zip, bytes).unwrap();
    }

    fn live(root: &Path) -> PathBuf {
        let dir = root.join("live");
        fs::create_dir_all(dir.join("media")).unwrap();
        fs::write(dir.join("timeline.db"), b"live").unwrap();
        fs::write(dir.join("media/a.webp"), b"live-photo").unwrap();
        dir
    }

    #[test]
    fn failed_backup_leaves_no_archive() {
        let dir = temp("backup-fail");
        let dest = dir.join("out/timeline-backup-1.zip");
        let missing = dir.join("missing.db");
        assert!(write_backup(&missing, &dir.join("media"), &dest.to_string_lossy()).is_err());
        assert!(names(&dir.join("out")).is_empty());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn part_does_not_push_out_good_archives() {
        let dir = temp("rotate");
        let dest = archive(&dir, &fake_db(1));
        fs::write(dir.join("timeline-backup-2.zip.part"), b"half").unwrap();
        rotate_backups(&dest, 1).unwrap();
        assert_eq!(
            names(&dir),
            ["media", "src", "timeline-backup-1.zip", "timeline-backup-2.zip.part"]
        );
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn leftovers_are_removed_and_archives_stay() {
        let dir = temp("leftovers");
        for name in [
            "backup-snapshot-1.db",
            "timeline-backup-1.zip",
            "timeline-backup-2.zip.part",
            "timeline.db",
            "other.zip.part",
        ] {
            fs::write(dir.join(name), b"x").unwrap();
        }
        remove_leftovers(&dir, "backup-snapshot-", ".db");
        remove_leftovers(&dir, "timeline-backup-", ".zip.part");
        remove_leftovers(&dir.join("missing"), "", "");
        assert_eq!(
            names(&dir),
            ["media", "other.zip.part", "timeline-backup-1.zip", "timeline.db"]
        );
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn interrupted_restore_keeps_live_db() {
        for (case, needle, shift) in [
            ("db", b"timeline.db".as_slice(), 100),
            ("media", b"media/a.webp".as_slice(), 4),
        ] {
            let dir = temp(&format!("restore-{case}"));
            let data = live(&dir);
            let zip = archive(&dir, &fake_db(2));
            corrupt(&zip, needle, shift);
            assert!(stage_restore(&zip, &data).is_err(), "{case}");
            apply_pending_restore(&data).unwrap();
            assert_eq!(names(&data), ["media", "timeline.db"], "{case}");
            assert_eq!(fs::read(data.join("timeline.db")).unwrap(), b"live");
            assert_eq!(fs::read(data.join("media/a.webp")).unwrap(), b"live-photo");
            fs::remove_dir_all(dir).unwrap();
        }
    }

    #[test]
    fn truncated_db_in_archive_is_rejected() {
        for len in [0, 50, 5000] {
            let dir = temp(&format!("truncated-{len}"));
            let data = live(&dir);
            let zip = archive(&dir, &fake_db(3)[..len]);
            assert!(stage_restore(&zip, &data).is_err());
            assert_eq!(names(&data), ["media", "timeline.db"]);
            fs::remove_dir_all(dir).unwrap();
        }
    }

    #[test]
    fn half_unpacked_part_is_not_applied() {
        let dir = temp("crash");
        let data = live(&dir);
        fs::write(data.join("timeline.db.restore.part"), b"half").unwrap();
        apply_pending_restore(&data).unwrap();
        assert_eq!(fs::read(data.join("timeline.db")).unwrap(), b"live");
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn restore_replaces_db_and_keeps_previous() {
        let dir = temp("restore-ok");
        let data = live(&dir);
        fs::write(data.join("timeline.db-wal"), b"wal").unwrap();
        fs::write(data.join("media/new.webp"), b"new-photo").unwrap();
        let zip = archive(&dir, &fake_db(4));
        fs::write(data.join(FAILED_RESTORE), "").unwrap();
        stage_restore(&zip, &data).unwrap();
        assert_eq!(fs::read(data.join("timeline.db")).unwrap(), b"live");
        assert!(apply_pending_restore(&data).unwrap());
        assert!(!apply_pending_restore(&data).unwrap());
        assert_eq!(fs::read(data.join("timeline.db")).unwrap(), fake_db(4));
        assert_eq!(fs::read(data.join("media/a.webp")).unwrap(), b"photo-from-archive");
        let left = names(&data);
        let old = left.iter().find(|n| n.ends_with(".db") && n.contains("before-restore")).unwrap();
        assert_eq!(fs::read(data.join(old)).unwrap(), b"live");
        assert_eq!(fs::read(data.join(format!("{old}-wal"))).unwrap(), b"wal");
        fs::remove_file(data.join("media/new.webp")).unwrap();
        let photos = left.iter().find(|n| n.starts_with("media.before-restore")).unwrap();
        assert_eq!(fs::read(data.join(photos).join("new.webp")).unwrap(), b"new-photo");
        assert_eq!(left.len(), 5, "{left:?}");
        fs::remove_dir_all(dir).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn failed_restore_is_not_applied_later() {
        use std::os::windows::fs::OpenOptionsExt;

        for locked in ["timeline.db-wal", PENDING_RESTORE] {
            let dir = temp(&format!("rollback-{locked}"));
            let data = live(&dir);
            fs::write(data.join("timeline.db-wal"), b"wal").unwrap();
            fs::write(data.join(PENDING_RESTORE), fake_db(5)).unwrap();
            let lock = fs::OpenOptions::new()
                .read(true)
                .share_mode(3)
                .open(data.join(locked))
                .unwrap();
            assert!(apply_pending_restore(&data).is_err(), "{locked}");
            assert_eq!(fs::read(data.join("timeline.db")).unwrap(), b"live", "{locked}");
            drop(lock);
            fs::write(data.join("timeline.db"), b"newer").unwrap();
            assert!(!apply_pending_restore(&data).unwrap(), "{locked}");
            assert_eq!(names(&data), ["media", "timeline.db", "timeline.db-wal"], "{locked}");
            assert_eq!(fs::read(data.join("timeline.db")).unwrap(), b"newer", "{locked}");
            assert_eq!(fs::read(data.join("timeline.db-wal")).unwrap(), b"wal", "{locked}");
            assert_eq!(fs::read(data.join("media/a.webp")).unwrap(), b"live-photo", "{locked}");
            fs::remove_dir_all(dir).unwrap();
        }
    }
}
