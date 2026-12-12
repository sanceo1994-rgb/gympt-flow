import coachingImage from "@/assets/landing-coaching.webp";
import { TITLE, WRAP } from "./ui";
import { ramp } from "./useScrollVars";

const SHADOW = "shadow-[0_24px_50px_-24px_rgba(92,58,40,0.5)]";
const RESPONSES = [
  ["김지원", true],
  ["이도현", true],
  ["최유나", false],
] as const;

const CARDS = [
  {
    tone: "bg-[#FFDCE8]",
    title: ["설치 없이,", "링크 하나로."],
    text: "회원은 링크를 열고 카카오로 로그인한 뒤, 되는 시간만 고르면 끝이에요.",
    art: (
      <div aria-hidden="true" className="grid h-full place-items-center p-6">
        <div
          className={`w-full max-w-[380px] rounded-[16px] bg-[#FEE500] p-5 text-[#191600] ${SHADOW}`}
        >
          <p className="text-[16px] font-semibold">다음 주 PT 시간을 골라주세요</p>
          <p className="mt-1 text-[14px] opacity-75">김코치 선생님이 보냈어요</p>
          <p className="mt-5 rounded-[9px] bg-white py-3 text-center text-[15px] font-bold">
            시간 고르러 가기
          </p>
        </div>
      </div>
    ),
  },
  {
    tone: "bg-[#FBE7D3]",
    title: ["흩어진 응답을", "한곳에서."],
    text: "누가 답했고 누가 아직인지 한눈에 보여요. 답이 없는 회원에게만 다시 알릴 수 있어요.",
    art: (
      <div aria-hidden="true" className="grid h-full place-items-center p-6">
        <ul className={`w-full max-w-[380px] rounded-[16px] bg-white px-5 py-1.5 ${SHADOW}`}>
          {RESPONSES.map(([name, answered], i) => (
            <li
              key={name}
              className={`flex h-[60px] items-center justify-between text-[16px] ${i ? "border-t border-[#F1E8DC]" : ""}`}
            >
              <span className="font-semibold">{name}</span>
              {answered ? (
                <span className="text-[14px] font-semibold text-[#B80049]">응답 완료</span>
              ) : (
                <span className="rounded-[7px] bg-[#FEE500] px-3 py-1.5 text-[14px] font-bold">
                  다시 알리기
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    ),
  },
  {
    tone: "bg-[#21171C] text-white",
    title: ["더 깊게,", "회원에게 집중."],
    text: "일정 맞추는 일은 가볍게. 자세 하나, 작은 변화 하나에 시간을 쓰세요.",
    art: (
      <img
        src={coachingImage}
        alt="트레이너가 회원의 덤벨 자세를 잡아주는 모습"
        width={1300}
        height={867}
        loading="lazy"
        className="h-full w-full object-cover object-[72%_30%]"
      />
    ),
  },
];

/** 카드가 차례로 쌓이고, 뒤로 간 카드는 조금씩 작아진다 */
export function Benefits() {
  return (
    <section data-scroll="pin" className="pb-[10svh] pt-[clamp(60px,8vw,110px)]">
      <div className={WRAP}>
        {CARDS.map((card, i) => (
          <div key={card.title[0]} className="sticky top-[12svh] pb-6">
            <article
              className={`grid h-[74svh] max-h-[680px] min-h-[430px] origin-top grid-rows-[auto_1fr] overflow-hidden rounded-[24px] will-change-transform md:grid-cols-2 md:grid-rows-1 ${card.tone}`}
              style={{
                transform: `translateY(${i * 14}px) scale(calc(1 - ${((CARDS.length - 1 - i) * 0.045).toFixed(3)} * ${ramp(i * 0.3 + 0.1, 0.95)}))`,
              }}
            >
              <div className="flex flex-col gap-5 p-6 sm:p-10">
                <h2 className={TITLE}>
                  {card.title[0]}
                  <br />
                  {card.title[1]}
                </h2>
                <p className="max-w-[26em] text-[16px] leading-relaxed opacity-80 [word-break:keep-all] sm:text-[18px]">
                  {card.text}
                </p>
              </div>
              <div className="min-h-0">{card.art}</div>
            </article>
          </div>
        ))}
      </div>
    </section>
  );
}
