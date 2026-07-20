import { createFileRoute } from "@tanstack/react-router";
import { Building2, Mail, Megaphone, Users } from "lucide-react";
import { COMPANY, DotList, LegalPage, LegalSection, LegalTable } from "@/components/LegalPage";

export const Route = createFileRoute("/partnership")({
  head: () => ({ meta: [{ title: "광고·협업 문의 — 픽짐피티 PickGymPT" }] }),
  component: PartnershipPage,
});

function PartnershipPage() {
  const subject = encodeURIComponent("[PickGymPT 광고/협업 문의]");
  return (
    <LegalPage title="광고·협업 문의" description="트레이너와 운동 회원에게 도움이 되는 브랜드, 시설, 콘텐츠 파트너를 기다립니다.">
      <div className="mb-9 grid gap-3 sm:grid-cols-3">
        {[
          [Megaphone, "서비스 내 광고", "좌·우측 영역, 캠페인 배너"],
          [Building2, "브랜드·시설 제휴", "헬스장, 운동·건강 브랜드"],
          [Users, "콘텐츠·프로모션", "공동 캠페인, 리서치, 행사"],
        ].map(([Icon, title, copy]) => (
          <div key={String(title)} className="rounded-2xl border border-border p-4">
            <Icon className="h-5 w-5 text-primary" />
            <p className="mt-3 font-black text-ink">{String(title)}</p>
            <p className="mt-1 text-[11px] leading-5 text-ink-soft">{String(copy)}</p>
          </div>
        ))}
      </div>
      <LegalSection title="문의 방법">
        <p>아래 내용을 포함해 이메일로 보내주시면 검토 후 회신드리겠습니다.</p>
        <DotList>
          <li>회사·브랜드명과 담당자 성명</li>
          <li>회신받을 이메일 또는 전화번호</li>
          <li>광고·협업 목적, 희망 기간, 예산 범위</li>
          <li>연결할 웹사이트와 소재 초안(있는 경우)</li>
        </DotList>
        <a href={`mailto:${COMPANY.email}?subject=${subject}`} className="mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-[13px] font-extrabold text-white hover:brightness-105">
          <Mail className="h-4 w-4" /> {COMPANY.email}로 문의하기
        </a>
      </LegalSection>
      <LegalSection title="문의 정보의 처리">
        <LegalTable
          headers={["항목", "이용 목적", "보유 기간"]}
          rows={[
            ["회사·브랜드명, 담당자명, 이메일·전화번호, 문의 내용, 첨부자료", "제안 검토, 견적·계약 협의, 회신 및 분쟁 대응", "문의 종료 후 1년. 계약이 체결되면 계약·정산 자료는 관계 법령상 기간 동안 보관"],
          ]}
        />
        <p>이메일 발송은 위 처리에 동의하는 의사표시로 봅니다. 필수 연락정보를 제공하지 않으면 회신이 어려울 수 있습니다. 민감정보, 주민등록번호, 불필요한 회원 개인정보는 보내지 마세요. 삭제 또는 처리정지는 {COMPANY.email}로 요청할 수 있습니다.</p>
      </LegalSection>
      <LegalSection title="광고 운영 원칙">
        <DotList>
          <li>광고임을 이용자가 알 수 있도록 표시하며 랜딩 URL과 광고주 정보를 내부 관리합니다.</li>
          <li>허위·과장, 불법, 차별·혐오, 사행성, 이용자 안전을 해칠 수 있는 광고는 게재하지 않습니다.</li>
          <li>회원의 이름·연락처·일정 등 개인 데이터를 광고주에게 판매하거나 맞춤광고 목적으로 제공하지 않습니다.</li>
          <li>게재 위치, 기간, 소재 규격, 비용, 취소 조건은 개별 계약으로 확정합니다.</li>
        </DotList>
      </LegalSection>
    </LegalPage>
  );
}
