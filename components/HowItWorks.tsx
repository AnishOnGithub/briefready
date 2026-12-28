import type { Label } from "@/lib/types";
import { CHECK_LIMIT } from "./CheckBadge";
import { LabelBadge } from "./LabelBadge";

const EXAMPLE: { label: Label; title: string }[] = [
  { label: "confirmed", title: "Contact form" },
  { label: "unclear", title: "Launch: “before Diwali”" },
  { label: "missing", title: "Budget" },
];

/** The three steps, each shown with a small piece of the product itself. */
export function HowItWorks() {
  return (
    <>
      <ol className="grid gap-4 md:grid-cols-3 md:grid-rows-[auto_1fr]">
        <Step n={1} title="Paste the request" text="An email, a chat message, notes from a call, or a whole WhatsApp or email conversation.">
          <p className="font-serif text-16">
            “We need a site with a <span className="mark mark-confirmed">contact form</span>, live <span className="mark mark-unclear">before Diwali</span>. What would it cost?”
          </p>
        </Step>
        <Step n={2} title="Review what it says" text="Each point is marked confirmed, unclear or missing, and links to the client’s own words.">
          <ul className="space-y-1.5">
            {EXAMPLE.map((e) => (
              <li key={e.label} className="flex items-center justify-between gap-2 text-13">
                <span className="truncate">{e.title}</span>
                <LabelBadge label={e.label} />
              </li>
            ))}
          </ul>
        </Step>
        <Step n={3} title="Send the questions" text="Copy a short, polite message that asks only for what you still need to quote.">
          <ol className="list-inside list-decimal space-y-1.5 text-13 marker:font-mono marker:text-muted">
            <li>What budget or range do you have in mind?</li>
            <li>What date must it be live by?</li>
          </ol>
        </Step>
      </ol>
      <p className="mt-4 max-w-prose text-13 text-muted">
        <span className="font-medium text-fg">“Check this”</span> marks a point where the AI and the fixed rules disagree, or where the label doesn’t fit the client’s words. {CHECK_LIMIT}
      </p>
    </>
  );
}

function Step({ n, title, text, children }: { n: number; title: string; text: string; children: React.ReactNode }) {
  return (
    <li className="grid gap-4 rounded-card border border-line bg-surface p-4 md:row-span-2 md:grid-rows-subgrid">
      <div>
        <h3 className="flex items-baseline gap-2 text-14 font-semibold">
          <span className="font-mono text-13 font-normal text-muted">{n}</span>
          {title}
        </h3>
        <p className="mt-1 text-13 text-muted">{text}</p>
      </div>
      <div className="rounded-control border border-line bg-canvas p-3">{children}</div>
    </li>
  );
}
