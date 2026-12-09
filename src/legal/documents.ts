import type { ComponentType } from "react";
import { Privacy20260720 } from "./v20260720/privacy";
import { Refund20260720 } from "./v20260720/refund";
import { Terms20260720 } from "./v20260720/terms";
import { Marketing20261217 } from "./v20261217/marketing";
import { Privacy20261217 } from "./v20261217/privacy";
import { Refund20261217 } from "./v20261217/refund";
import { Terms20261217 } from "./v20261217/terms";

export type LegalVersion = {
  /** Effective date, also the version's name in the address and in consent records. */
  date: string;
  Content: ComponentType;
};

export type LegalDocument = {
  /** Number in the address: /terms/1. Never reuse or renumber. */
  id: string;
  title: string;
  description: string;
  /** Newest first. Published versions are never edited; add a new one on top. */
  versions: LegalVersion[];
};

export const LEGAL_DOCUMENTS: LegalDocument[] = [
  {
    id: "1",
    title: "이용약관",
    description: "회원가입, 일정 조율, 구독 결제, 크레딧과 초대 보상 등 서비스 이용 조건입니다.",
    versions: [
      { date: "2026-12-17", Content: Terms20261217 },
      { date: "2026-07-20", Content: Terms20260720 },
    ],
  },
  {
    id: "2",
    title: "개인정보처리방침",
    description: "픽짐피티가 어떤 정보를 왜 처리하고, 누구와 어떻게 주고받는지 안내합니다.",
    versions: [
      { date: "2026-12-17", Content: Privacy20261217 },
      { date: "2026-07-20", Content: Privacy20260720 },
    ],
  },
  {
    id: "3",
    title: "마케팅 정보 수신동의",
    description: "이벤트와 혜택 소식을 받는 선택 동의입니다. 동의하지 않아도 서비스를 이용할 수 있습니다.",
    versions: [{ date: "2026-12-17", Content: Marketing20261217 }],
  },
  {
    id: "4",
    title: "환불정책",
    description: "구독과 추가 알림톡의 해지, 청약철회, 환불 기준입니다.",
    versions: [
      { date: "2026-12-17", Content: Refund20261217 },
      { date: "2026-07-20", Content: Refund20260720 },
    ],
  },
];

export const findLegalDocument = (id: string) => LEGAL_DOCUMENTS.find((doc) => doc.id === id);
