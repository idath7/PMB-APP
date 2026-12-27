mod backup_database;
mod inspire;
mod prune_notifications;

use laravel::schedule::{self, Schedule};

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();
    schedule.command("notifications:prune").daily_at("02:30");
    schedule.command("db:backup-scheduled").hourly();
}
