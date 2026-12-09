import { supabase } from "@/integrations/supabase/client";

export type ConsentKind = "terms" | "privacy" | "marketing";

/**
 * Version people agree to at signup: the newest one in src/legal/documents.ts.
 * Kept apart from it so that login does not load the full legal texts.
 */
export const CONSENT_VERSIONS: Record<ConsentKind, string> = {
  terms: "2026-12-17",
  privacy: "2026-12-17",
  marketing: "2026-12-17",
};

/** Consent records are append-only: the latest row per kind is the current state. */
export async function recordConsents(userId: string, agreed: Partial<Record<ConsentKind, boolean>>) {
  const rows = (Object.keys(agreed) as ConsentKind[]).map((kind) => ({
    user_id: userId,
    kind,
    version: CONSENT_VERSIONS[kind],
    agreed: agreed[kind],
  }));
  const { error } = await supabase.from("user_consents" as never).insert(rows as never);
  return error;
}
