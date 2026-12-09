import { createFileRoute, notFound } from "@tanstack/react-router";
import { LegalDocumentView } from "@/components/LegalDocumentView";
import { LEGAL_DOCUMENTS } from "@/legal/documents";

export const Route = createFileRoute("/marketing/$version")({
  beforeLoad: ({ params }) => {
    if (!LEGAL_DOCUMENTS.marketing.versions.some((item) => String(item.no) === params.version)) throw notFound();
  },
  head: ({ params }) => ({
    meta: [{ title: `${LEGAL_DOCUMENTS.marketing.title} (버전 ${params.version}) — 픽짐피티 PickGymPT` }],
  }),
  component: function Version() {
    const { version } = Route.useParams();
    return <LegalDocumentView docKey="marketing" versionNo={Number(version)} />;
  },
});
