import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { isLiveHost, SITE, type PublicPath } from "./search-site";
import { planById, SUBSCRIPTION_PLANS } from "./subscription-plans";

export const onLiveSite = createIsomorphicFn()
  .server(() => isLiveHost(getRequestUrl().hostname))
  .client(() => isLiveHost(window.location.hostname));

const free = planById("free");
export const overview =
  "픽짐피티는 트레이너와 회원이 함께 쓰는 PT 예약·일정 관리 서비스예요. 회원이 예약 링크에서 가능한 시간을 여러 개 고르면, 픽짐피티가 시간표를 추천하고 트레이너가 최종 확정해요.";
export const pages = {
  "/": {
    title: "픽짐피티 | PT 예약 링크와 트레이너 시간표 자동 추천",
    description: overview,
  },
  "/pricing": {
    title: "픽짐피티 요금제 | PT 회원 수별 무료·유료 플랜 비교",
    description: `PT 회원 ${free.activeStudentLimit}명과 월 알림톡 ${free.monthlyAlimtalkLimit}건까지 무료예요. Free, Mini, Basic, Pro의 회원 한도와 알림톡 제공량, 월·연 구독료를 비교하세요.`,
  },
} satisfies Record<PublicPath, { title: string; description: string }>;

function structuredData(path: PublicPath) {
  const brand = { name: "픽짐피티", alternateName: "PickGymPT" };
  const publisher = { "@id": SITE + "/#organization" };
  const site = { "@id": SITE + "/#website" };
  const app = { "@id": SITE + "/#app" };
  const url = SITE + path;
  const graph: object[] = [
    { "@type": "Organization", ...publisher, ...brand, url: SITE + "/" },
    { "@type": "WebSite", ...site, ...brand, url: SITE + "/", inLanguage: "ko-KR", publisher },
    {
      "@type": "WebPage",
      url,
      name: pages[path].title,
      description: pages[path].description,
      inLanguage: "ko-KR",
      isPartOf: site,
      mainEntity: app,
    },
  ];
  graph.push({
    "@type": "WebApplication",
    ...app,
    ...brand,
    publisher,
    url: SITE + "/",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: overview,
    offers: SUBSCRIPTION_PLANS.map((plan) => ({
      "@type": "Offer",
      name: plan.name + " 월 구독",
      url: SITE + "/pricing",
      priceCurrency: "KRW",
      price: plan.monthlyPrice,
      description: `PT 회원 최대 ${plan.activeStudentLimit}명, 월 알림톡 ${plan.monthlyAlimtalkLimit}건`,
    })),
  });
  return { "@context": "https://schema.org", "@graph": graph };
}

export function publicHead(path: PublicPath, fallbackTitle: string) {
  if (!onLiveSite()) return { meta: [{ title: fallbackTitle }] };
  const { title, description } = pages[path];
  const url = SITE + path;
  return {
    links: [{ rel: "canonical", href: url }],
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "index, follow, max-image-preview:large" },
      { property: "og:url", content: url },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { "script:ld+json": structuredData(path) },
    ],
  };
}
