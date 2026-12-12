import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { ArrowUp, ChevronLeft, MessageCircle, Check, Mail, ArrowRight, Sparkles, X, Lock, Phone, UserRound, Building2, MapPin } from "lucide-react";
import loginPhoto from "@/assets/login-pullup.webp";
import trainerImg from "@/assets/role-trainer.png";
import studentImg from "@/assets/role-student.png";
import logo from "@/assets/pickgympt-logo.png";
import { supabase } from "@/integrations/supabase/client";
import { getBrowserStorage } from "@/integrations/supabase/auth-storage";
import { formatPhoneNumber } from "@/lib/phone";
import { needsDisplayNameRepair, pickDisplayName } from "@/lib/display-name";
import { trackEvent } from "@/lib/analytics";
import { kakaoSdkLogin } from "@/lib/kakao-sdk";
import { kakaoBridgeLogin, confirmMatchingKakaoPhone } from "@/lib/kakao-bridge.functions";
import { realKakaoEmail } from "@/lib/kakao-email";
import { requestPhoneOtp, verifyPhoneOtp, confirmUserPhone } from "@/lib/phone-otp.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { matchesKoreanSearch } from "@/lib/koreanSearch";
import { LegalLinks } from "@/components/LegalLinks";
import { CONSENT_VERSIONS, recordConsents } from "@/lib/consents";
import { REFERRAL, won } from "@/lib/referral";
import { TrainerPageForm } from "@/components/trainer-page/TrainerPageForm";
import type { TrainerPageValues } from "@/lib/trainer-page";



export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "로그인 — 픽짐피티 PickGymPT" }] }),
  component: Login,
});

type Step = "method" | "email" | "consent" | "role" | "confirm" | "page" | "done";
type Role = "trainer" | "student";
type GymOption = {
  id: string;
  name: string;
  address: string;
  sido: string | null;
  district: string | null;
  dong: string | null;
  popularity_rank: number | null;
};

const REFERRAL_STORAGE_KEY = "pickgympt-referral-code";
const REFERRAL_TTL_MS = 30 * 24 * 60 * 60 * 1000;

type StoredReferralCode = {
  code: string;
  expiresAt: number;
};

function readStoredReferralCode() {
  if (typeof window === "undefined") return "";
  try {
    const stored = JSON.parse(localStorage.getItem(REFERRAL_STORAGE_KEY) || "null") as StoredReferralCode | null;
    if (!stored?.code || stored.expiresAt <= Date.now()) {
      localStorage.removeItem(REFERRAL_STORAGE_KEY);
      return "";
    }
    return stored.code;
  } catch {
    return "";
  }
}

function persistReferralCode(code: string) {
  if (typeof window === "undefined" || !code.trim()) return;
  try {
    localStorage.setItem(
      REFERRAL_STORAGE_KEY,
      JSON.stringify({ code: code.trim().toUpperCase(), expiresAt: Date.now() + REFERRAL_TTL_MS }),
    );
  } catch {
    // Ignore storage failures in restricted browser contexts.
  }
}

const PALETTES: { id: string; label: string; from: string; to: string }[] = [
  { id: "pink", label: "픽짐 핑크", from: "#FF4E97", to: "#FF6FB1" },
  { id: "navy", label: "딥 네이비", from: "#0F172A", to: "#3B82F6" },
  { id: "forest", label: "포레스트", from: "#064E3B", to: "#10B981" },
  { id: "sunset", label: "선셋", from: "#F97316", to: "#E11D48" },
  { id: "violet", label: "바이올렛", from: "#6D28D9", to: "#C084FC" },
];

