import { COMPANY, DotList, LegalLink, LegalSection, LegalTable } from "@/components/LegalPage";

/** Published text of 2026-12-17. Once in force, changes go into a new version. */
export function Marketing20261217() {
  return (
    <>
      <LegalSection title="안내">
        <p>{COMPANY.name}(이하 “회사”)는 「개인정보 보호법」과 「정보통신망 이용촉진 및 정보보호 등에 관한 법률」에 따라 광고성 정보를 보내기 전에 회원의 동의를 받습니다. <b className="text-ink">이 동의는 선택이며, 동의하지 않아도 픽짐피티를 그대로 이용할 수 있습니다.</b></p>
      </LegalSection>
      <LegalSection title="1. 개인정보 수집·이용">
        <LegalTable
          headers={["항목", "목적", "보유·이용기간"]}
          rows={[["이름, 휴대전화번호, 이메일, 회원 유형(트레이너/학생), 요금제와 서비스 이용 기록", "이벤트·혜택 안내, 맞춤 정보 제공, 발송 결과 확인", "동의 철회 또는 회원 탈퇴 시까지. 동의와 철회 기록은 법적 의무 이행을 위해 필요한 기간 동안 보관"]]}
        />
      </LegalSection>
      <LegalSection title="2. 전송 방법">
        <p>문자메시지, 카카오톡 메시지, 이메일, 앱 또는 웹 푸시 알림으로 보낼 수 있습니다.</p>
      </LegalSection>
      <LegalSection title="3. 전송 내용">
        <DotList>
          <li>할인, 크레딧, 초대 보상 등 이벤트와 혜택 정보</li>
          <li>새로운 기능과 요금제, 제휴 서비스 소식</li>
          <li>트레이너 운영과 운동에 도움이 되는 정보</li>
        </DotList>
        <p>광고성 정보에는 제목이나 본문 앞에 (광고) 표시, 회사 이름과 연락처, 무료 수신거부 방법을 함께 적습니다. 별도 동의 없이 밤 9시부터 다음 날 아침 8시 사이에는 보내지 않습니다.</p>
        <p>PT 일정 요청·확정, 본인 인증, 결제·환불, 약관 변경처럼 서비스 이용에 꼭 필요한 안내는 수신동의와 관계없이 보냅니다.</p>
      </LegalSection>
      <LegalSection title="4. 동의 변경과 철회">
        <DotList>
          <li>내 정보의 ‘마케팅 정보 수신’에서 언제든지 동의하거나 철회할 수 있습니다.</li>
          <li>받은 메시지의 수신거부 방법이나 {COMPANY.email}로도 철회할 수 있습니다.</li>
          <li>회사는 동의나 철회를 처리한 결과를 14일 안에 알리고, 동의한 회원에게는 2년마다 수신동의 여부를 다시 확인합니다.</li>
        </DotList>
      </LegalSection>
      <LegalSection title="5. 문의">
        <p>개인정보 처리에 관한 자세한 내용은 <LegalLink doc="privacy">개인정보처리방침</LegalLink>을 확인하거나 {COMPANY.email}로 문의해 주세요.</p>
      </LegalSection>
    </>
  );
}
