import { ShieldCheck } from "lucide-react";
import { aiReady, type HealthState } from "@/lib/use-health";

/**
 * Where the text goes, above the input. The Gemini wording follows Google's Gemini API terms
 * (effective 23 March 2026) and must not claim more than they say. Until we know the server's
 * settings, the strictest version is shown.
 */
export function PrivacyNote({ id, health }: { id: string; health: HealthState }) {
  return (
    <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-3" id={id}>
      <ShieldCheck size={14} className="mt-0.5 shrink-0" aria-hidden />
      <span>
        <AiPart health={health} /> Our server never logs your text{health && !aiReady(health) ? "" : "; an AI review stays in its memory for about ten minutes"}. This tab keeps your work until you close it.
      </span>
    </p>
  );
}

function AiPart({ health }: { health: HealthState }) {
  if (health && !aiReady(health)) return <>Your text goes to our server for the rule-based review and is not sent to an AI.</>;
  if (health?.provider === "anthropic") return <>For the AI review, your text is sent to Anthropic&rsquo;s Claude API. Please don&rsquo;t paste confidential details.</>;
  const terms = (
    <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">
      Google&rsquo;s terms
    </a>
  );
  if (health?.tier === "paid")
    return (
      <>
        For the AI review, your text is sent to Google&rsquo;s Gemini API. Google keeps it for a limited time to check for misuse and doesn&rsquo;t use it to improve its products ({terms}). Please don&rsquo;t paste confidential details. For business use, 18 and over.
      </>
    );
  return (
    <>
      For the AI review, your text is sent to Google&rsquo;s Gemini API. On the free tier Google uses it to improve its products, and human reviewers may read it ({terms}).{" "}
      <strong className="font-medium text-ink-2">Please don&rsquo;t paste confidential or personal details.</strong> For business use, 18 and over.
    </>
  );
}
