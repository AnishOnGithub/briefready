import type { ComponentProps } from "react";
import { Button } from "./ui/button";
import { Tooltip } from "./ui/tooltip";

export const CANNOT_AGREE = "Confirm at least one point first. There is nothing to agree on yet.";

/** Off while no point is Confirmed, and says why. It stays reachable by keyboard, so the reason does too. */
export function AgreeButton({ ready, ...props }: { ready: boolean } & ComponentProps<typeof Button>) {
  if (ready) return <Button size="sm" {...props} />;
  return (
    <Tooltip text={CANNOT_AGREE}>
      <Button size="sm" aria-disabled {...props} />
    </Tooltip>
  );
}