function clearLocalLoginState() {
  try {
    getBrowserStorage()?.removeItem("gympt-user");
    getBrowserStorage()?.removeItem("gympt-users");
    localStorage.removeItem("gympt-user");
    localStorage.removeItem("gympt-users");
    sessionStorage.removeItem("gympt-kakao-onboarding");
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
}

function Login() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("method");
  const [method, setMethod] = useState<"kakao" | "email">("kakao");
  const [agree, setAgree] = useState({ tos: false, priv: false, age: false, marketing: false });
  const [role, setRole] = useState<Role | null>(null);
  const [profile, setProfile] = useState({ name: "", email: "", phone: "", avatar: "" });
  const [emailPw, setEmailPw] = useState({ email: "", password: "", confirm: "" });
  const [inviteCode, setInviteCode] = useState("");
  const [inviteStatus, setInviteStatus] = useState<{
    state: "idle" | "checking" | "valid" | "invalid";
    message: string;
  }>({ state: "idle", message: "" });
  // Trainer mini-hompy customization
  const [palette, setPalette] = useState<string>("pink");
  const [trainerGym, setTrainerGym] = useState("");
  const [trainerGymId, setTrainerGymId] = useState<string | null>(null);
  const [gymOptions, setGymOptions] = useState<GymOption[]>([]);
  // Set once a trainer's account exists, so the optional "page" step can save to it.
  const [newTrainer, setNewTrainer] = useState<{
    userId: string;
    initial: TrainerPageValues;
  } | null>(null);
  const [welcome, setWelcome] = useState<string | null>(null);
  const [emailMode, setEmailMode] = useState<"login" | "signup" | "kakao" | null>(null);
  // The email Kakao shared (never the internal kakao_…@users.gympt.app
  // handle). When present it is shown read-only: it is the Kakao account's
  // email, not something the member logs in with here.
  const [kakaoEmail, setKakaoEmail] = useState("");
  const [emailErr, setEmailErr] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const fromLink = params.get("ref") ?? params.get("invite");
    const referral = fromLink ?? readStoredReferralCode();
    if (referral) {
      const normalized = referral.toUpperCase();
      setInviteCode(normalized);
      persistReferralCode(normalized);
      // Invites are trainer-to-trainer: skip asking, and show it as applied.
      if (fromLink) {
        setRole("trainer");
        void validateInviteCode(normalized);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [resetErr, setResetErr] = useState<string | null>(null);
  // Kakao often doesn't share a real email, so the bridge falls back to a
  // synthetic one — without this check, a returning member who previously
  // signed up by email would silently get a second, disconnected account.
  const [phoneDuplicate, setPhoneDuplicate] = useState(false);
  const [verifiedPhone, setVerifiedPhone] = useState<{ phone: string; source: "kakao" | "sms" } | null>(null);
  const quickKakaoToken = useRef<string | null>(null);

  const allOk = agree.tos && agree.priv && agree.age;
  const phoneVerified =
    verifiedPhone !== null && verifiedPhone.phone.replace(/\D/g, "") === profile.phone.replace(/\D/g, "");
  const verifiedByKakao = phoneVerified && verifiedPhone?.source === "kakao";
  const checkKakaoPhone = async (phone: string, save = false) => {
    const { data } = await supabase.auth.getSession();
    const accessToken = quickKakaoToken.current ?? data.session?.provider_token;
    if (!accessToken) return false;
    const result = await confirmMatchingKakaoPhone({ data: { accessToken, phone, save } });
    return result.matched;
  };
  const phoneCheck = method === "kakao" ? checkKakaoPhone : undefined;
  const onPhoneVerified = (source: "kakao" | "sms") => setVerifiedPhone({ phone: profile.phone, source });
  const desktopPhoneOtp = usePhoneOtp(profile.phone, phoneVerified, onPhoneVerified, phoneCheck, verifiedByKakao);
  const toggleAll = (v: boolean) => setAgree({ tos: v, priv: v, age: v, marketing: v });

  const updateInviteCode = (value: string) => {
    const normalized = value.toUpperCase().trim();
    setInviteCode(normalized);
    setInviteStatus({ state: "idle", message: "" });
    if (normalized) persistReferralCode(normalized);
  };

  const validateInviteCode = async (value?: string) => {
    const code = (value ?? inviteCode).trim();
    if (!code) {
      setInviteStatus({ state: "invalid", message: "추천코드를 입력해주세요." });
      return;
    }
    setInviteStatus({ state: "checking", message: "추천코드를 확인하고 있어요." });
    const { data: userResult } = await supabase.auth.getUser();
    const { data, error } = await supabase.rpc(
      "validate_referral_code" as never,
      { p_code: code, p_referred_user_id: userResult.user?.id ?? null } as never,
    );
    const result = Array.isArray(data) ? (data[0] as { valid?: boolean; reason?: string; masked_referrer_name?: string | null } | undefined) : null;
    if (error || !result?.valid) {
      const reason = result?.reason;
      const message =
        reason === "self_referral"
          ? "본인 추천코드는 사용할 수 없어요."
          : reason === "already_applied"
            ? "이미 추천코드가 적용된 계정이에요."
            : reason === "same_identity"
              ? "동일 이메일/전화번호 계정에는 추천을 적용할 수 없어요."
              : "유효하지 않은 추천코드예요.";
      setInviteStatus({ state: "invalid", message });
      return;
    }
    persistReferralCode(code);
    setInviteStatus({
      state: "valid",
      message: `${result.masked_referrer_name ?? "트레이너"}님의 초대 코드가 적용됐어요. 가입하면 ${won(REFERRAL.signupGift)} 크레딧을 받아요.`,
    });
  };

  useEffect(() => {
    const pending = sessionStorage.getItem("gympt-kakao-onboarding");
    if (!pending) return;
    try {
      const kakaoProfile = JSON.parse(pending) as typeof profile;
      const shared = realKakaoEmail(kakaoProfile.email);
      setMethod("kakao");
      setKakaoEmail(shared);
      setProfile({ ...kakaoProfile, email: shared });
      setStep("consent");
    } catch {
      setEmailErr("카카오 프로필을 불러오지 못했습니다. 다시 로그인해주세요.");
    } finally {
      sessionStorage.removeItem("gympt-kakao-onboarding");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadGyms() {
      const pageSize = 1000;
      const all: GymOption[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from("gyms" as never)
          .select("id,name,address,sido,district,dong,popularity_rank")
          .order("popularity_rank", { ascending: true, nullsFirst: false })
          .order("sido", { ascending: true })
          .order("district", { ascending: true })
          .order("name", { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) break;
        const rows = ((data ?? []) as unknown as GymOption[]);
        all.push(...rows);
        if (rows.length < pageSize) break;
      }
      if (!cancelled) setGymOptions(all);
    }
    void loadGyms();
    return () => {
      cancelled = true;
    };
  }, []);

  // Only relevant for the Kakao signup path — email signup already has its
  // own "existing account → login" branch in submitEmail().
  useEffect(() => {
    if (method !== "kakao") {
      setPhoneDuplicate(false);
      return;
    }
    const digits = profile.phone.replace(/\D/g, "");
    if (digits.length !== 11) {
      setPhoneDuplicate(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void supabase
        .rpc("phone_exists" as never, { check_phone: profile.phone } as never)
        .then(({ data }) => {
          if (!cancelled) setPhoneDuplicate(Boolean(data));
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [method, profile.phone]);

  // After a Kakao SDK login establishes a Supabase session in-page (no
  // redirect happened), branch the same way /auth/callback does: existing
  // members skip straight to /profile, new members continue onboarding.
  const completeKakaoSdkSession = async () => {
    const { data: userResult, error: userError } = await supabase.auth.getUser();
    const kakaoUser = userResult.user;
    if (userError || !kakaoUser) throw new Error("카카오 로그인 세션을 확인하지 못했습니다.");

    const [{ data: roles }, { data: trainer }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", kakaoUser.id).limit(1),
      supabase.from("trainers").select("id").eq("user_id", kakaoUser.id).maybeSingle(),
    ]);

    if (trainer || (roles ?? []).length > 0) {
      trackEvent("Authentication Completed", {
        method: "kakao",
        flow: "login",
        role: trainer ? "trainer" : (roles?.[0]?.role ?? "unknown"),
      });
      setEmailBusy(false);
      setWelcome(
        pickDisplayName(kakaoUser.user_metadata?.name, kakaoUser.user_metadata?.full_name) ?? "회원",
      );
      setTimeout(() => {
        setWelcome(null);
        navigate({ to: "/profile" });
      }, 800);
      return;
    }

    const metadata = kakaoUser.user_metadata ?? {};
    const shared = realKakaoEmail(kakaoUser.email);
    setMethod("kakao");
    setKakaoEmail(shared);
    setProfile({
      name: pickDisplayName(metadata.name, metadata.full_name, metadata.nickname) ?? "",
      email: shared,
      phone: "",
      avatar: metadata.avatar_url || metadata.picture || "",
    });
    setEmailBusy(false);
    setStep("consent");
  };

  const startMethod = async (m: "kakao" | "email", kakaoMode: "quick" | "account" = "quick") => {
    quickKakaoToken.current = null;
    setVerifiedPhone(null);
    setMethod(m);
    setEmailErr(null);
    if (m === "email") {
      setEmailMode(null);
      setStep("email");
      return;
    }

    setEmailBusy(true);
    clearLocalLoginState();
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);

    // Quick mode uses the Kakao JS SDK first. On PC this can hand off to a
    // running KakaoTalk desktop app; if the handoff is unavailable, we fall
    // back to the normal web OAuth page. Account mode skips the SDK and forces
    // Kakao to ask which account to use, which is safer on shared PCs.
    if (kakaoMode === "quick") {
      try {
        const accessToken = await kakaoSdkLogin();
        const { email, tokenHash } = await kakaoBridgeLogin({ data: { accessToken } });
        const { error: otpError } = await supabase.auth.verifyOtp({
          email,
          token_hash: tokenHash,
          type: "magiclink",
        });
        if (otpError) throw otpError;
        quickKakaoToken.current = accessToken;
        await completeKakaoSdkSession();
        return;
      } catch (sdkError) {
        quickKakaoToken.current = null;
        console.warn("Kakao SDK login failed; falling back to OAuth redirect.", sdkError);
        if (localStorage.getItem("gympt-kakao-debug") === "1") {
          setEmailBusy(false);
          setEmailErr(
            `[debug] Kakao bridge failed: ${sdkError instanceof Error ? sdkError.message : String(sdkError)}`,
          );
          return;
        }
      }
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "kakao",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { prompt: "login" },
      },
    });
    if (error) {
      setEmailBusy(false);
      setEmailErr(error.message);
    }
  };

  // 이메일만 받아 기존 회원이면 비밀번호 입력으로, 처음이면 가입 절차로 보낸다.
  const submitEmailAddress = async () => {
    const email = emailPw.email.trim();
    setEmailErr(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailErr("이메일 주소를 확인해주세요");
      return;
    }
    setEmailBusy(true);
    // email_login_method also recognises Kakao members (by Kakao email or the
    // contact email they typed at signup), who have no password here.
    let loginMethod: string | null = null;
    const { data: methodData, error: methodError } = await supabase.rpc(
      "email_login_method" as never,
      { check_email: email } as never,
    );
    if (!methodError) {
      loginMethod = (methodData as unknown as string | null) ?? null;
    } else if (methodError.code === "PGRST202" || methodError.code === "42883") {
      const { data: exists, error } = await supabase.rpc("email_exists", { check_email: email });
      if (error) {
        setEmailBusy(false);
        setEmailErr("확인하지 못했어요. 잠시 후 다시 시도해주세요.");
        return;
      }
      loginMethod = exists ? "password" : null;
    } else {
      setEmailBusy(false);
      setEmailErr("확인하지 못했어요. 잠시 후 다시 시도해주세요.");
      return;
    }
    setEmailBusy(false);
    setEmailPw({ email, password: "", confirm: "" });
    if (loginMethod === "kakao") {
      setEmailMode("kakao");
      return;
    }
    if (loginMethod) {
      setEmailMode("login");
      return;
    }
    setEmailMode("signup");
    setProfile({ name: "", email, phone: "", avatar: "" });
    setStep("consent");
  };

  const submitPassword = async () => {
    setEmailErr(null);
    if (!emailPw.password) {
      setEmailErr("비밀번호를 입력해주세요");
      return;
    }
    setEmailBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailPw.email,
        password: emailPw.password,
      });
      if (error) {
        setEmailErr(
          error.code === "invalid_credentials"
            ? "비밀번호가 올바르지 않습니다"
            : error.code === "email_not_confirmed"
              ? "메일함에서 이메일 인증을 먼저 완료해주세요"
              : "로그인하지 못했어요. 잠시 후 다시 시도해주세요.",
        );
        return;
      }

      if (data.user) {
        const [trainerResult, profileResult] = await Promise.all([
          supabase.from("trainers").select("name").eq("user_id", data.user.id).maybeSingle(),
          supabase.from("profiles").select("display_name").eq("id", data.user.id).maybeSingle(),
        ]);
        const metadataName = data.user.user_metadata?.name;
        const metadataFullName = data.user.user_metadata?.full_name;
        const trainerName = trainerResult.data?.name;
        const profileName = profileResult.data?.display_name;
        const displayName =
          pickDisplayName(
            trainerName,
            profileName,
            metadataName,
            metadataFullName,
            data.user.email?.split("@")[0],
          ) ?? "회원";

        const hasRepairableValue = [trainerName, profileName, metadataName, metadataFullName].some(
          (value) => needsDisplayNameRepair(value, displayName),
        );
        if (hasRepairableValue) {
          await Promise.allSettled([
            supabase.auth.updateUser({ data: { name: displayName, full_name: displayName } }),
            supabase.from("trainers").update({ name: displayName }).eq("user_id", data.user.id),
            supabase.from("profiles").update({ display_name: displayName }).eq("id", data.user.id),
          ]);
        }
        try {
          getBrowserStorage()?.removeItem("gympt-user");
          getBrowserStorage()?.removeItem("gympt-users");
          localStorage.removeItem("gympt-user");
          localStorage.removeItem("gympt-users");
          window.dispatchEvent(new Event("gympt-auth"));
        } catch {}
        setWelcome(`${displayName} 로그인`);
        trackEvent("Authentication Completed", {
          method: "email",
          flow: "login",
          role: data.user.user_metadata?.role ?? "unknown",
        });
        setTimeout(() => {
          setWelcome(null);
          navigate({ to: "/profile" });
        }, 800);
        return;
      }
    } finally {
      setEmailBusy(false);
    }
  };

  const submitPasswordReset = async () => {
    setResetErr(null);
    if (!resetEmail) {
      setResetErr("이메일을 입력해주세요");
      return;
    }
    setResetBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        setResetErr("재설정 메일 발송에 실패했습니다. 잠시 후 다시 시도해주세요.");
        return;
      }
      setResetSent(true);
      trackEvent("Password Reset Requested", {});
    } finally {
      setResetBusy(false);
    }
  };

  const afterConsent = () => {
    setStep("role");
  };

  const completeSignup = async () => {
    if (!role || !phoneVerified) return;
    setEmailErr(null);
    setEmailBusy(true);

    if (method === "email") {
      const selectedPalette = PALETTES.find((item) => item.id === palette) ?? PALETTES[0];
      const normalizedPhone = formatPhoneNumber(profile.phone);
      const { data: signUpData, error } = await supabase.auth.signUp({
        email: profile.email,
        password: emailPw.password,
        options: {
          emailRedirectTo: `${window.location.origin}/profile`,
          data: {
            name: profile.name,
            phone: normalizedPhone,
            role,
            invite_code: inviteCode.trim() || null,
            // Saved by the record_signup_consents() trigger.
            consents: Object.fromEntries(
              Object.entries(CONSENT_VERSIONS).map(([kind, version]) => [
                kind,
                { version, agreed: kind === "marketing" ? agree.marketing : true },
              ]),
            ),
            avatar_url: profile.avatar || null,
            gym: role === "trainer" ? trainerGym : null,
            gym_id: role === "trainer" ? trainerGymId : null,
            theme_from: selectedPalette.from,
            theme_to: selectedPalette.to,
          },
        },
      });

      if (!error && signUpData.user) {
        if (inviteCode.trim()) {
          await supabase
            .rpc(
              "claim_trainer_referral_code" as never,
              { p_code: inviteCode.trim(), p_referred_user_id: signUpData.user.id } as never,
            )
            .then(({ error: referralError }) => {
              if (referralError) console.warn("[referral] claim failed:", referralError.message);
            });
        }
        // Best-effort: account creation already succeeded, so a failure here
        // (e.g. OTP verification window expired) shouldn't block signup — but
        // it must not be swallowed silently, or "phone never lands in
        // auth.users" becomes undiagnosable.
        await confirmUserPhone({ data: { userId: signUpData.user.id, phone: normalizedPhone } }).catch((e) =>
          console.error("[phone] confirmUserPhone failed (email signup):", e instanceof Error ? e.message : e),
        );
      }

      if (error) {
        setEmailBusy(false);
        setEmailErr(error.message);
        setStep("confirm");
        return;
      }
    } else {
      const selectedPalette = PALETTES.find((item) => item.id === palette) ?? PALETTES[0];
      const { data: userResult, error: userError } = await supabase.auth.getUser();
      const kakaoUser = userResult.user;
      if (userError || !kakaoUser) {
        setEmailBusy(false);
        setEmailErr("카카오 로그인 세션이 만료되었습니다. 다시 로그인해주세요.");
        setStep("method");
        return;
      }

      const normalizedPhone = formatPhoneNumber(profile.phone);
      if (verifiedByKakao) {
        try {
          if (!await checkKakaoPhone(normalizedPhone, true)) {
            throw new Error("카카오 전화번호를 다시 확인할 수 없어요. 번호 확인을 다시 눌러주세요.");
          }
        } catch (error) {
          setVerifiedPhone(null);
          setEmailBusy(false);
          setEmailErr(error instanceof Error ? error.message : "전화번호를 다시 확인해주세요.");
          return;
        }
      }
      const { error: metadataError } = await supabase.auth.updateUser({
        data: {
          name: profile.name,
          full_name: profile.name,
          phone: normalizedPhone,
          role,
          invite_code: inviteCode.trim() || null,
          avatar_url: profile.avatar || null,
          gym: role === "trainer" ? trainerGym : null,
          gym_id: role === "trainer" ? trainerGymId : null,
          theme_from: selectedPalette.from,
          theme_to: selectedPalette.to,
        },
      });
      if (metadataError) {
        setEmailBusy(false);
        setEmailErr(metadataError.message);
        setStep("confirm");
        return;
      }
      if (!verifiedByKakao) {
        await confirmUserPhone({ data: { userId: kakaoUser.id, phone: normalizedPhone } }).catch((e) =>
          console.error("[phone] confirmUserPhone failed (kakao signup):", e instanceof Error ? e.message : e),
        );
      }

      const writes: PromiseLike<{ error: { message: string } | null }>[] = [
        supabase.from("profiles").upsert({
          id: kakaoUser.id,
          display_name: profile.name,
          email: profile.email || kakaoUser.email || null,
          avatar_url: profile.avatar || null,
        }),
        supabase.from("user_roles").upsert(
          { user_id: kakaoUser.id, role },
          { onConflict: "user_id,role", ignoreDuplicates: true },
        ),
      ];
      if (role === "trainer") {
        writes.push(
          supabase.from("trainers").upsert(
            {
              user_id: kakaoUser.id,
              name: profile.name,
              gym: trainerGym || null,
              gym_id: trainerGymId,
              avatar_url: profile.avatar || null,
              theme_from: selectedPalette.from,
              theme_to: selectedPalette.to,
            },
            { onConflict: "user_id" },
          ),
        );
      }
      const writeResults = await Promise.all(writes);
      const writeError = writeResults.find((result) => result.error)?.error;
      if (writeError) {
        setEmailBusy(false);
        setEmailErr(writeError.message);
        setStep("confirm");
        return;
      }
      const consentError = await recordConsents(kakaoUser.id, {
        terms: true,
        privacy: true,
        marketing: agree.marketing,
      });
      if (consentError) console.error("[consent] save failed:", consentError.message);
      if (inviteCode.trim()) {
        await supabase
          .rpc(
            "claim_trainer_referral_code" as never,
            { p_code: inviteCode.trim(), p_referred_user_id: kakaoUser.id } as never,
          )
          .then(({ error: referralError }) => {
            if (referralError) console.warn("[referral] claim failed:", referralError.message);
          });
      }
    }

    // No session means the account still has to be confirmed by email, so there
    // is nothing to save the trainer page to yet.
    const { data: sessionResult } = await supabase.auth.getSession();
    const newUser = sessionResult.session?.user;
    const { data: trainerRow } =
      role === "trainer" && newUser
        ? await supabase
            .from("trainers")
            .select("avatar_url,intro,specs")
            .eq("user_id", newUser.id)
            .maybeSingle()
        : { data: null };

    setEmailBusy(false);
    trackEvent("Authentication Completed", {
      method,
      flow: "signup",
      role,
    });
    if (newUser && trainerRow) {
      setNewTrainer({ userId: newUser.id, initial: trainerRow });
      setStep("page");
      window.scrollTo({ top: 0 });
      return;
    }
    finishSignup();
  };

  const finishSignup = () => {
    setWelcome(profile.name || "회원");
    setTimeout(() => {
      setWelcome(null);
      navigate({ to: "/profile" });
    }, 1800);
  };


  return (
    <div className="min-h-screen bg-surface grid lg:grid-cols-2">
      {/* LEFT — photo, kept at screen height while the long signup steps scroll */}
      <div className="hidden lg:block bg-ink text-white">
        <div className="sticky top-0 h-screen overflow-hidden p-10">
        <img src={loginPhoto} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_12%]" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/25" />
        <div className="relative flex flex-col h-full">
          <Link to="/" className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-primary grid place-items-center text-white font-black">G</div>
            <span className="font-extrabold tracking-tight">픽짐피티 PickGymPT</span>
          </Link>

          <div className="mt-auto">
            <h1 className="text-[40px] font-black leading-[1.05]">
              운동은 선생님이,<br /><span className="grad-pink-text">일정은 픽짐피티가.</span>
            </h1>
            <p className="mt-4 text-white/70 max-w-md">
              매주 카톡으로 시간 묻지 마세요. 학생은 원하는 시간을 고르고, AI가 최적 시간표를 만들어드려요.
            </p>
            <div className="mt-6 flex gap-6 text-[13px] text-white/60">
              <span><b className="text-white">1,200+</b> 트레이너</span>
              <span><b className="text-white">12,000+</b> 학생</span>
              <span><b className="text-white">92%</b> 1순위 매칭</span>
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* RIGHT — stepped flow */}
      <main className="bg-white flex flex-col px-6 sm:px-10 pt-8 pb-10 lg:pt-14 relative">
        <Link to="/" className="lg:hidden flex items-center mb-4 self-start">
          <img src={logo} alt="픽짐피티" className="h-[66px] w-auto max-w-full object-contain" />
        </Link>
        {step !== "method" && step !== "page" && step !== "done" && (
          <button
            onClick={() => {
              setEmailErr(null);
              // 비밀번호 입력 중이면 이메일 입력으로 먼저 돌아간다.
              if (step === "email" && (emailMode === "login" || emailMode === "kakao")) {
                setEmailMode(null);
                return;
              }
              if (step === "consent") setEmailMode(null);
              setStep(
                step === "email" ? "method" :
                step === "consent" ? (method === "email" ? "email" : "method") :
                step === "role" ? "consent" : "role"
              );
            }}
            className="self-start h-9 px-2.5 rounded-full inline-flex items-center gap-1 text-[12px] font-bold text-ink-soft hover:bg-muted"
          >
            <ChevronLeft className="h-4 w-4" /> 이전
          </button>
        )}

        <div className="flex-1 flex flex-col justify-center max-w-md w-full mx-auto">
          {step !== "method" && <Stepper step={step} isTrainer={role === "trainer"} />}

            {step === "method" && (
              <div className="mt-6">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">로그인 / 회원가입</p>
                <h2 className="mt-3 text-[24px] font-black leading-tight">3초 만에 시작하기</h2>
                <p className="mt-2 text-[13px] text-ink-soft">처음이세요? 가입과 동시에 시작돼요. 이미 계정이 있으면 같은 입력으로 바로 로그인.</p>
                {inviteStatus.state === "valid" && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[12.5px] font-bold text-emerald-800">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={3.5} />
                    <span>{inviteStatus.message}</span>
                  </div>
                )}

                <button
                  onClick={() => startMethod("kakao", "quick")}
                  disabled={emailBusy}
                  className="mt-6 h-14 w-full rounded-2xl bg-[#FEE500] text-[#191600] text-[15px] font-extrabold inline-flex items-center justify-center gap-2 hover:brightness-95 disabled:cursor-wait disabled:opacity-60"
                >
                  <MessageCircle className="h-4 w-4 fill-[#191600]" />
                  {emailBusy ? "\uCE74\uCE74\uC624\uB85C \uC774\uB3D9 \uC911..." : "\uCE74\uCE74\uC624\uD1A1 \uB85C\uADF8\uC778\uD558\uAE30"}
                </button>

                {emailErr && <p className="mt-3 text-[12px] font-bold text-destructive">{emailErr}</p>}

                <div className="mt-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-[11px] font-bold text-ink-soft">또는</span>
                  <div className="h-px flex-1 bg-border" />
                </div>

                <button
                  onClick={() => startMethod("email")}
                  className="mt-5 h-12 w-full rounded-2xl bg-white border border-border-strong text-ink text-[13.5px] font-bold inline-flex items-center justify-center gap-2 hover:bg-muted"
                >
                  <Mail className="h-4 w-4" /> 이메일로 계속하기
                </button>

                <p className="mt-6 text-[11.5px] text-ink-soft">카카오로 시작하면 이름·프로필·이메일을 자동으로 불러옵니다.</p>
              </div>
            )}

            {step === "email" && (
              <div className="mt-6">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">이메일로 계속하기</p>
                <h2 className="mt-3 text-[24px] font-black leading-tight">
                  {emailMode === "login" ? "다시 만나서 반가워요!" : emailMode === "kakao" ? "카카오로 가입한 계정이에요" : "이메일을 입력해주세요"}
                </h2>
                <p className="mt-2 text-[13px] text-ink-soft">
                  {emailMode === "kakao" ? (
                    <>이 이메일은 카카오로 가입한 계정에 연결돼 있어요. <b className="text-ink">카카오톡으로 로그인</b>하면 기존 계정 그대로 이어져요.</>
                  ) : emailMode === "login" ? (
                    <>비밀번호를 입력하면 바로 로그인돼요.</>
                  ) : (
                    <>
                      <b className="text-ink">기존 회원은 로그인</b>, <b className="text-ink">처음이라면 가입</b>으로 이어져요.
                    </>
                  )}
                </p>

                {emailMode === "kakao" ? (
                  <div className="mt-5 grid gap-3">
                    <div className="flex h-12 items-center gap-2.5 rounded-xl border border-border bg-surface-muted pl-3.5 pr-1.5">
                      <Mail className="h-4 w-4 shrink-0 text-ink-soft" />
                      <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-ink">{emailPw.email}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEmailMode(null);
                          setEmailErr(null);
                        }}
                        className="h-9 shrink-0 rounded-lg px-3 text-[12px] font-bold text-primary hover:bg-primary/10"
                      >
                        변경
                      </button>
                    </div>
                    {emailErr && <p className="text-[12px] font-bold text-destructive">{emailErr}</p>}
                    <button
                      type="button"
                      onClick={() => startMethod("kakao", "quick")}
                      disabled={emailBusy}
                      className="mt-3 h-14 w-full rounded-2xl bg-[#FEE500] text-[#191600] text-[15px] font-extrabold inline-flex items-center justify-center gap-2 hover:brightness-95 disabled:cursor-wait disabled:opacity-60"
                    >
                      <MessageCircle className="h-4 w-4 fill-[#191600]" />
                      {emailBusy ? "카카오로 이동 중..." : "카카오톡으로 로그인"}
                    </button>
                  </div>
                ) : (
                <form
                  className="mt-5 grid gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (emailBusy) return;
                    void (emailMode === "login" ? submitPassword() : submitEmailAddress());
                  }}
                >
                  {emailMode === "login" ? (
                    <>
                      <div className="flex h-12 items-center gap-2.5 rounded-xl border border-border bg-surface-muted pl-3.5 pr-1.5">
                        <Mail className="h-4 w-4 shrink-0 text-ink-soft" />
                        <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-ink">
                          {emailPw.email}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEmailMode(null);
                            setEmailErr(null);
                          }}
                          className="h-9 shrink-0 rounded-lg px-3 text-[12px] font-bold text-primary hover:bg-primary/10"
                        >
                          변경
                        </button>
                      </div>
                      <Field
                        key="password"
                        label="비밀번호"
                        type="password"
                        autoFocus
                        autoComplete="current-password"
                        value={emailPw.password}
                        onChange={(v) => { setEmailPw((p) => ({ ...p, password: v })); setEmailErr(null); }}
                        placeholder="비밀번호를 입력해주세요"
                      />
                    </>
                  ) : (
                    <Field
                      key="email"
                      label="이메일"
                      type="email"
                      autoFocus
                      autoComplete="username"
                      value={emailPw.email}
                      onChange={(v) => { setEmailPw((p) => ({ ...p, email: v })); setEmailErr(null); }}
                      placeholder="you@example.com"
                    />
                  )}

                  {emailErr && <p className="text-[12px] font-bold text-destructive">{emailErr}</p>}

                  <button
                    type="submit"
                    disabled={emailBusy || !(emailMode === "login" ? emailPw.password : emailPw.email)}
                    className="mt-3 h-12 w-full rounded-2xl bg-primary text-white text-[14px] font-extrabold disabled:opacity-40 inline-flex items-center justify-center gap-2 shadow-pop"
                  >
                    {emailBusy ? "확인 중..." : emailMode === "login" ? "로그인" : "계속하기"}
                    {!emailBusy && <ArrowRight className="h-4 w-4" />}
                  </button>
                </form>
                )}

                {emailMode === "login" && (
                <p className="mt-4 text-center text-[11.5px] text-ink-soft">
                  비밀번호를 잊으셨나요?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(emailPw.email);
                      setResetErr(null);
                      setResetSent(false);
                      setResetOpen(true);
                    }}
                    className="text-primary font-bold hover:underline"
                  >
                    재설정
                  </button>
                  <br />
                  카카오로 가입하셨다면 이전 화면에서 카카오톡 로그인을 눌러주세요.
                </p>
                )}
              </div>
            )}

            {step === "consent" && (
              <div className="mt-6">
                {method === "email" && (
                  <p className="mb-4 rounded-xl bg-primary/[0.06] px-3.5 py-3 text-[13px] leading-snug text-ink">
                    처음 오셨네요! <b className="break-all text-primary">{profile.email}</b>로 가입을 시작할게요.
                    비밀번호는 마지막 단계에서 정해요.
                  </p>
                )}
                <h2 className="text-[22px] font-black leading-tight">잠깐, 약관에 동의해주세요</h2>
                <p className="mt-2 text-[13px] text-ink-soft">가입을 위해 필수 약관에 동의가 필요해요.</p>

                <div className="mt-5 rounded-2xl border border-border bg-surface-muted p-4">
                  <CheckRow bold label="전체 동의 (선택 항목 포함)" checked={allOk && agree.marketing} onChange={() => toggleAll(!(allOk && agree.marketing))} />
                  <div className="mt-3 grid gap-2 pl-1">
                    <CheckRow label="(필수) 만 14세 이상입니다" checked={agree.age} onChange={() => setAgree((a) => ({ ...a, age: !a.age }))} />
                    <CheckRow label="(필수) 이용약관 동의" checked={agree.tos} onChange={() => setAgree((a) => ({ ...a, tos: !a.tos }))} link="/terms" />
                    <CheckRow label="(필수) 개인정보 수집·이용 동의" checked={agree.priv} onChange={() => setAgree((a) => ({ ...a, priv: !a.priv }))} link="/privacy" />
                    <CheckRow label="(선택) 마케팅 정보 수신 동의" checked={agree.marketing} onChange={() => setAgree((a) => ({ ...a, marketing: !a.marketing }))} link="/marketing" />
                  </div>
                </div>

                <button
                  onClick={afterConsent}
                  disabled={!allOk}
                  className="mt-6 h-12 w-full rounded-2xl bg-ink text-white text-[14px] font-extrabold disabled:opacity-40 inline-flex items-center justify-center gap-2"
                >
                  동의하고 계속하기 <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {step === "role" && (
              <div className="mt-6">
                <h2 className="text-[22px] font-black leading-tight">어떤 역할로 시작할까요?</h2>
                <p className="mt-2 text-[13px] text-ink-soft">나중에 언제든 바꿀 수 있어요.</p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <RoleCard title="트레이너" sub="회원 일정 자동 조율" img={trainerImg} active={role === "trainer"} onClick={() => setRole("trainer")} />
                  <RoleCard title="회원" sub="원하는 시간 선택" img={studentImg} active={role === "student"} onClick={() => setRole("student")} />

                </div>

                <button
                  onClick={() => setStep("confirm")}
                  disabled={!role}
                  className="mt-6 h-12 w-full rounded-2xl bg-ink text-white text-[14px] font-extrabold disabled:opacity-40 inline-flex items-center justify-center gap-2"
                >
                  다음 <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {step === "confirm" && (
              <div className="mt-6">
                <MobileSignupConfirm
                  method={method}
                  kakaoEmail={kakaoEmail}
                  profile={profile}
                  setProfile={setProfile}
                  emailPw={emailPw}
                  setEmailPw={setEmailPw}
                  emailBusy={emailBusy}
                  onComplete={completeSignup}
                  phoneVerified={phoneVerified}
                  onPhoneVerified={onPhoneVerified}
                  checkKakaoPhone={phoneCheck}
                  verifiedByKakao={verifiedByKakao}
                  isTrainer={role === "trainer"}
                  gymName={trainerGym}
                  onGymChange={(name, gymId) => {
                    setTrainerGym(name);
                    setTrainerGymId(gymId ?? null);
                  }}
                  gyms={gymOptions}
                />
                <div className="hidden sm:block">
                <h2 className="text-[22px] font-black leading-tight">가입 정보를 확인해주세요</h2>
                <p className="mt-2 text-[13px] text-ink-soft">
                  {method === "kakao" ? "카카오에서 받아온 정보예요. 필요하면 수정할 수 있어요." : "기본 정보를 입력해주세요."}
                </p>

                {method === "kakao" && profile.avatar ? (
                  <div className="mt-5 flex items-center gap-3 rounded-[22px] border border-border bg-surface-muted p-3">
                    <img
                      src={profile.avatar}
                      alt=""
                      className="h-14 w-14 rounded-2xl bg-muted object-cover ring-2 ring-border"
                    />
                    <div className="min-w-0">
                      <p className="text-[12px] font-black text-ink">카카오 프로필 사진을 가져왔어요</p>
                      <p className="mt-1 text-[11.5px] font-semibold leading-snug text-ink-soft">
                        이 사진이 프로필에 표시돼요. 가입한 뒤 내 정보에서 바꿀 수 있어요.
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="mt-5 grid gap-3">
                  <Field label="이름" value={profile.name} onChange={(v) => setProfile((p) => ({ ...p, name: v }))} placeholder="홍길동" hint="실명을 입력하면 트레이너/회원이 더 원활하게 알아볼 수 있어요" />
                  {method === "kakao" && kakaoEmail ? (
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">카카오 계정 이메일</span>
                      <div className="mt-1.5 flex h-12 items-center gap-2.5 rounded-xl border border-border bg-surface-muted px-3.5">
                        <Mail className="h-4 w-4 shrink-0 text-ink-soft" />
                        <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-ink">{kakaoEmail}</span>
                      </div>
                      <p className="mt-1 text-[11px] font-medium text-muted-foreground">카카오에서 가져왔어요. 로그인은 카카오톡으로 해요.</p>
                    </div>
                  ) : method === "kakao" ? (
                    <Field label="알림 받을 이메일" type="email" value={profile.email} onChange={(v) => setProfile((p) => ({ ...p, email: v.trim() }))} placeholder="you@example.com" hint="로그인은 카카오톡으로 해요" />
                  ) : (
                    <Field label="이메일" type="email" value={profile.email} onChange={(v) => setProfile((p) => ({ ...p, email: v }))} placeholder="you@example.com" />
                  )}
                  <div>
                    <Field
                      label="전화번호"
                      type="tel"
                      value={profile.phone}
                      onChange={(v) => setProfile((p) => ({ ...p, phone: formatPhoneNumber(v) }))}
                      placeholder="010-0000-0000"
                      action={<PhoneVerifyTrigger otp={desktopPhoneOtp} />}
                    />
                    {desktopPhoneOtp.checksKakao && !desktopPhoneOtp.verified && !desktopPhoneOtp.sent && (
                      <p className="mt-1 text-[12px] text-ink-soft">
                        카카오에 등록한 번호와 같으면 바로 확인돼요. 다르면 문자로 인증번호를 보내드려요.
                      </p>
                    )}
                    <PhoneVerifyCodeRow otp={desktopPhoneOtp} />
                    {method === "kakao" && phoneDuplicate && (
                      <div className="mt-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
                        <p className="text-[12px] font-bold text-destructive leading-snug">
                          이 번호로 이미 가입된 계정이 있어요. 카카오로 계속하면 별도 계정이 새로
                          만들어져요.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setMethod("email");
                            setEmailMode(null);
                            setStep("email");
                          }}
                          className="mt-2 h-9 px-3.5 rounded-full bg-ink text-white text-[12px] font-extrabold"
                        >
                          이메일로 로그인하기
                        </button>
                      </div>
                    )}
                  </div>
                  {method === "email" && (
                    <>
                      <div>
                        <Field label="비밀번호" type="password" value={emailPw.password} onChange={(v) => setEmailPw((p) => ({ ...p, password: v }))} placeholder="영문+숫자+특수문자, 8자 이상" />
                        {emailPw.password.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <PwRule ok={emailPw.password.length >= 8} label="8자 이상" />
                            <PwRule ok={/[a-zA-Z]/.test(emailPw.password)} label="영문" />
                            <PwRule ok={/\d/.test(emailPw.password)} label="숫자" />
                            <PwRule ok={/[^a-zA-Z0-9]/.test(emailPw.password)} label="특수문자" />
                          </div>
                        )}
                      </div>
                      <div>
                        <Field label="비밀번호 확인" type="password" value={emailPw.confirm} onChange={(v) => setEmailPw((p) => ({ ...p, confirm: v }))} placeholder="한 번 더 입력해주세요" />
                        {emailPw.confirm.length > 0 && (
                          emailPw.password === emailPw.confirm ? (
                            <p className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-bold text-emerald-600"><Check className="h-3.5 w-3.5" /> 비밀번호가 일치해요</p>
                          ) : (
                            <p className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-bold text-destructive"><X className="h-3.5 w-3.5" /> 비밀번호가 일치하지 않아요</p>
                          )
                        )}
                      </div>
                    </>
                  )}


                  {role === "trainer" && (
                    <>
                      <GymSearchField
                        value={trainerGym}
                        onChange={(name, gymId) => {
                          setTrainerGym(name);
                          setTrainerGymId(gymId ?? null);
                        }}
                        gyms={gymOptions}
                        requesterName={profile.name}
                        requesterPhone={profile.phone}
                        requesterEmail={profile.email}
                      />

                      <div className="rounded-xl bg-primary/[0.04] border border-primary/20 p-3.5">
                        <p className="text-[11px] font-extrabold text-primary uppercase tracking-wider">초대 코드 (선택)</p>
                        <p className="mt-1 text-[11.5px] text-ink-soft leading-relaxed">동료 트레이너의 초대 코드를 입력하면 <b className="text-ink">{won(REFERRAL.signupGift)} 크레딧</b>을 바로 받아 구독료에 쓸 수 있어요.</p>
                        <div className="mt-2.5 flex gap-2">
                          <input
                            value={inviteCode}
                            onChange={(e) => updateInviteCode(e.target.value)}
                            placeholder="PGPT-XXXX-XXX"
                            className="h-10 min-w-0 flex-1 px-3 rounded-lg bg-white border border-border focus:border-ink outline-none text-[13px] font-bold text-ink tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => void validateInviteCode()}
                            disabled={inviteStatus.state === "checking" || !inviteCode.trim()}
                            className="h-10 shrink-0 rounded-lg bg-ink px-3 text-[11.5px] font-extrabold text-white disabled:opacity-40"
                          >
                            {inviteStatus.state === "checking" ? "확인 중" : "적용"}
                          </button>
                        </div>
                        {inviteStatus.message && (
                          <p className={`mt-2 text-[11.5px] font-bold ${inviteStatus.state === "valid" ? "text-emerald-600" : inviteStatus.state === "invalid" ? "text-destructive" : "text-ink-soft"}`}>
                            {inviteStatus.message}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl bg-primary/5 border border-primary/30 p-3 flex items-center gap-2">
                        <span className="h-8 w-8 rounded-full bg-primary text-white grid place-items-center shrink-0">
                          <Check className="h-4 w-4" strokeWidth={4} />
                        </span>
                        <p className="text-[12px] text-ink leading-snug"><b className="text-primary">첫 100명 트레이너</b> 한정! 가입과 동시에 <b>인증 배지</b>가 프로필에 표시돼요.</p>
                      </div>
                    </>
                  )}
                </div>

                <button
                  onClick={completeSignup}
                  disabled={!profile.name || !profile.email || !phoneVerified || (method === "kakao" && phoneDuplicate) || (method === "email" && (!pwStrong(emailPw.password) || emailPw.password !== emailPw.confirm))}
                  className="mt-6 h-12 w-full rounded-2xl bg-primary text-white text-[14px] font-extrabold disabled:opacity-40 inline-flex items-center justify-center gap-2 shadow-pop"
                >
                  <Check className="h-4 w-4" /> 회원가입 완료
                </button>
                <p className="mt-3 text-center text-[11px] text-ink-soft">가입 정보는 안전하게 계정에 저장됩니다.</p>
                </div>
              </div>
            )}

            {step === "page" && newTrainer && (
              <div className="mt-6">
                <h2 className="text-[26px] font-black leading-tight">내 페이지를 꾸며볼까요?</h2>
                <p className="mb-9 mt-2 text-[15px] leading-relaxed text-ink/65">
                  가입은 끝났어요. 여기서 쓴 내용은 회원이 보는 예약 화면에 나오고, 나중에 언제든
                  고칠 수 있어요.
                </p>
                <TrainerPageForm
                  userId={newTrainer.userId}
                  initial={newTrainer.initial}
                  submitLabel="저장하고 시작하기"
                  onSaved={finishSignup}
                  secondary={{ label: "나중에 할게요", onClick: finishSignup }}
                />
              </div>
            )}
          </div>
          <div className="mt-10 pb-8">
            <LegalLinks />
          </div>
      </main>

      {emailBusy && step === "method" && (
        <AuthStatusOverlay
          icon={<MessageCircle className="h-5 w-5 fill-current" />}
          title="카카오 계정으로 이동하고 있어요"
          description="PC에서는 매번 계정을 다시 확인하도록 연결했어요."
          tone="kakao"
        />
      )}

      {welcome && (
        <AuthStatusOverlay
          icon={<Sparkles className="h-5 w-5" />}
          title={`${welcome}님, 로그인 완료`}
          description="내 정보 화면으로 이동하고 있어요."
          tone="success"
        />
      )}

      <Dialog open={resetOpen} onOpenChange={(v) => { setResetOpen(v); if (!v) setResetErr(null); }}>
        <DialogContent className="max-w-[420px]">
          <DialogHeader>
            <DialogTitle>비밀번호 재설정</DialogTitle>
          </DialogHeader>
          {resetSent ? (
            <div className="py-2 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary">
                <Check className="h-5 w-5" />
              </span>
              <p className="mt-3 text-[13.5px] font-bold text-ink">
                {resetEmail}로 재설정 링크를 보냈어요.
              </p>
              <p className="mt-1 text-[12px] text-ink-soft leading-relaxed">
                메일의 링크를 눌러 새 비밀번호를 설정해주세요. 메일이 안 보이면 스팸함도
                확인해주세요.
              </p>
            </div>
          ) : (
            <>
              <p className="text-[12.5px] text-ink-soft leading-relaxed">
                가입하신 이메일 주소를 입력하시면 비밀번호 재설정 링크를 보내드려요.
              </p>
              <Field
                label="이메일"
                type="email"
                value={resetEmail}
                onChange={(v) => { setResetEmail(v); setResetErr(null); }}
                placeholder="you@example.com"
              />
              {resetErr && <p className="text-[12px] font-bold text-destructive">{resetErr}</p>}
            </>
          )}
          <DialogFooter>
            {resetSent ? (
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                className="w-full h-12 rounded-full bg-ink text-white text-[14px] font-extrabold"
              >
                확인
              </button>
            ) : (
              <button
                type="button"
                disabled={resetBusy || !resetEmail}
                onClick={submitPasswordReset}
                className="w-full h-12 rounded-full bg-primary text-white text-[14px] font-extrabold disabled:opacity-40"
              >
                {resetBusy ? "전송 중..." : "재설정 링크 보내기"}
              </button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AuthStatusOverlay({
  icon,
  title,
  description,
  tone,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  tone: "kakao" | "success";
}) {
  return (
    <div className="fixed inset-x-0 top-5 z-[80] mx-auto w-[min(420px,calc(100vw-24px))] animate-in fade-in slide-in-from-top-2">
      <div className="rounded-2xl border border-border bg-white/95 p-3.5 shadow-pop backdrop-blur">
        <div className="flex items-center gap-3">
          <span
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${
              tone === "kakao" ? "bg-[#FEE500] text-[#191600]" : "bg-primary text-white"
            }`}
          >
            {icon}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-black leading-tight text-ink">{title}</p>
            <p className="mt-0.5 text-[12px] font-semibold leading-snug text-ink-soft">{description}</p>
          </div>
          {tone === "kakao" ? (
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-ink/15 border-t-ink" />
          ) : (
            <span className="grid h-6 w-6 place-items-center rounded-full bg-primary/10 text-primary">
              <Check className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function Stepper({ step, isTrainer }: { step: Step; isTrainer: boolean }) {
  const order: Step[] = ["consent", "role", "confirm"];
  if (isTrainer) order.push("page");
  const idx = order.indexOf(step);
  if (idx < 0) return null;
  return (
    <div className="flex items-center gap-1.5">
      {order.map((s, i) => (
        <div key={s} className={`h-1.5 rounded-full transition-all ${i <= idx ? "bg-primary" : "bg-muted"} ${i === idx ? "w-8" : "w-5"}`} />
      ))}
      <span className="ml-2 text-[11px] font-bold text-ink-soft tabular-nums">{idx + 1} / {order.length}</span>
    </div>
  );
}

function MobileSignupConfirm({
  method,
  kakaoEmail,
  profile,
  setProfile,
  emailPw,
  setEmailPw,
  emailBusy,
  onComplete,
  phoneVerified,
  onPhoneVerified,
  checkKakaoPhone,
  verifiedByKakao,
  isTrainer,
  gymName,
  onGymChange,
  gyms,
}: {
  method: "kakao" | "email";
  kakaoEmail: string;
  profile: { name: string; email: string; phone: string; avatar: string };
  setProfile: Dispatch<SetStateAction<{ name: string; email: string; phone: string; avatar: string }>>;
  emailPw: { email: string; password: string; confirm: string };
  setEmailPw: Dispatch<SetStateAction<{ email: string; password: string; confirm: string }>>;
  emailBusy: boolean;
  onComplete: () => void;
  phoneVerified: boolean;
  onPhoneVerified: (source: "kakao" | "sms") => void;
  checkKakaoPhone?: (phone: string) => Promise<boolean>;
  verifiedByKakao: boolean;
  isTrainer: boolean;
  gymName: string;
  onGymChange: (name: string, gymId?: string | null) => void;
  gyms: GymOption[];
}) {
  type StepKey = MobileStepKey;
  const [active, setActive] = useState<StepKey>("name");
  // The gym is optional, as on desktop; skipping still counts as answered.
  const [gymSkipped, setGymSkipped] = useState(false);
  const hasGym = gymName.trim().length > 0;

  // Kakao already has a password (and a real profile photo), so those steps
  // only apply to email signup.
  const steps = [
    { key: "name" as const, label: "이름", icon: UserRound, value: profile.name, valid: profile.name.trim().length > 0 },
    ...(isTrainer
      ? [{ key: "gym" as const, label: "소속 헬스장", icon: Building2, value: hasGym ? gymName : "나중에 입력할게요", valid: hasGym || gymSkipped }]
      : []),
    { key: "phone" as const, label: "전화번호", icon: Phone, value: profile.phone, valid: phoneVerified },
    // A Kakao-shared email needs no step; without one, Kakao members give an
    // address for notices (they still log in with Kakao).
    ...(method === "kakao" && kakaoEmail
      ? []
      : [{ key: "email" as const, label: method === "kakao" ? "알림 받을 이메일" : "이메일", icon: Mail, value: profile.email, valid: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim()) }]),
    ...(method === "email"
      ? [
          { key: "password" as const, label: "비밀번호", icon: Lock, value: emailPw.password, valid: pwStrong(emailPw.password) },
          { key: "confirm" as const, label: "비밀번호 확인", icon: Check, value: emailPw.confirm, valid: emailPw.confirm.length > 0 && emailPw.password === emailPw.confirm },
        ]
      : []),
  ];
  const currentIndex = Math.max(0, steps.findIndex((step) => step.key === active));
  const current = steps[currentIndex] ?? steps[0];
  const doneCount = steps.filter((step) => step.valid).length;
  const Icon = current.icon;
  const phoneOtp = usePhoneOtp(profile.phone, phoneVerified, onPhoneVerified, checkKakaoPhone, verifiedByKakao);

  // Tracks fill order (newest first) so the summary list above the floating
  // panel only ever shows what's actually been entered, stacking new entries
  // on top and pushing earlier ones down — instead of a static checklist of
  // every remaining field.
  const [completionOrder, setCompletionOrder] = useState<StepKey[]>([]);
  const validKey = steps.map((s) => `${s.key}:${s.valid}`).join("|");
  useEffect(() => {
    setCompletionOrder((prev) => {
      let next = prev;
      for (const step of steps) {
        const has = next.includes(step.key);
        if (step.valid && !has) next = [step.key, ...next];
        if (!step.valid && has) next = next.filter((k) => k !== step.key);
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validKey]);

  const setValue = (value: string) => {
    if (current.key === "name") setProfile((p) => ({ ...p, name: value }));
    if (current.key === "phone") setProfile((p) => ({ ...p, phone: formatPhoneNumber(value) }));
    if (current.key === "email") setProfile((p) => ({ ...p, email: value.trim() }));
    if (current.key === "password") setEmailPw((p) => ({ ...p, password: value }));
    if (current.key === "confirm") setEmailPw((p) => ({ ...p, confirm: value }));
  };

  const moveNext = () => {
    if (current.key === "gym") setGymSkipped(!hasGym);
    else if (!current.valid) return;
    const next = steps[currentIndex + 1];
    if (next) setActive(next.key);
    else onComplete();
  };

  return (
    <div className="sm:hidden">
      <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-primary/10 px-2.5 text-[11px] font-extrabold text-primary">
        <Sparkles className="h-3.5 w-3.5" />
        빠른 가입
      </span>
      <h2 className="mt-3 text-[25px] font-black leading-tight tracking-tight">
        입력한 정보를
        <br />
        바로 확인하며 가입해요
      </h2>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-muted">
        <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>

      {completionOrder.length > 0 && (
        <div className="mt-5 grid gap-2">
          {completionOrder.map((key) => {
            const step = steps.find((s) => s.key === key);
            // Adding the card while typing would push the search list down.
            if (!step || (key === "gym" && active === "gym")) return null;
            const StepIcon = step.icon;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActive(step.key)}
                className="flex min-h-12 items-center gap-3 rounded-2xl border border-border bg-white px-3.5 py-2.5 text-left animate-in fade-in slide-in-from-top-2 duration-300"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-white">
                  <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10.5px] font-extrabold text-ink-soft">{step.label}</span>
                  <span className="mt-0.5 block truncate text-[13px] font-black text-ink">
                    {step.key === "password" || step.key === "confirm" ? "입력 완료" : step.value}
                  </span>
                </span>
                <StepIcon className="h-4 w-4 shrink-0 text-ink-soft" />
              </button>
            );
          })}
        </div>
      )}

      {(
        <div key={current.key} className="mt-5 rounded-[26px] bg-ink p-4 text-white shadow-pop animate-in fade-in slide-in-from-right-3 duration-300">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/10 text-primary">
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-extrabold text-white/55">{current.label}</p>
              <p className="mt-0.5 text-[19px] font-black leading-tight">{mobileQuestion(current.key)}</p>
            </div>
          </div>
          {current.key === "gym" ? (
            <div className="mt-4">
              <GymSearchField
                variant="mobile"
                value={gymName}
                onChange={onGymChange}
                gyms={gyms}
                requesterName={profile.name}
                requesterPhone={profile.phone}
                requesterEmail={profile.email}
              />
            </div>
          ) : (
            <span className="relative mt-4 block">
              <input
                autoFocus
                type={current.key === "password" || current.key === "confirm" ? "password" : current.key === "email" ? "email" : "text"}
                inputMode={current.key === "phone" ? "numeric" : current.key === "email" ? "email" : "text"}
                value={current.value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") moveNext();
                }}
                placeholder={mobilePlaceholder(current.key)}
                className={`h-14 w-full rounded-2xl border border-white/10 bg-white px-4 text-[17px] font-black text-ink outline-none placeholder:text-ink-soft/45 focus:ring-4 focus:ring-primary/30 ${current.key === "phone" ? "pr-[92px]" : ""}`}
              />
              {current.key === "phone" && (
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
                  <PhoneVerifyTrigger otp={phoneOtp} />
                </span>
              )}
            </span>
          )}
          {current.key === "password" && emailPw.password.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              <PwRule ok={emailPw.password.length >= 8} label="8자 이상" />
              <PwRule ok={/[a-zA-Z]/.test(emailPw.password)} label="영문" />
              <PwRule ok={/\d/.test(emailPw.password)} label="숫자" />
              <PwRule ok={/[^a-zA-Z0-9]/.test(emailPw.password)} label="특수문자" />
            </div>
          )}
          {current.key === "phone" && (
            <>
              {phoneOtp.checksKakao && !phoneOtp.verified && !phoneOtp.sent && (
                <p className="mt-2 text-[12px] text-ink-soft">
                  카카오에 등록한 번호와 같으면 바로 확인돼요. 다르면 문자로 인증번호를 보내드려요.
                </p>
              )}
              <PhoneVerifyCodeRow otp={phoneOtp} tone="dark" />
            </>
          )}
          <button
            type="button"
            onClick={moveNext}
            disabled={emailBusy || (current.key !== "gym" && !current.valid)}
            className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-[15px] font-extrabold text-white shadow-pop disabled:opacity-40"
          >
            {emailBusy ? "처리 중..." : current.key === "gym" && !hasGym ? "건너뛰기" : "다음"}
            {!emailBusy && <ArrowUp className="h-4 w-4 rotate-90" />}
          </button>
        </div>
      )}
    </div>
  );
}

type MobileStepKey = "name" | "gym" | "phone" | "email" | "password" | "confirm";

function mobileQuestion(key: MobileStepKey) {
  if (key === "gym") return "어느 헬스장에 계세요?";
  if (key === "name") return "어떻게 불러드릴까요?";
  if (key === "phone") return "연락받을 번호는요?";
  if (key === "email") return "로그인 이메일은요?";
  if (key === "password") return "비밀번호를 정해주세요";
  if (key === "confirm") return "비밀번호를 한 번 더 입력해주세요";
  return "";
}

function mobilePlaceholder(key: MobileStepKey) {
  if (key === "name") return "홍길동";
  if (key === "phone") return "010-0000-0000";
  if (key === "email") return "you@example.com";
  if (key === "password") return "영문+숫자+특수문자, 8자 이상";
  if (key === "confirm") return "비밀번호 확인";
  return "";
}

function CheckRow({ label, checked, onChange, link, bold }: { label: string; checked: boolean; onChange: () => void; link?: string; bold?: boolean }) {
  return (
    <label className="flex items-center gap-2.5 cursor-pointer">
      <button
        type="button"
        onClick={onChange}
        className={`h-5 w-5 rounded-md grid place-items-center transition shrink-0 ${checked ? "bg-primary text-white" : "bg-white border border-border-strong"}`}
        aria-pressed={checked}
      >
        {checked && <Check className="h-3.5 w-3.5" />}
      </button>
      <span className={`flex-1 text-[13px] ${bold ? "font-extrabold text-ink" : "text-ink-soft"}`}>{label}</span>
      {link && <a href={link} target="_blank" rel="noreferrer" className="text-[11px] text-ink-soft underline">보기</a>}
    </label>
  );
}

function RoleCard({ title, sub, img, active, onClick }: { title: string; sub: string; img: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`group relative rounded-2xl border-2 p-4 text-left transition bg-white ${active ? "border-primary shadow-pop -translate-y-0.5" : "border-border hover:border-ink/50"}`}
    >
      <div className="aspect-square w-full grid place-items-center overflow-hidden">
        <img src={img} alt="" className="h-32 w-32 object-contain drop-shadow-md" />
      </div>
      <h3 className="mt-1 text-[15px] font-black tracking-tight">{title}</h3>
      <p className="mt-0.5 text-[11.5px] text-ink-soft">{sub}</p>
      <span className={`absolute top-3 right-3 h-5 w-5 rounded-full grid place-items-center transition ${active ? "bg-primary text-white" : "bg-muted text-transparent"}`}>
        <Check className="h-3 w-3" />
      </span>
    </button>
  );
}

/** "강남점" → "으로", "헬스센터" → "로" */
function directionParticle(word: string) {
  const code = word.trim().charCodeAt(word.trim().length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "(으)로";
  const final = code % 28;
  return final === 0 || final === 8 ? "로" : "으로";
}

function GymSearchField({
  value,
  onChange,
  gyms,
  requesterName,
  requesterPhone,
  requesterEmail,
  variant = "default",
}: {
  value: string;
  onChange: (value: string, gymId?: string | null) => void;
  gyms: GymOption[];
  requesterName?: string;
  requesterPhone?: string;
  requesterEmail?: string;
  /** "mobile" sits in the dark signup card: no label, and the list pushes content down. */
  variant?: "default" | "mobile";
}) {
  const mobile = variant === "mobile";
  const [focused, setFocused] = useState(false);
  // 목록에 없는 이름을 그대로 쓰기로 확정했을 때의 이름.
  const [customName, setCustomName] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestGymName, setRequestGymName] = useState("");
  const [requestUrl, setRequestUrl] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestDone, setRequestDone] = useState(false);
  const [requestErr, setRequestErr] = useState<string | null>(null);
  const query = value.trim();
  const showingPopular = !query;
  const results = useMemo(() => {
    if (!query) {
      return gyms
        .filter((gym) => gym.popularity_rank != null)
        .sort((a, b) => (a.popularity_rank ?? 999) - (b.popularity_rank ?? 999))
        .slice(0, 5);
    }
    const compactQuery = query.toLowerCase().replace(/[\s\-_.()&/]+/g, "");
    return gyms
      .map((gym) => {
        const haystack = `${gym.name} ${gym.address} ${gym.sido ?? ""} ${gym.district ?? ""} ${gym.dong ?? ""}`;
        const compactName = gym.name.toLowerCase().replace(/[\s\-_.()&/]+/g, "");
        let score = 100;
        if (compactName === compactQuery) score = 0;
        else if (compactName.startsWith(compactQuery)) score = 1;
        else if (gym.name.toLowerCase().includes(query.toLowerCase())) score = 2;
        else if (matchesKoreanSearch(haystack, query)) score = 3;
        return { gym, score };
      })
      .filter((item) => item.score < 100)
      .sort((a, b) => a.score - b.score || a.gym.name.localeCompare(b.gym.name, "ko"))
      .map((item) => item.gym)
      .slice(0, 8);
  }, [gyms, query]);

  const pick = (gym: GymOption) => {
    onChange(gym.name, gym.id);
    setCustomName(null);
    setFocused(false);
  };
  const registerTyped = () => {
    onChange(query, null);
    setCustomName(query);
    setFocused(false);
  };
  const isCustom = !!query && customName === query;

  const submitGymRequest = async () => {
    setRequestErr(null);
    if (!requestGymName.trim()) {
      setRequestErr("헬스장 이름을 입력해주세요.");
      return;
    }
    setRequestBusy(true);
    try {
      const { data: userResult } = await supabase.auth.getUser();
      const { error } = await supabase.from("gym_requests" as never).insert({
        user_id: userResult.user?.id ?? null,
        requester_name: requesterName || null,
        requester_phone: requesterPhone || null,
        requester_email: requesterEmail || userResult.user?.email || null,
        gym_name: requestGymName.trim(),
        naver_map_url: requestUrl.trim() || null,
      } as never);
      if (error) throw error;
      setRequestDone(true);
    } catch {
      setRequestErr("요청 등록에 실패했어요. 잠시 후 다시 시도해주세요.");
    } finally {
      setRequestBusy(false);
    }
  };

  return (
    <label className="relative block">
      <span className={mobile ? "sr-only" : "flex items-center justify-between gap-2"}>
        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft inline-flex items-center gap-2 flex-wrap">
          {"\uC18C\uC18D \uD5EC\uC2A4\uC7A5"}
          <span className="text-[10.5px] font-medium normal-case tracking-normal text-muted-foreground">
            {"\u00B7 \uCD08\uC131/\uC774\uB984/\uC8FC\uC18C \uAC80\uC0C9"}
          </span>
        </span>
      </span>
      <div
        className={
          mobile
            ? "flex h-14 items-center gap-2 rounded-2xl bg-white px-4 focus-within:ring-4 focus-within:ring-primary/30"
            : "mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-surface-muted px-3.5 focus-within:border-ink focus-within:bg-white"
        }
      >
        <Building2 className="h-4 w-4 shrink-0 text-ink-soft" />
        <input
          autoFocus={mobile}
          value={value}
          onFocus={() => setFocused(true)}
          onChange={(event) => {
            onChange(event.target.value, null);
            setFocused(true);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (results[0]) pick(results[0]);
            else if (query) registerTyped();
          }}
          placeholder={"\u3131, \uAC00, \uC5D0\uC774\uBE14\uC9D0, \uAC15\uB0A8\uC73C\uB85C \uAC80\uC0C9"}
          className={`h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-soft/60 ${mobile ? "text-[16px] font-black" : "text-[14px] font-semibold"}`}
        />
      </div>
      {focused && (query || results.length > 0) && (
        <div
          className={`rounded-2xl border border-border bg-white ${mobile ? "mt-2 max-h-[260px] overflow-y-auto" : "absolute left-0 right-0 top-[74px] z-30 overflow-hidden shadow-pop"}`}
        >
          {showingPopular && (
            <div className="border-b border-border bg-primary/5 px-3.5 py-2 text-[11px] font-black text-primary">
              {"\uD604\uC7AC \uC778\uAE30 \uD5EC\uC2A4\uC7A5"}
            </div>
          )}
          {results.length > 0 ? (
            results.map((gym) => (
              <button
                key={gym.id}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(gym)}
                className="flex w-full items-start gap-2 border-b border-border/70 px-3.5 py-3 text-left last:border-0 hover:bg-surface-muted"
              >
                {gym.popularity_rank ? (
                  <span className="mt-0.5 grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary/10 px-1.5 text-[10px] font-black tabular-nums text-primary">
                    {gym.popularity_rank}
                  </span>
                ) : (
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                )}
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-black text-ink">{gym.name}</span>
                  <span className="mt-0.5 block truncate text-[11.5px] font-semibold text-ink-soft">
                    {gym.address}
                  </span>
                </span>
              </button>
            ))
          ) : (
            <p className="px-3.5 pt-3.5 text-[12.5px] font-semibold text-ink-soft">
              <b className="break-all text-ink">‘{query}’</b> 검색 결과가 없어요. 이 이름으로 등록할까요?
            </p>
          )}
          {query && !results.some((gym) => gym.name === query) && (
            <div className="p-2.5">
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={registerTyped}
                className="flex min-h-12 w-full items-center gap-2.5 rounded-xl border-2 border-primary bg-primary/[0.06] px-3 py-2.5 text-left hover:bg-primary/10"
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-white">
                  <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
                </span>
                <span className="min-w-0 break-all text-[14px] font-bold text-ink">
                  <b className="font-black text-primary">‘{query}’</b>
                  {directionParticle(query)} 등록
                </span>
              </button>
            </div>
          )}
        </div>
      )}
      {isCustom && !focused && (
        <p className={`mt-1.5 text-[12px] font-semibold ${mobile ? "text-white/70" : "text-ink-soft"}`}>
          <b className="break-all font-black text-primary">‘{query}’</b>
          {directionParticle(query)} 등록돼요.{" "}
          <button
            type="button"
            onClick={() => {
              setRequestGymName(query);
              setRequestUrl("");
              setRequestDone(false);
              setRequestErr(null);
              setRequestOpen(true);
            }}
            className="underline underline-offset-2 hover:text-primary"
          >
            검색 목록에도 추가 요청하기
          </button>
        </p>
      )}

      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent className="max-w-[420px]" onClick={(e) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle>헬스장 등록 요청</DialogTitle>
          </DialogHeader>
          {requestDone ? (
            <div className="py-2 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary">
                <Check className="h-5 w-5" />
              </span>
              <p className="mt-3 text-[13.5px] font-bold text-ink">요청이 접수됐어요.</p>
              <p className="mt-1 text-[12px] text-ink-soft leading-relaxed">
                확인 후 헬스장 목록에 추가해드릴게요. 그동안은 직접 입력한 이름으로 가입을 계속 진행해주세요.
              </p>
            </div>
          ) : (
            <>
              <p className="text-[12px] text-ink-soft leading-relaxed">
                헬스장 이름과 네이버 지도에서 검색한 결과 링크를 알려주시면 확인 후 목록에 추가해드려요.
              </p>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">헬스장 이름</span>
                <input
                  value={requestGymName}
                  onChange={(e) => setRequestGymName(e.target.value)}
                  placeholder="예: 픽짐피티 강남점"
                  className="mt-1.5 h-11 w-full rounded-xl border border-border bg-surface-muted px-3.5 text-[14px] font-semibold text-ink outline-none focus:border-ink focus:bg-white"
                />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                  네이버 지도 검색 링크 (선택)
                </span>
                <input
                  value={requestUrl}
                  onChange={(e) => setRequestUrl(e.target.value)}
                  placeholder="https://map.naver.com/p/search/..."
                  className="mt-1.5 h-11 w-full rounded-xl border border-border bg-surface-muted px-3.5 text-[13px] font-semibold text-ink outline-none focus:border-ink focus:bg-white"
                />
              </div>
              {requestErr && <p className="text-[12px] font-bold text-destructive">{requestErr}</p>}
            </>
          )}
          <DialogFooter>
            {requestDone ? (
              <button
                onClick={() => setRequestOpen(false)}
                className="h-10 px-4 rounded-full bg-ink text-white text-[12px] font-bold"
              >
                확인
              </button>
            ) : (
              <>
                <button
                  onClick={() => setRequestOpen(false)}
                  className="h-10 px-4 rounded-full bg-white border border-border text-[12px] font-bold"
                >
                  취소
                </button>
                <button
                  onClick={submitGymRequest}
                  disabled={requestBusy}
                  className="h-10 px-4 rounded-full bg-primary text-white text-[12px] font-extrabold shadow-pop disabled:opacity-40"
                >
                  {requestBusy ? "전송 중..." : "요청 보내기"}
                </button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </label>
  );
}

function Field({ label, value, onChange, placeholder, type = "text", hint, action, autoFocus, autoComplete }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; hint?: string; action?: ReactNode; autoFocus?: boolean; autoComplete?: string }) {
  return (
    <label className="block">
      <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft inline-flex items-center gap-2 flex-wrap">
        {label}
        {hint && <span className="text-[10.5px] font-medium normal-case tracking-normal text-muted-foreground">· {hint}</span>}
      </span>
      <span className="relative mt-1.5 block">
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          autoComplete={autoComplete}
          className={`h-11 w-full px-3.5 rounded-xl bg-surface-muted border border-border focus:bg-white focus:border-ink outline-none text-[14px] font-semibold text-ink ${action ? "pr-[88px]" : ""}`}
        />
        {action && (
          <span className="absolute right-2 top-1/2 -translate-y-1/2">{action}</span>
        )}
      </span>
    </label>
  );
}

// Shared SMS OTP state for the phone field. The trigger/badge renders inline
// at the top-right of the field (next to the label); the code-entry row
// renders below the input once a code has been sent.
function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  if (!name || !domain) return email;
  const maskedName = name.length <= 2 ? `${name[0]}*` : `${name.slice(0, 2)}${"*".repeat(Math.max(name.length - 2, 3))}`;
  const [domainName, ...domainRest] = domain.split(".");
  const maskedDomain = domainName.length <= 2 ? `${domainName[0]}*` : `${domainName.slice(0, 2)}${"*".repeat(Math.max(domainName.length - 2, 3))}`;
  return `${maskedName}@${maskedDomain}${domainRest.length ? "." + domainRest.join(".") : ""}`;
}

const PROVIDER_LABELS: Record<string, string> = { kakao: "카카오", email: "이메일" };

function usePhoneOtp(
  phone: string,
  verified: boolean,
  onVerified: (source: "kakao" | "sms") => void,
  checkKakaoPhone?: (phone: string) => Promise<boolean>,
  verifiedByKakao = false,
) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [duplicate, setDuplicate] = useState<{ provider: string; email: string } | null>(null);
  const phoneValid = phone.replace(/\D/g, "").length === 11;

  useEffect(() => {
    setSent(false);
    setCode("");
    setErr(null);
    setCooldown(0);
    setDuplicate(null);
  }, [phone]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async () => {
    setErr(null);
    setBusy(true);
    try {
      const { data: existing } = await supabase
        .rpc("phone_account_info" as never, { check_phone: phone } as never)
        .maybeSingle();
      const account = existing as { email: string | null; provider: string } | null;
      if (account) {
        setDuplicate({
          provider: PROVIDER_LABELS[account.provider] ?? account.provider,
          email: account.email ? maskEmail(account.email) : "정보 없음",
        });
        return;
      }
      if (!sent && checkKakaoPhone && await checkKakaoPhone(phone).catch(() => false)) {
        onVerified("kakao");
        return;
      }
      await requestPhoneOtp({ data: { phone } });
      setSent(true);
      setCooldown(60);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "인증번호 발송에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setErr(null);
    setBusy(true);
    try {
      await verifyPhoneOtp({ data: { phone, code } });
      onVerified("sms");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "인증번호 확인에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  return {
    sent,
    code,
    setCode,
    busy,
    err,
    cooldown,
    phoneValid,
    verified,
    verifiedByKakao,
    checksKakao: !!checkKakaoPhone,
    send,
    verify,
    duplicate,
    clearDuplicate: () => setDuplicate(null),
  };
}

// Small inline trigger for the field's label row — "인증요청" button that
// turns into a "인증완료" badge, mirroring the usual phone-OTP form layout
// (label left, verify action top-right, code row appears below the input).
function PhoneVerifyTrigger({
  otp,
  tone = "light",
}: {
  otp: ReturnType<typeof usePhoneOtp>;
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  if (otp.verified) {
    return (
      <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${dark ? "text-emerald-300" : "text-emerald-600"}`}>
        <Check className="h-3 w-3" /> {otp.verifiedByKakao ? "카카오 번호 확인 완료" : "인증완료"}
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={otp.send}
        disabled={!otp.phoneValid || otp.busy}
        className={`h-6 px-2.5 rounded-full text-[10.5px] font-extrabold disabled:opacity-40 ${dark ? "bg-white/15 text-white" : "bg-ink text-white"}`}
      >
        {otp.busy && !otp.sent ? (otp.checksKakao ? "확인 중..." : "발송 중...") : otp.sent ? "재전송" : otp.checksKakao ? "번호 확인" : "인증요청"}
      </button>
      <Dialog open={!!otp.duplicate} onOpenChange={(v) => !v && otp.clearDuplicate()}>
        <DialogContent className="max-w-[420px] text-center">
          <DialogHeader>
            <DialogTitle className="text-center">
              이미 가입한 계정입니다.
              <br />
              기존 계정으로 로그인 해주세요.
            </DialogTitle>
          </DialogHeader>
          <div className="mt-2 space-y-2 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="text-ink-soft font-bold">가입 수단</span>
              <span className="font-bold text-ink">{otp.duplicate?.provider}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-soft font-bold">이메일 주소</span>
              <span className="font-bold text-ink">{otp.duplicate?.email}</span>
            </div>
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={otp.clearDuplicate}
              className="w-full h-12 rounded-full bg-ink text-white text-[14px] font-extrabold"
            >
              확인
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Code-entry row shown under the phone input once a code has been sent.
function PhoneVerifyCodeRow({
  otp,
  tone = "light",
}: {
  otp: ReturnType<typeof usePhoneOtp>;
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  if (otp.verified || !otp.sent) {
    return otp.err ? (
      <p className={`mt-1.5 text-[11.5px] font-bold ${dark ? "text-rose-300" : "text-destructive"}`}>{otp.err}</p>
    ) : null;
  }
  return (
    <div className="mt-2">
      <div className="flex items-center gap-2">
        <input
          value={otp.code}
          onChange={(e) => otp.setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="인증번호 6자리"
          inputMode="numeric"
          className={
            dark
              ? "h-10 w-32 px-3 rounded-xl border border-white/15 bg-white/10 outline-none text-[13px] font-bold text-white placeholder:text-white/40 tabular-nums focus:border-white/40"
              : "h-10 w-32 px-3 rounded-xl bg-surface-muted border border-border focus:bg-white focus:border-ink outline-none text-[13px] font-bold text-ink tabular-nums"
          }
        />
        <button
          type="button"
          onClick={otp.verify}
          disabled={otp.busy || otp.code.length < 4}
          className="h-10 px-3.5 rounded-xl bg-primary text-white text-[12px] font-extrabold disabled:opacity-40"
        >
          확인
        </button>
        {otp.cooldown > 0 && (
          <span className={`text-[11.5px] font-bold ${dark ? "text-white/60" : "text-ink-soft"}`}>
            재전송 {otp.cooldown}s
          </span>
        )}
      </div>
      {otp.err && (
        <p className={`mt-1.5 text-[11.5px] font-bold ${dark ? "text-rose-300" : "text-destructive"}`}>{otp.err}</p>
      )}
    </div>
  );
}

function pwStrong(pw: string): boolean {
  return pw.length >= 8 && /[a-zA-Z]/.test(pw) && /\d/.test(pw) && /[^a-zA-Z0-9]/.test(pw);
}

function PwRule({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 h-6 rounded-full text-[11px] font-bold border ${ok ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-surface-muted text-ink-soft border-border"}`}>
      {ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />} {label}
    </span>
  );
}

