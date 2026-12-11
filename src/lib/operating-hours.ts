import { supabase } from "@/integrations/supabase/client";

export type OperatingHours = { start: number; end: number };

const DAY_INDEXES = [0, 1, 2, 3, 4, 5, 6];
const ALL_HOURS = Array.from({ length: 24 }, (_, hour) => hour);

function localISODate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Weeks are filled with open and closed hours when they are created, which is
 * before the request goes out. Only hours that moved in or out of the operating
 * time change, so single times the trainer closed by hand stay closed. Weeks
 * whose request already went out keep their hours.
 */
export async function applyHoursToUnsentWeeks(
  profileId: string,
  from: OperatingHours,
  to: OperatingHours,
  defaultClosed: Set<string>,
) {
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const { data: weeks, error } = await supabase
    .from("weekly_schedules" as never)
    .select("id")
    .eq("trainer_id", profileId)
    .is("request_sent_at", null)
    .gte("week_start", localISODate(monday));
  if (error) throw error;
  const weekIds = ((weeks ?? []) as unknown as { id: string }[]).map((week) => week.id);
  if (!weekIds.length) return;

  const changes = ALL_HOURS.flatMap((hour) => {
    const wasOpen = hour >= from.start && hour < from.end;
    const isOpen = hour >= to.start && hour < to.end;
    if (wasOpen === isOpen) return [];
    const days = DAY_INDEXES.filter((day) => !isOpen || !defaultClosed.has(`${day}-${hour}`));
    return [{ hour, days, isOpen }];
  });
  const results = await Promise.all(
    changes.map(({ hour, days, isOpen }) =>
      supabase
        .from("time_slots" as never)
        .update({ is_closed: !isOpen } as never)
        .in("schedule_id", weekIds)
        .eq("hour", hour)
        .in("day_of_week", days),
    ),
  );
  const failed = results.find((result) => result.error);
  if (failed?.error) throw failed.error;
}

/** Saves the trainer's operating hours (shared by /booking and /schedule). */
export async function saveOperatingHours(
  profileId: string,
  from: OperatingHours,
  to: OperatingHours,
  defaultClosed: Set<string>,
) {
  if (to.start >= to.end) throw new Error("start_after_end");
  // Weeks first: if this fails the old hours are kept and saving again retries it.
  await applyHoursToUnsentWeeks(profileId, from, to, defaultClosed);
  const { error } = await supabase
    .from("trainer_profiles")
    .update({ booking_start_hour: to.start, booking_end_hour: to.end })
    .eq("id", profileId);
  if (error) throw error;
}
