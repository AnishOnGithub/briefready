import { ShieldCheck } from "lucide-react";
import type { HealthState } from "@/lib/use-health";

/**
 * Where the text goes, above the input. The Gemini wording follows Google's Gemini API terms
 * (effective 23 March 2026) and must not claim more than they say. Until we know the server's
 * settings, the strictest version is shown.
 */
export function PrivacyNote({ id, health, quick }: { id: string; health: HealthState; quick: boolean }) {
  return (
    <p className="flex max-w-3xl items-start gap-2 text-13 text-muted" id={id}>
      <ShieldCheck size={14} className="mt-[3px] shrink-0" aria-hidden />
      <span>
        {quick ? (
          <>The quick check runs in your browser: your text is not sent anywhere. </>
        ) : (
          <>
            <AiPart health={health} /> Our server never logs your text; an AI review stays in its memory for about ten minutes.{" "}
          </>
        )}
        Files are read in your browser, and only their text is analysed. This tab keeps your work until you close it.
      </span>
    </p>
  );
}

function AiPart({ health }: { health: HealthState }) {
  if (health?.provider === "anthropic") return <>For the AI review, your text is sent to Anthropic&rsquo;s Claude API. Please don&rsquo;t paste confidential details.</>;
  const terms = (
    <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-fg">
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
      <strong className="font-medium text-fg">Please don&rsquo;t paste confidential or personal details.</strong> For business use, 18 and over.
    </>
  );
}
