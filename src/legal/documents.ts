import type { ComponentType } from "react";
import { Privacy20260720 } from "./v20260720/privacy";
import { Refund20260720 } from "./v20260720/refund";
import { Terms20260720 } from "./v20260720/terms";
import { Marketing20261217 } from "./v20261217/marketing";
import { Privacy20261217 } from "./v20261217/privacy";
import { Refund20261217 } from "./v20261217/refund";
import { Terms20261217 } from "./v20261217/terms";

export type LegalVersion = {
  /** Version number in the address: /terms/1 is the first version. */
  no: number;
  /** Effective date; consent records store it as the version. */
  date: string;
  Content: ComponentType;
};

export type LegalDocKey = "terms" | "privacy" | "refund" | "marketing";

export type LegalDocument = {
  key: LegalDocKey;
  title: string;
  description: string;
  /**
   * Newest first. A published version is never edited or renumbered: add the
   * next number on top and bump CONSENT_VERSIONS in src/lib/consents.ts.
   */
  versions: LegalVersion[];
};

export const LEGAL_DOCUMENTS: Record<LegalDocKey, LegalDocument> = {
  terms: {
    key: "terms",
    title: "이용약관",
    description: "회원가입, 일정 조율, 구독 결제, 크레딧과 초대 보상 등 서비스 이용 조건입니다.",
    versions: [
      { no: 2, date: "2026-12-17", Content: Terms20261217 },
      { no: 1, date: "2026-07-20", Content: Terms20260720 },
    ],
  },
  privacy: {
    key: "privacy",
    title: "개인정보처리방침",
    description: "픽짐피티가 어떤 정보를 왜 처리하고, 누구와 어떻게 주고받는지 안내합니다.",
    versions: [
      { no: 2, date: "2026-12-17", Content: Privacy20261217 },
      { no: 1, date: "2026-07-20", Content: Privacy20260720 },
    ],
  },
  refund: {
    key: "refund",
    title: "환불정책",
    description: "구독과 추가 알림톡의 해지, 청약철회, 환불 기준입니다.",
    versions: [
      { no: 2, date: "2026-12-17", Content: Refund20261217 },
      { no: 1, date: "2026-07-20", Content: Refund20260720 },
    ],
  },
  marketing: {
    key: "marketing",
    title: "마케팅 정보 수신동의",
    description: "이벤트와 혜택 소식을 받는 선택 동의입니다. 동의하지 않아도 서비스를 이용할 수 있습니다.",
    versions: [{ no: 1, date: "2026-12-17", Content: Marketing20261217 }],
  },
};
