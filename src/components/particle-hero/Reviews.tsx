import { Star } from "lucide-react";

import { Reveal } from "@/components/Reveal";
import { MUTED, SECTION, TITLE, WRAP } from "./ui";

type Review = { role: "트레이너" | "회원"; name: string; rating: number; text: string };

/**
 * 실제 사용자에게 받은 후기만 넣는다 (게시 동의를 받고 이름은 "김○○"처럼 가린다).
 * 하나라도 채우면 아래 MOMENTS 대신 별점과 후기가 나온다.
 * 예: { role: "트레이너", name: "김○○", rating: 4.9, text: "받은 후기 원문" }
 */
const REVIEWS: Review[] = [];

const MOMENTS = [
  {
    role: "트레이너",
    title: "일요일 밤마다 카톡을 돌릴 때",
    text: "요청은 한 번만 보내면 돼요. 답이 모이면 겹치지 않는 시간표가 바로 나와요.",
  },
  {
    role: "트레이너",
    title: "갑자기 쉬어야 하는 시간이 생겼을 때",
    text: "그 칸만 닫으면 돼요. 남은 시간으로 시간표를 다시 짜드려요.",
  },
  {
    role: "회원",
    title: "퇴근 시간이 매주 다를 때",
    text: "되는 시간을 10분 단위로 여러 개 골라두세요. 선생님과 주고받을 필요가 없어요.",
  },
  {
    role: "회원",
    title: "바빠서 답이 늦었을 때",
    text: "선착순이 아니에요. 늦게 골라도 다른 회원과 똑같이 맞춰드려요.",
  },
] as const;

const CARD = "flex h-full flex-col rounded-[20px] bg-[#F6F0E7] p-6 sm:p-8";

function RoleTag({ role }: { role: Review["role"] }) {
  return (
    <span
      className={`rounded-[7px] px-2.5 py-1 text-[13px] font-bold ${role === "트레이너" ? "bg-[#21171C] text-white" : "bg-[#FFDCE8] text-[#B80049]"}`}
    >
      {role}
    </span>
  );
}

export function Reviews() {
  const real = REVIEWS.length > 0;
  return (
    <section className={SECTION}>
      <div className={WRAP}>
        <Reveal>
          <h2 className={TITLE}>
            {real ? "써본 분들이" : "이럴 때,"}
            <br />
            <span className="text-[#DB0058]">{real ? "남긴 이야기." : "확실히 편해져요."}</span>
          </h2>
        </Reveal>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-14">
          {real
            ? REVIEWS.map((review, i) => (
                <li key={i}>
                  <Reveal delay={(i % 2) * 90} className="h-full">
                    <figure className={CARD}>
                      <p className="flex items-center gap-1 text-[16px] font-bold tabular-nums">
                        <Star className="h-5 w-5 fill-[#F5146E] text-[#F5146E]" />
                        <span className="sr-only">별점</span> {review.rating}
                      </p>
                      <blockquote className="mt-4 text-[17px] leading-[1.75] [word-break:keep-all]">
                        {review.text}
                      </blockquote>
                      <figcaption className="mt-auto flex items-center gap-2.5 pt-6 text-[15px] font-semibold">
                        <RoleTag role={review.role} /> {review.name}
                      </figcaption>
                    </figure>
                  </Reveal>
                </li>
              ))
            : MOMENTS.map((moment, i) => (
                <li key={moment.title}>
                  <Reveal delay={(i % 2) * 90} className="h-full">
                    <div className={`${CARD} items-start`}>
                      <RoleTag role={moment.role} />
                      <h3 className="mt-5 text-[clamp(20px,2vw,25px)] font-semibold leading-[1.35] tracking-[-0.03em] [word-break:keep-all]">
                        {moment.title}
                      </h3>
                      <p
                        className={`mt-2.5 text-[16px] leading-[1.7] [word-break:keep-all] ${MUTED}`}
                      >
                        {moment.text}
                      </p>
                    </div>
                  </Reveal>
                </li>
              ))}
        </ul>
      </div>
    </section>
  );
}
