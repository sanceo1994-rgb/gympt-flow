import { supabase } from "@/integrations/supabase/client";

export const bookingTimeZone = "Asia/Seoul";
const dateInSeoul = new Intl.DateTimeFormat("en-CA", {
  timeZone: bookingTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function bookingWeekOf(date: Date) {
  const monday = new Date(`${dateInSeoul.format(date)}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

export async function loadMemberBookingWeeks(
  trainer: { id: string; user_id: string },
  rosterId: string,
  memberId: string,
  currentWeek: string,
) {
  const [profile, sessions] = await Promise.all([
    supabase.from("trainer_profiles").select("id").eq("user_id", trainer.user_id).maybeSingle(),
    supabase.from("pt_sessions").select("id,scheduled_at,duration_minutes")
      .eq("trainer_id", trainer.id).eq("roster_id", rosterId).eq("student_user_id", memberId)
      .gte("scheduled_at", `${currentWeek}T00:00:00+09:00`).neq("status", "cancelled")
      .order("scheduled_at"),
  ]);
  if (profile.error || sessions.error) throw profile.error ?? sessions.error;

  const weeks = new Set((sessions.data ?? []).map((session) =>
    bookingWeekOf(new Date(session.scheduled_at)),
  ));
  if (profile.data) {
    const { data: schedules, error } = await supabase.from("weekly_schedules")
      .select("id,week_start").eq("trainer_id", profile.data.id).gte("week_start", currentWeek)
      .not("request_sent_at", "is", null);
    if (error) throw error;
    if (schedules.length) {
      const { data: recipients, error: recipientError } = await supabase.from("schedule_request_recipients")
        .select("schedule_id").eq("student_user_id", memberId).in("schedule_id", schedules.map((s) => s.id));
      if (recipientError) throw recipientError;
      const requestedIds = new Set(recipients.map((row) => row.schedule_id));
      for (const schedule of schedules) {
        if (requestedIds.has(schedule.id)) {
          weeks.add(schedule.week_start);
        }
      }
    }
  }
  return { weeks: [...weeks].sort(), sessions: sessions.data ?? [] };
}
