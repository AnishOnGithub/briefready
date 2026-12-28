import { BriefReadyApp } from "@/components/BriefReadyApp";
import { buildExample } from "@/lib/example";
import { readEvalSummary } from "@/lib/eval-summary";
import { proofLine } from "@/lib/proof";

/** Read by the rules once, when the page is built. */
const example = buildExample();

export default function Page() {
  const tested = readEvalSummary();
  return <BriefReadyApp example={example} proof={tested ? proofLine(tested) : undefined} />;
}
