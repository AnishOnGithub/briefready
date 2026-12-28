"use client";

import { Check, Minus } from "lucide-react";
import { useState } from "react";
import { PLAN_FEATURES, PLANS, PRICE_NOTE } from "@/lib/plans";
import type { PlanState } from "@/lib/use-plan";
import { UsageMeter } from "./PlanChooser";
import { Badge } from "./ui/bits";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

export function PlansDialog({ open, onClose, plan }: { open: boolean; onClose: () => void; plan: PlanState }) {
  const [asked, setAsked] = useState(false);
  return (
    <>
      <Dialog open={open} onClose={onClose} title="Plans" description="Everything is open during the preview. This shows how it would be split later." wide>
        <div className="relative -mx-5 overflow-x-auto px-5">
          <table className="w-full border-collapse text-left text-12 sm:text-13">
            <thead>
              <tr className="align-top">
                <td className="w-2/5" />
                {PLANS.map((p) => (
                  <th key={p.id} scope="col" className="w-1/5 px-1.5 pb-4 font-normal sm:px-3">
                    <span className="flex flex-wrap items-center gap-x-2 text-14 font-semibold">
                      {p.name}
                      {p.id === "pro" && <Badge tone="confirmed">Free now</Badge>}
                    </span>
                    <span className="mt-1 block text-16 font-semibold sm:text-20">{p.price}</span>
                    <span className="block text-12 text-muted">{p.per || "always"}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PLAN_FEATURES.map((f) => (
                <tr key={f.name} className="border-t border-line align-top">
                  <th scope="row" className="py-3 pr-3 font-normal">
                    {f.name}
                  </th>
                  {PLANS.map((p) => {
                    const c = f.cells[p.id];
                    return (
                      <td key={p.id} className="px-1.5 py-3 sm:px-3">
                        {c === true ? (
                          <>
                            <Check size={16} className="text-confirmed" aria-hidden />
                            <span className="sr-only">Included</span>
                          </>
                        ) : c === false ? (
                          <>
                            <Minus size={16} className="text-muted" aria-hidden />
                            <span className="sr-only">Not included</span>
                          </>
                        ) : (
                          c
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-12 text-muted">{PRICE_NOTE}</p>
        <div className="mt-4 border-t border-line pt-4">
          <UsageMeter plan={plan} />
          {plan.openToAll && <p className="mt-2 text-13 text-muted">Preview access is on for everyone until 31 December 2026. You can switch it off to see how the Free plan works.</p>}
          <Button variant="primary" className="mt-4" onClick={() => setAsked(true)}>
            Upgrade to Pro
          </Button>
        </div>
      </Dialog>
      <Dialog open={asked} onClose={() => setAsked(false)} title="Upgrade to Pro">
        <p>Payments aren’t switched on yet. Pro is free during the preview.</p>
        <p className="mt-2 text-13 text-muted">Preview access removes the daily limit in this browser. There is nothing to pay and no card to enter.</p>
        <Button
          variant="primary"
          className="mt-4"
          onClick={() => {
            plan.setPreview(true);
            setAsked(false);
          }}
        >
          {plan.preview ? "Preview access is on" : "Turn on Preview access"}
        </Button>
      </Dialog>
    </>
  );
}
