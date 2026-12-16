export type Status = 'pass' | 'warn' | 'fail' | 'info' | 'skip';

export const CATEGORIES = {
  page: 'The page',
  security: 'Content Security Policy',
  discovery: 'Site key and discovery',
  mcp: 'MCP server',
  tools: 'Tool design',
} as const;
export type Category = keyof typeof CATEGORIES;

export interface CheckResult {
  id: string;
  category: Category;
  title: string;
  status: Status;
  detail: string;
  // A ready fix to copy, when there is one.
  fix?: string;
  fixLang?: 'html' | 'ts' | 'text' | 'http' | 'json';
  docs?: string;
}

export interface DoctorInput {
  url: string;
  mcpUrl?: string;
}

export interface Score {
  value: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  counts: Record<Status, number>;
}

export interface Report {
  id: string;
  input: DoctorInput;
  finalUrl: string;
  host: string;
  createdAt: string;
  durationMs: number;
  checks: CheckResult[];
  score: Score;
  summary: { sdk: string; mcpUrl?: string; tools: number; server?: string };
}

export type DoctorEvent =
  | { type: 'start'; url: string }
  | { type: 'step'; label: string }
  | { type: 'check'; check: CheckResult }
  | { type: 'done'; report: Report }
  | { type: 'error'; message: string };

export const DOCS = 'https://github.com/tensorpass/aiconnect#';
