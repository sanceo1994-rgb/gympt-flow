import { supabase } from "@/integrations/supabase/client";

export const MAX_SPECS = 20;
export const MAX_SPEC_LENGTH = 40;
export const MAX_INTRO_LENGTH = 2000;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export type TrainerPageValues = {
  avatar_url: string | null;
  intro: string | null;
  specs: string[];
};

/** Returns an error message, or null when the file can be used as a photo. */
export function photoError(file: File) {
  if (!file.type.startsWith("image/")) return "이미지 파일만 올릴 수 있어요.";
  if (file.size > MAX_PHOTO_BYTES) return "5MB 이하의 사진만 올릴 수 있어요.";
  return null;
}

export async function saveTrainerPage(
  userId: string,
  values: TrainerPageValues,
  photo: File | null,
): Promise<TrainerPageValues> {
  const next = { ...values };
  if (photo) {
    const ext = photo.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `${userId}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("avatars")
      .upload(path, photo, { cacheControl: "3600", contentType: photo.type });
    if (error) throw error;
    next.avatar_url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  }

  // .single() turns "no trainer row was updated" into an error.
  const { error } = await supabase
    .from("trainers")
    .update(next)
    .eq("user_id", userId)
    .select("id")
    .single();
  if (error) throw error;

  if (photo) {
    // Other screens read the picture from the account and the profile.
    const [account, profile] = await Promise.all([
      supabase.auth.updateUser({ data: { avatar_url: next.avatar_url } }),
      supabase.from("profiles").update({ avatar_url: next.avatar_url }).eq("id", userId),
    ]);
    const syncError = account.error ?? profile.error;
    if (syncError) console.error("[trainer-page] avatar sync failed", syncError.message);
  }
  return next;
}
