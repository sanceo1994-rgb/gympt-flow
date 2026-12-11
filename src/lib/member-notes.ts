import { supabase } from "@/integrations/supabase/client";

/**
 * Trainer-only notes about members (table member_notes). Until that migration is
 * applied the table is missing; callers then fall back to student_rosters.memo.
 */
const MISSING = new Set(["42P01", "PGRST205", "PGRST204"]);

const notesTable = () => supabase.from("member_notes" as never);

/** Returns roster id → note, or null when the table does not exist yet. */
export async function loadMemberNotes(trainerId: string): Promise<Map<string, string> | null> {
  const { data, error } = await notesTable().select("roster_id,note").eq("trainer_id", trainerId);
  if (error) return null;
  return new Map(
    ((data ?? []) as unknown as { roster_id: string; note: string }[]).map((row) => [
      row.roster_id,
      row.note,
    ]),
  );
}

/** Saves notes; an empty note removes the row. Returns false on failure. */
export async function saveMemberNotes(
  trainerId: string,
  notes: { rosterId: string; note: string }[],
): Promise<boolean> {
  const keep = notes.filter((item) => item.note.trim());
  const clear = notes.filter((item) => !item.note.trim()).map((item) => item.rosterId);
  if (keep.length) {
    const { error } = await notesTable().upsert(
      keep.map((item) => ({
        roster_id: item.rosterId,
        trainer_id: trainerId,
        note: item.note.trim().slice(0, 200),
        updated_at: new Date().toISOString(),
      })) as never,
      { onConflict: "roster_id" },
    );
    if (error) return false;
  }
  if (clear.length) {
    const { error } = await notesTable().delete().in("roster_id", clear);
    if (error && !MISSING.has(error.code)) return false;
  }
  return true;
}
