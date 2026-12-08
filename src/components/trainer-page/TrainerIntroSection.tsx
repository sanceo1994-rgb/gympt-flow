import { Award, Camera, Instagram, MapPin, Megaphone, Pencil } from "lucide-react";
import type { ReactNode } from "react";

import { RichText } from "@/components/trainer-page/RichText";
import { TrainerRankBadge } from "@/components/TrainerRankBadge";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { cn } from "@/lib/utils";

type Props = {
  name: string;
  gym: string | null;
  gymMapUrl: string | null;
  avatarUrl: string | null;
  instagramUrl: string | null;
  intro: string | null;
  specs: string[];
  photos: string[];
  theme: { from: string; to: string };
  rank: 1 | 2 | 3 | null | undefined;
  announcement: string;
  isOwner: boolean;
  onEditPage: () => void;
  onEditPhotos: () => void;
  onEditAnnouncement: () => void;
};

/** Everything above the timetable: who the trainer is and what they announced. */
export function TrainerIntroSection({
  name,
  gym,
  gymMapUrl,
  avatarUrl,
  instagramUrl,
  intro,
  specs,
  photos,
  theme,
  rank,
  announcement,
  isOwner,
  onEditPage,
  onEditPhotos,
  onEditAnnouncement,
}: Props) {
  const showIntro = isOwner || !!intro;
  const showSpecs = isOwner || specs.length > 0;
  return (
    <>
      <div className="relative -mx-5 -mt-6 sm:mx-0 sm:mt-0">
        {photos.length > 0 ? (
          <PhotoGallery photos={photos} />
        ) : (
          <div
            className="h-36 sm:h-44 sm:rounded-[32px]"
            style={{
              background: `linear-gradient(120deg, color-mix(in oklab, ${theme.from} 26%, white), color-mix(in oklab, ${theme.to} 12%, white))`,
            }}
          />
        )}
        {isOwner && (
          <button
            id="tour-gallery-button"
            onClick={onEditPhotos}
            className="absolute right-4 top-4 inline-flex h-11 items-center gap-2 rounded-full bg-white/95 px-4 text-[14px] font-bold text-ink shadow-[0_6px_20px_rgba(0,0,0,0.12)] hover:bg-white"
          >
            <Camera className="h-4 w-4" /> 대표 사진
          </button>
        )}
      </div>

      <header className="relative -mt-12 sm:px-8">
        <div className="relative h-28 w-28">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={`${name} 트레이너`}
              className="h-full w-full rounded-[32px] bg-white object-cover ring-[6px] ring-white"
            />
          ) : (
            <div
              className="grid h-full w-full place-items-center rounded-[32px] text-[42px] font-black text-white ring-[6px] ring-white"
              style={{ background: theme.from }}
            >
              {name.charAt(0)}
            </div>
          )}
          {rank && <TrainerRankBadge rank={rank} />}
          <VerifiedBadge className="h-[38%] w-[38%]" />
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <h1 className="text-[32px] font-black leading-[1.15] tracking-[-0.04em] text-ink break-keep sm:text-[42px]">
              {name}{" "}
              <span className="text-[18px] font-bold tracking-tight text-ink/60 sm:text-[20px]">
                트레이너
              </span>
            </h1>
            {gym && (
              <p className="mt-2 flex items-center gap-1.5 text-[16px] font-medium text-ink/65">
                <MapPin className="h-4 w-4 shrink-0" />
                {gymMapUrl ? (
                  <a
                    href={gymMapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline-offset-4 hover:text-ink hover:underline"
                  >
                    {gym}
                  </a>
                ) : (
                  gym
                )}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {instagramUrl && (
              <a
                href={instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-surface-muted/70 px-5 text-[15px] font-bold text-ink hover:bg-surface-muted"
              >
                <Instagram className="h-[18px] w-[18px]" /> 인스타그램
              </a>
            )}
            {isOwner && (
              <button
                onClick={onEditPage}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-bold text-white hover:opacity-90"
              >
                <Pencil className="h-4 w-4" /> 내 소개 수정
              </button>
            )}
          </div>
        </div>
      </header>

      {(announcement || isOwner) && (
        <section className="mt-8 rounded-[28px] bg-primary/[0.07] px-6 py-6 sm:mx-8 sm:px-8 sm:py-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="inline-flex items-center gap-2 text-[15px] font-extrabold text-pink-700">
              <Megaphone className="h-[18px] w-[18px]" /> 공지
            </h2>
            {isOwner && (
              <button
                id="tour-announcement-button"
                onClick={onEditAnnouncement}
                className="-my-2 h-11 rounded-full px-3 text-[14px] font-bold text-pink-700 hover:bg-primary/10"
              >
                {announcement ? "수정" : "공지 쓰기"}
              </button>
            )}
          </div>
          <p
            className={cn(
              "mt-2 whitespace-pre-wrap break-keep leading-[1.6] [overflow-wrap:anywhere]",
              announcement
                ? "text-[18px] font-bold text-ink sm:text-[20px]"
                : "text-[16px] text-ink/65",
            )}
          >
            {announcement || "휴무나 이벤트 소식을 적으면 회원에게 바로 보여요."}
          </p>
        </section>
      )}

      {(showIntro || showSpecs) && (
        <div
          className={cn(
            "mt-12 grid gap-12 sm:px-8",
            showIntro && showSpecs && "lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-16",
          )}
        >
          {showIntro && (
            <section>
              <SectionTitle>소개</SectionTitle>
              {intro ? (
                <RichText value={intro} className="max-w-[62ch]" />
              ) : (
                <EmptyPrompt onClick={onEditPage} action="소개글 쓰기">
                  아직 소개글이 없어요. 어떤 트레이너인지 회원에게 알려주세요.
                </EmptyPrompt>
              )}
            </section>
          )}
          {showSpecs && (
            <section>
              <SectionTitle>성과·자격증</SectionTitle>
              {specs.length > 0 ? (
                <ul className="space-y-3.5">
                  {specs.map((spec) => (
                    <li
                      key={spec}
                      className="flex items-start gap-3 text-[16px] font-semibold leading-[1.5] text-ink break-keep [overflow-wrap:anywhere]"
                    >
                      <Award className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                      <span className="min-w-0">{spec}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyPrompt onClick={onEditPage} action="추가하기">
                  자격증이나 대회 성과를 보여주세요.
                </EmptyPrompt>
              )}
            </section>
          )}
        </div>
      )}
    </>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-5 text-[22px] font-black tracking-[-0.03em] text-ink">{children}</h2>;
}

function EmptyPrompt({
  children,
  action,
  onClick,
}: {
  children: ReactNode;
  action: string;
  onClick: () => void;
}) {
  return (
    <div>
      <p className="text-[16px] leading-[1.7] text-ink/65 break-keep">{children}</p>
      <button
        onClick={onClick}
        className="mt-4 h-11 rounded-full bg-primary/10 px-5 text-[15px] font-bold text-pink-700 hover:bg-primary/15"
      >
        {action}
      </button>
    </div>
  );
}

// Swiped one by one on phones; one large photo with the rest beside it on PC.
function PhotoGallery({ photos }: { photos: string[] }) {
  const [first, ...rest] = photos;
  return (
    <>
      <div className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] sm:hidden">
        {photos.map((url) => (
          <img key={url} src={url} alt="" className="h-72 w-full shrink-0 snap-center object-cover" />
        ))}
      </div>
      <div className="hidden h-[380px] gap-2 overflow-hidden rounded-[32px] sm:flex">
        <img src={first} alt="" className="h-full min-w-0 flex-[1.6] object-cover" />
        {rest.length > 0 && (
          <div
            className={cn(
              "grid min-w-0 flex-1 auto-rows-fr gap-2",
              rest.length > 2 && "grid-cols-2",
            )}
          >
            {rest.map((url, index) => (
              <img
                key={url}
                src={url}
                alt=""
                className={cn(
                  "h-full min-h-0 w-full object-cover",
                  rest.length === 3 && index === 2 && "col-span-2",
                )}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
