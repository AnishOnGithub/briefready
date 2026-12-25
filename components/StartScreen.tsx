import { ArrowLeft } from "lucide-react";
import type { ComponentProps } from "react";
import { SAMPLE_THREAD } from "@/lib/samples";
import { HowItWorks } from "./HowItWorks";
import { PlanChooser } from "./PlanChooser";
import { RequestInput } from "./RequestInput";
import { SampleChips } from "./SampleChips";
import { Button } from "./ui/button";

interface Props extends ComponentProps<typeof RequestInput> {
  chooser: Omit<ComponentProps<typeof PlanChooser>, "health">;
  /** Set when there is an earlier review to go back to. */
  onBack?: () => void;
}

export function StartScreen({ onBack, chooser, ...input }: Props) {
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
      <PlanChooser {...chooser} health={input.health} />
      <div className="mt-4">
        <RequestInput {...input} />
      </div>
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
