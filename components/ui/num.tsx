import type { CSSProperties } from "react";

/** A whole number that counts to its new value. `enter`: up from zero the first time. Screen readers get the number itself. */
export function Num({ value, suffix = "", enter }: { value: number; suffix?: "" | "%"; enter?: boolean }) {
  return (
    <>
      <span aria-hidden className={`num ${enter ? "num-enter" : ""} ${suffix ? "num-pct" : ""}`} style={{ "--n": value } as CSSProperties} />
      <span className="sr-only">
        {value}
        {suffix}
      </span>
    </>
  );
}
