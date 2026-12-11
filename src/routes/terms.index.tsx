import { createFileRoute } from "@tanstack/react-router";
import { LegalDocumentView } from "@/components/LegalDocumentView";
import { LEGAL_DOCUMENTS } from "@/legal/documents";

export const Route = createFileRoute("/terms/")({
  head: () => ({ meta: [{ title: `${LEGAL_DOCUMENTS.terms.title} — 픽짐피티 PickGymPT` }] }),
  component: () => <LegalDocumentView docKey="terms" />,
});
