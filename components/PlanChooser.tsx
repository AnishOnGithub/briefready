"use client";

import { RadioGroup } from "radix-ui";
import { FREE_AI_REVIEWS_PER_DAY, type ReviewPlan } from "@/lib/plans";
import type { HealthState } from "@/lib/use-health";
import type { PlanState } from "@/lib/use-plan";
import { Badge, ProChip } from "./ui/bits";
import { Button } from "./ui/button";
import { Switch } from "./ui/field";

interface Props {
  value: ReviewPlan;
  onChange: (p: ReviewPlan) => void;
  health: HealthState;
  plan: PlanState;
  onShowPlans: () => void;
}

/** Why the AI review cannot be chosen, or undefined when it can. */
export function whyNoAi(health: HealthState): string | undefined {
  if (health === null) return "The server can’t be reached, so only the quick check works right now.";
  if (health?.unavailable === "region") return "The AI review is not offered in your country yet.";
  if (health && !health.aiConfigured) return "The AI review is not set up on this server yet.";
  return undefined;
}

export function PlanChooser({ value, onChange, health, plan, onShowPlans }: Props) {
  const off = whyNoAi(health);
  return (
    <div>
      <RadioGroup.Root aria-label="Kind of review" value={value} onValueChange={(v) => onChange(v as ReviewPlan)} className="grid gap-3 sm:grid-cols-2">
        <Option value="quick" title="Quick check" chip={<Badge>Free</Badge>}>
          Rule-based and instant. Runs in your browser; nothing is sent to an AI.
        </Option>
        <Option value="full" title="Full AI review" chip={<ProChip />} ribbon="Free during preview" disabled={Boolean(off)}>
          {off ?? "Handles any wording, flags points to check, reads conversations and spots scope changes."}
        </Option>
      </RadioGroup.Root>
      {value === "full" && <UsageMeter plan={plan} onShowPlans={onShowPlans} />}
    </div>
  );
}

function Option({ value, title, chip, ribbon, disabled, children }: { value: ReviewPlan; title: string; chip: React.ReactNode; ribbon?: string; disabled?: boolean; children: React.ReactNode }) {
  return (
    <RadioGroup.Item
      value={value}
      disabled={disabled}
      aria-labelledby={`plan-${value}`}
      aria-describedby={`plan-${value}-text`}
      className="group flex items-start gap-3 rounded-card border border-line bg-surface p-4 text-left transition-colors hover:border-field disabled:cursor-not-allowed disabled:bg-canvas disabled:hover:border-line data-[state=checked]:border-accent data-[state=checked]:outline-1 data-[state=checked]:-outline-offset-1 data-[state=checked]:outline-accent focus-visible:outline-2! focus-visible:outline-offset-2!"
    >
      <span className="mt-[3px] flex size-4 shrink-0 items-center justify-center rounded-full border border-field group-data-[state=checked]:border-accent" aria-hidden>
        <span className="size-2 rounded-full bg-accent opacity-0 transition-opacity group-data-[state=checked]:opacity-100" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span id={`plan-${value}`} className="text-14 font-semibold">
            {title}
          </span>
          {chip}
          {ribbon && <Badge tone="confirmed">{ribbon}</Badge>}
        </span>
        <span id={`plan-${value}-text`} className="mt-1 block text-13 text-muted">
          {children}
        </span>
      </span>
    </RadioGroup.Item>
  );
}

/** Today's count and the switch that lifts it. Reaching the limit never stops anyone. */
export function UsageMeter({ plan, onShowPlans }: { plan: PlanState; onShowPlans?: () => void }) {
  const used = Math.min(plan.used, plan.limit);
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-13 text-muted">
        {plan.preview ? (
          <span>AI reviews: no daily limit</span>
        ) : (
          <span className="flex items-center gap-2">
            <span className="flex gap-0.5" aria-hidden>
              {Array.from({ length: plan.limit }, (_, i) => (
                <span key={i} className={`h-1.5 w-4 rounded-full transition-colors ${i < used ? "bg-accent" : "bg-line"}`} />
              ))}
            </span>
            AI reviews today: {used} of {plan.limit}
          </span>
        )}
        <label className="flex cursor-pointer items-center gap-2">
          <Switch checked={plan.preview} onCheckedChange={plan.setPreview} aria-label="Preview access" />
          Preview access
        </label>
        {onShowPlans && (
          <Button variant="ghost" size="sm" onClick={onShowPlans} className="-my-1 max-sm:-ml-2.5 sm:ml-auto">
            Compare plans
          </Button>
        )}
      </div>
      {plan.reached && (
        <p role="status" className="rise mt-3 rounded-control bg-accent-tint px-3 py-2.5 text-13">
          You’ve used today’s {FREE_AI_REVIEWS_PER_DAY} AI reviews. The next request gets the quick check. To keep using the AI today, turn on Preview access: it’s free.
        </p>
      )}
    </div>
  );
}
