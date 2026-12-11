import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyKakaoAccessToken } from "@/lib/kakao-token.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeKoreanMobileNumber } from "@/lib/phone";

// Bridges a Kakao access_token (obtained via the Kakao JS SDK — desktop app
// handoff or mobile app switch) into a real Supabase session. Supabase has no
// built-in Kakao id_token support, so we check with Kakao that the token was
// issued to our own app, upsert the matching auth user, and hand back a magic-link token_hash
// that the client exchanges via supabase.auth.verifyOtp without ever showing
// a password field.
export const kakaoBridgeLogin = createServerFn({ method: "POST" })
  .validator(z.object({ accessToken: z.string().min(1) }).parse)
  .handler(async ({ data }) => {
    const kakaoUser = await verifyKakaoAccessToken(data.accessToken, process.env.KAKAO_APP_ID);
    const { kakaoId, name, avatar } = kakaoUser;
    const email = kakaoUser.email ?? `kakao_${kakaoId}@users.gympt.app`;

    const metadata = {
      name,
      full_name: name,
      nickname: name,
      avatar_url: avatar || null,
      picture: avatar || null,
      kakao_id: kakaoId,
      provider: "kakao",
    };

    // generateLink with type "magiclink" creates the auth user automatically
    // when the email doesn't exist yet (and applies options.data as its
    // initial user_metadata), so no separate createUser/lookup step is needed.
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email,
      options: { data: metadata },
    });
    if (linkError || !linkData) {
      throw new Error(linkError?.message ?? "로그인 링크 생성에 실패했습니다.");
    }

    // For users who already existed, refresh their metadata with the latest
    // Kakao profile (generateLink only applies options.data on first create).
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(linkData.user.id, {
      user_metadata: metadata,
      app_metadata: { pickgympt_kakao_id: kakaoId },
    });
    if (updateError) throw new Error(updateError.message);

    return {
      email,
      tokenHash: linkData.properties.hashed_token,
    };
  });

export const confirmMatchingKakaoPhone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({
    accessToken: z.string().min(1).max(4096),
    phone: z.string().min(1).max(32),
    save: z.boolean(),
  }).parse)
  .handler(async ({ data, context }) => {
    const phone = normalizeKoreanMobileNumber(data.phone);
    if (!phone) return { matched: false };

    const { data: { user }, error: userError } = await context.supabase.auth.getUser();
    if (userError || !user) return { matched: false };

    const kakao = await verifyKakaoAccessToken(data.accessToken, process.env.KAKAO_APP_ID)
      .catch(() => null);
    if (!kakao || normalizeKoreanMobileNumber(kakao.phoneNumber) !== phone) {
      return { matched: false };
    }

    const isSameAccount = user.app_metadata.pickgympt_kakao_id === kakao.kakaoId ||
      user.identities?.some((identity) => identity.provider === "kakao" &&
        (identity.id === kakao.kakaoId || String(identity.identity_data?.sub) === kakao.kakaoId));
    if (!isSameAccount) return { matched: false };

    if (data.save) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
        phone,
        phone_confirm: true,
      });
      if (error) throw new Error("전화번호를 저장하지 못했어요. 이 번호로 가입한 계정이 있는지 확인해주세요.");
    }
    return { matched: true };
  });
