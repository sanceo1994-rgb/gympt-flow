export const SHARE_TITLE = "픽짐피티 | PT 일정은 간단하게";
export const SHARE_DESCRIPTION =
  "회원은 가능한 시간을 고르고, 선생님은 일정을 확정해요. 일정 조율은 줄이고, 운동에 더 집중하세요.";

// Vercel supplies each project's production domain at build time, so the test
// site never depends on an image that has not been released to the live site.
const siteUrl = import.meta.env.VITE_PUBLIC_SITE_URL || "https://www.pickgympt.kr";
export const SHARE_IMAGE = new URL("/pickgympt-social-workout-v1.jpg", siteUrl).href;
export const SHARE_IMAGE_ALT =
  "덤벨 운동하는 픽짐피티 수달 캐릭터. PT 일정은 간단하게, 운동에 더 집중하게.";
