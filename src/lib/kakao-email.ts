/**
 * When Kakao does not share an email, the Kakao bridge signs the member in
 * with an internal address (kakao_<id>@users.gympt.app). That address is only
 * a login handle and must never be shown to the member or used as a contact.
 */
export function isSyntheticKakaoEmail(email?: string | null) {
  return /@users\.gympt\.app$/i.test((email ?? "").trim());
}

/** The member's real Kakao email, or "" when Kakao did not share one. */
export function realKakaoEmail(email?: string | null) {
  const value = (email ?? "").trim();
  return value && !isSyntheticKakaoEmail(value) ? value : "";
}
