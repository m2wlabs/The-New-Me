mod backup;
mod db;
mod ai_store;

use std::path::PathBuf;
use tauri::Manager;

pub struct DbPath(pub PathBuf);

/// Background safety net: the weekend rule in `backup::auto_backup` decides
/// whether a snapshot is due, so this loop can tick as often as it likes.
fn spawn_scheduler(path: PathBuf) {
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_secs(15 * 60));
        let _ = backup::auto_backup(&path);
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let dir = app
                .path()
                .app_data_dir()
                .expect("app data dir")
                .join("MyPlanner");
            std::fs::create_dir_all(&dir).expect("create data dir");
            let path = dir.join("my-planner.db");
            db::migrate(&path).expect("migrate db");
            spawn_scheduler(path.clone());
            app.manage(DbPath(path));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db::init_db,
            db::list_table,
            db::insert_row,
            db::update_row,
            db::delete_row,
            db::delete_theme,
            db::reschedule_overdue,
            db::clear_ai_messages,
            db::clear_ai_usage,
            db::toggle_routine_log,
            db::start_timer,
            db::stop_timer,
            db::get_settings,
            db::set_settings,
            db::save_weekly_report,
            db::export_all_data,
            backup::backup_now,
            backup::list_backups,
            backup::restore_backup,
            backup::pick_backup_folder,
            backup::backup_status,
            backup::schedule_backup,
            ai_store::ai_get_config,
            ai_store::ai_save_config,
            ai_store::open_external_url,
            ai_store::get_planner_context,
            ai_store::save_ai_turn,
            ai_store::log_ai_usage_event,
            ai_store::ai_usage_summary,
            ai_store::ai_apply_action,
        ])
        .build(tauri::generate_context!())
        .expect("error while building My Planner");

    app.run(|handle, event| {
        if let tauri::RunEvent::ExitRequested { .. } = event {
            if let Some(path) = handle.try_state::<DbPath>() {
                let _ = backup::auto_backup(&path.0);
            }
        }
    });
}
