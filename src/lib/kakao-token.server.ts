type KakaoMeResponse = {
  id: number | string;
  kakao_account?: {
    email?: string;
    is_email_valid?: boolean;
    is_email_verified?: boolean;
    phone_number?: string;
    profile?: {
      nickname?: string;
      profile_image_url?: string;
    };
  };
};

export type VerifiedKakaoUser = {
  kakaoId: string;
  name: string;
  avatar: string;
  /** Only set when Kakao says the address is valid and verified. */
  email: string | null;
  phoneNumber: string | null;
};

// A Kakao access token is valid for whichever app issued it, so a working token
// alone does not prove the person signed in to PickGymPT: another app's operator
// could replay its users' tokens here. The token must come from our own app id.
// Without KAKAO_APP_ID this refuses every token, and the login page falls back to
// the normal Kakao OAuth redirect.
export async function verifyKakaoAccessToken(
  accessToken: string,
  expectedAppId: string | undefined,
  fetcher: typeof fetch = fetch,
): Promise<VerifiedKakaoUser> {
  const appId = expectedAppId?.trim();
  if (!appId) throw new Error("카카오 앱 ID 설정이 누락되었습니다.");

  const headers = { Authorization: `Bearer ${accessToken}` };

  const infoRes = await fetcher("https://kapi.kakao.com/v1/user/access_token_info", { headers });
  if (!infoRes.ok) throw new Error("카카오 토큰 검증에 실패했습니다.");
  const info = (await infoRes.json()) as { id?: number | string; app_id?: number | string };
  if (String(info.app_id) !== appId) throw new Error("카카오 토큰 검증에 실패했습니다.");

  const meRes = await fetcher("https://kapi.kakao.com/v2/user/me", { headers });
  if (!meRes.ok) throw new Error("카카오 토큰 검증에 실패했습니다.");
  const me = (await meRes.json()) as KakaoMeResponse;
  if (!me.id || String(me.id) !== String(info.id)) {
    throw new Error("카카오 토큰 검증에 실패했습니다.");
  }

  const account = me.kakao_account ?? {};
  const emailTrusted = account.is_email_valid === true && account.is_email_verified === true;
  return {
    kakaoId: String(me.id),
    name: account.profile?.nickname ?? "",
    avatar: account.profile?.profile_image_url ?? "",
    email: emailTrusted && account.email ? account.email : null,
    phoneNumber: typeof account.phone_number === "string" ? account.phone_number : null,
  };
}
