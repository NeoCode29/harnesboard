export const FIXED_COLUMN_TITLES = [
  "Backlog",
  "To Do",
  "In Progress",
  "Review",
  "Done",
] as const;

export type FixedColumnTitle = (typeof FIXED_COLUMN_TITLES)[number];

export type ReportItemStatus = "CLAIMED" | "VERIFIED" | "REJECTED";

export interface ReportItem {
  id: string;
  rule: string;
  file: string;
  lines: string;
  status: ReportItemStatus;
  note?: string;
}

export const SESSION_COOKIE_NAME = "hb_session";
export const PAT_PREFIX = "hb_pat_";
