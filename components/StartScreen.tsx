import { ArrowLeft, Play } from "lucide-react";
import type { ComponentProps } from "react";
import type { HealthState } from "@/lib/use-health";
import { SAMPLE_THREAD } from "@/lib/samples";
import { HowItWorks } from "./HowItWorks";
import { NotARequest } from "./Notices";
import { PlanChooser } from "./PlanChooser";
import { PrivacyNote } from "./PrivacyNote";
import { RequestInput } from "./RequestInput";
import { SampleChips } from "./SampleChips";
import { Button } from "./ui/button";

interface Props extends ComponentProps<typeof RequestInput> {
  health: HealthState;
  quick: boolean;
  chooser: Omit<ComponentProps<typeof PlanChooser>, "health">;
  /** Set when there is an earlier review to go back to. */
  onBack?: () => void;
  /** The text does not look like a project request. */
  doubtful: boolean;
  onAnyway: () => void;
  onDemo: () => void;
  /** Back from the demo: the keyboard returns to its button. */
  focusDemo?: boolean;
}

export function StartScreen({ onBack, onDemo, doubtful, onAnyway, focusDemo, chooser, health, quick, ...input }: Props) {
  return (
    <div className="mx-auto max-w-4xl">
      {onBack && (
        <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2.5 mb-4">
          <ArrowLeft size={14} aria-hidden /> Back to the last review
        </Button>
      )}
      <h1 className="text-28 font-semibold text-balance md:text-40">Find the gaps before you quote</h1>
      <p className="mb-6 mt-2 max-w-2xl text-16 text-muted md:mt-3">
        Paste a client’s request. See what it confirms, what is unclear and what is missing, with the questions to send back.
      </p>
      <PlanChooser {...chooser} health={health} />
      <div className="mt-4">
        <RequestInput {...input} />
      </div>
      {doubtful && (
        <div className="mt-4">
          <NotARequest onAnyway={onAnyway} />
        </div>
      )}
      <div className="mt-4">
        <SampleChips
          onPick={(s) => {
            input.setMode("single");
            input.onChange(s.text);
          }}
          onPickThread={() => {
            input.setMode("conversation");
            input.setThreadRaw(SAMPLE_THREAD);
          }}
        />
        <Button size="sm" onClick={onDemo} autoFocus={focusDemo} className="mt-3">
          <Play size={14} aria-hidden /> See what’s new in Round 3 (30 s)
        </Button>
      </div>
      {/* After the samples: its length depends on the kind of review, and nothing on screen should move for that. */}
      <div className="mt-4">
        <PrivacyNote id="privacy-note" health={health} quick={quick} />
      </div>
      <section id="how-it-works" aria-labelledby="how-title" className="mt-16 pb-8 md:mt-24">
        <h2 id="how-title" tabIndex={-1} className="mb-4 text-20 font-semibold focus:outline-none">
          How it works
        </h2>
        <HowItWorks />
      </section>
    </div>
  );
}
