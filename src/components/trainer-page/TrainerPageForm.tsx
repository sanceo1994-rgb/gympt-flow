import { Check, ImagePlus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { OTTER_PRESETS, otterDataUrl } from "@/components/OtterPicker";
import { RichTextEditor } from "@/components/trainer-page/RichTextEditor";
import {
  MAX_INTRO_LENGTH,
  MAX_SPECS,
  MAX_SPEC_LENGTH,
  photoError,
  saveTrainerPage,
  type TrainerPageValues,
} from "@/lib/trainer-page";
import { cn } from "@/lib/utils";

const SUGGESTED_SPECS = [
  {
    title: "자격증",
    items: [
      "생활스포츠지도사 2급",
      "생활스포츠지도사 1급",
      "건강운동관리사",
      "NSCA-CPT",
      "NASM-CPT",
      "ACSM-CPT",
    ],
  },
  {
    title: "전문 분야",
    items: ["다이어트", "근력 향상", "체형 교정", "바디프로필", "통증·재활 운동", "식단 코칭"],
  },
];

const INTRO_PLACEHOLDER =
  "회원님께 나를 소개해 주세요.\n\n어떤 운동을 잘 가르치는지, 수업은 어떻게 진행하는지 적으면 좋아요.";

type Props = {
  userId: string;
  initial: TrainerPageValues;
  submitLabel: string;
  onSaved: (values: TrainerPageValues) => void;
  secondary: { label: string; onClick: () => void };
};

/** Photo, introduction and certificates. Used at signup and on the booking page. */
export function TrainerPageForm({ userId, initial, submitLabel, onSaved, secondary }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{ file: File; preview: string; presetId?: string } | null>(null);
  const [intro, setIntro] = useState({ value: initial.intro, length: 0 });
  const [specs, setSpecs] = useState(initial.specs);
  const [specDraft, setSpecDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const preview = photo?.preview;
    return () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    };
  }, [photo?.preview]);

  const avatar = photo?.preview ?? initial.avatar_url;

  const pickFile = (file: File) => {
    const problem = photoError(file);
    setError(problem);
    if (!problem) setPhoto({ file, preview: URL.createObjectURL(file) });
  };

  const pickPreset = (preset: (typeof OTTER_PRESETS)[number]) => {
    const preview = otterDataUrl(preset);
    const svg = decodeURIComponent(preview.slice(preview.indexOf(",") + 1));
    const file = new File([svg], `${preset.id}.svg`, { type: "image/svg+xml" });
    setPhoto({ file, preview, presetId: preset.id });
  };

  const withSpec = (list: string[], value: string) => {
    const spec = value.trim().slice(0, MAX_SPEC_LENGTH);
    return !spec || list.includes(spec) || list.length >= MAX_SPECS ? list : [...list, spec];
  };
  const addDraft = () => {
    setSpecs((list) => withSpec(list, specDraft));
    setSpecDraft("");
  };

  const submit = async () => {
    if (intro.length > MAX_INTRO_LENGTH) {
      setError(`소개글은 ${MAX_INTRO_LENGTH.toLocaleString()}자까지 쓸 수 있어요.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await saveTrainerPage(
        userId,
        {
          avatar_url: initial.avatar_url,
          intro: intro.value,
          // Typed but not added yet still counts.
          specs: withSpec(specs, specDraft),
        },
        photo?.file ?? null,
      );
      onSaved(saved);
    } catch (cause) {
      console.error("[trainer-page] save failed", cause);
      setError("저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-w-0 space-y-9 text-left">
      <Section title="프로필 사진" hint="직접 찍은 사진이면 회원이 더 편하게 느껴요.">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) pickFile(file);
            event.target.value = "";
          }}
        />
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="사진 올리기"
            className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-[28px] bg-primary/10 text-primary"
          >
            {avatar ? (
              <img src={avatar} alt="선택한 프로필 사진" className="h-full w-full object-cover" />
            ) : (
              <ImagePlus className="h-7 w-7" />
            )}
          </button>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-11 rounded-xl bg-ink px-4 text-[14px] font-bold text-white hover:opacity-90"
            >
              {avatar ? "다른 사진 올리기" : "사진 올리기"}
            </button>
            <div className="mt-3 flex gap-2" role="group" aria-label="수달 프로필 고르기">
              {OTTER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-label={`${preset.label} 수달`}
                  aria-pressed={photo?.presetId === preset.id}
                  onClick={() => pickPreset(preset)}
                  className={cn(
                    "h-10 w-10 rounded-full ring-offset-2 transition hover:scale-105",
                    photo?.presetId === preset.id && "ring-2 ring-primary",
                  )}
                >
                  <img src={otterDataUrl(preset)} alt="" className="h-full w-full rounded-full" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section title="소개글" hint="글씨를 선택한 뒤 버튼을 누르면 꾸밀 수 있어요.">
        <RichTextEditor
          initialValue={initial.intro}
          onChange={(value, length) => setIntro({ value, length })}
          maxLength={MAX_INTRO_LENGTH}
          placeholder={INTRO_PLACEHOLDER}
        />
      </Section>

      <Section title="성과·자격증" hint="해당하는 항목을 고르거나 직접 적어 주세요.">
        {specs.length > 0 && (
          <div className="mb-5 flex flex-wrap gap-2">
            {specs.map((spec) => (
              <button
                key={spec}
                type="button"
                aria-label={`${spec} 빼기`}
                onClick={() => setSpecs((list) => list.filter((item) => item !== spec))}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-primary/10 px-4 text-[14px] font-bold text-primary [overflow-wrap:anywhere]"
              >
                {spec} <X className="h-3.5 w-3.5 shrink-0" />
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <input
            value={specDraft}
            maxLength={MAX_SPEC_LENGTH}
            onChange={(event) => setSpecDraft(event.target.value)}
            onKeyDown={(event) => {
              // Enter also finishes a Korean character; that one must not submit.
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              addDraft();
            }}
            aria-label="성과나 자격증 직접 입력"
            placeholder="예: 2025 보디빌딩 대회 1위"
            className="h-12 min-w-0 flex-1 rounded-xl bg-surface-muted/70 px-4 text-[16px] text-ink outline-none transition placeholder:text-ink/40 focus:bg-white focus:ring-2 focus:ring-primary"
          />
          <button
            type="button"
            onClick={addDraft}
            disabled={!specDraft.trim() || specs.length >= MAX_SPECS}
            className="inline-flex h-12 shrink-0 items-center gap-1 rounded-xl bg-ink px-4 text-[14px] font-bold text-white disabled:opacity-30"
          >
            <Plus className="h-4 w-4" /> 추가
          </button>
        </div>
        {SUGGESTED_SPECS.map((group) => {
          const items = group.items.filter((item) => !specs.includes(item));
          if (!items.length) return null;
          return (
            <div key={group.title} className="mt-5">
              <p className="text-[13px] font-bold text-ink/55">{group.title}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {items.map((item) => (
                  <button
                    key={item}
                    type="button"
                    disabled={specs.length >= MAX_SPECS}
                    onClick={() => setSpecs((list) => withSpec(list, item))}
                    className="h-10 rounded-full bg-surface-muted/70 px-4 text-[14px] font-semibold text-ink transition hover:bg-surface-muted disabled:opacity-40"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </Section>

      <div>
        {error && (
          <p role="alert" className="mb-3 text-[14px] font-bold text-destructive">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={submit}
          disabled={saving}
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-[16px] font-extrabold text-white transition hover:brightness-105 disabled:opacity-50"
        >
          <Check className="h-5 w-5" /> {saving ? "저장 중..." : submitLabel}
        </button>
        <button
          type="button"
          onClick={secondary.onClick}
          disabled={saving}
          className="mt-2 h-12 w-full rounded-2xl text-[15px] font-bold text-ink/60 hover:bg-surface-muted/70"
        >
          {secondary.label}
        </button>
      </div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-[18px] font-extrabold text-ink">{title}</h3>
      <p className="mb-4 mt-1 text-[14px] text-ink/60">{hint}</p>
      {children}
    </section>
  );
}
