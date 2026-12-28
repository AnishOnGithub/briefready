import type { Category, Label, Priority, ProjectType } from "./types";

export const CATEGORY_ORDER: Category[] = [
  "deliverables",
  "features",
  "content_responsibilities",
  "timeline",
  "budget",
  "technical",
  "acceptance",
  "constraints",
];

export const CATEGORY_NAMES: Record<Category, string> = {
  deliverables: "Deliverables",
  features: "Features",
  content_responsibilities: "Content & responsibilities",
  timeline: "Timeline",
  budget: "Budget",
  technical: "Technical / hosting",
  acceptance: "Acceptance criteria",
  constraints: "Constraints",
};

/** Default priority of an open item in this category when no checklist field says otherwise. */
export const CATEGORY_PRIORITY: Record<Category, Priority> = {
  deliverables: 1,
  features: 1,
  timeline: 1,
  budget: 1,
  content_responsibilities: 2,
  technical: 2,
  acceptance: 2,
  constraints: 3,
};

export const LABEL_NAMES: Record<Label, string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
};

export const PRIORITY_NAMES: Record<Priority, string> = {
  1: "Needed to quote",
  2: "Needed to start",
  3: "Nice to know",
};

export const PROJECT_TYPE_NAMES: Record<ProjectType, string> = {
  website: "Website",
  mobile_app: "Mobile app",
  online_store: "Online store",
  web_app: "Web app",
  design_branding: "Design / branding",
  content: "Content",
  other: "Other",
};
