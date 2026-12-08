export const PINNED_TOP_TRAINER_ID = "0b8781ee-55af-489c-9737-a4b081f596f9";

export type RankableTrainer = {
  id: string;
  created_at: string;
  featured_rank?: number | null;
};

// Admin-assigned featured_rank always wins (lowest number first), since it's
// an explicit manual override; trainers without one fall back to the old
// pinned-id + most-recently-joined ordering, appended after the featured set.
export function rankTrainerRows<T extends RankableTrainer>(trainers: T[]): T[] {
  const featured = trainers
    .filter((trainer) => trainer.featured_rank != null)
    .sort((a, b) => (a.featured_rank ?? 0) - (b.featured_rank ?? 0));
  const featuredIds = new Set(featured.map((trainer) => trainer.id));
  const remaining = trainers.filter((trainer) => !featuredIds.has(trainer.id));

  const ordered = [...remaining].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
  const pinned = ordered.find((trainer) => trainer.id === PINNED_TOP_TRAINER_ID);
  const rest = ordered.filter((trainer) => trainer.id !== PINNED_TOP_TRAINER_ID);
  return [...featured, ...(pinned ? [pinned] : []), ...rest];
}

export function getTrainerRank<T extends RankableTrainer>(trainers: T[], trainerId?: string | null) {
  if (!trainerId) return null;
  const index = rankTrainerRows(trainers).findIndex((trainer) => trainer.id === trainerId);
  return index >= 0 && index < 3 ? ((index + 1) as 1 | 2 | 3) : null;
}
