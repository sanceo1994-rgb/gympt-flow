import { createFileRoute } from "@tanstack/react-router";
import { LegalDocumentView } from "@/components/LegalDocumentView";
import { LEGAL_DOCUMENTS } from "@/legal/documents";

export const Route = createFileRoute("/refund/")({
  head: () => ({ meta: [{ title: `${LEGAL_DOCUMENTS.refund.title} — 픽짐피티 PickGymPT` }] }),
  component: () => <LegalDocumentView docKey="refund" />,
});
