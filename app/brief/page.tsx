import type { Metadata } from "next";
import { SharedPage } from "@/components/SharedPage";

export const metadata: Metadata = {
  title: "Project brief · BriefReady",
  description: "A read-only project brief with the questions that are still open.",
  // A link is for the person it was sent to.
  robots: { index: false, follow: false },
};

/** The brief is in the link's fragment, which only the browser sees. The page itself is the same for everyone. */
export default function Page() {
  return <SharedPage />;
}
