import { BriefReadyApp } from "@/components/BriefReadyApp";
import { readEvalSummary } from "@/lib/eval-summary";
import { proofLine } from "@/lib/proof";

export default function Page() {
  const tested = readEvalSummary();
  return <BriefReadyApp proof={tested ? proofLine(tested) : undefined} />;
}
