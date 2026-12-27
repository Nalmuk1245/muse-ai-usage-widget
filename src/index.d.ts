export type Percent = number;
export interface Limits { usedPercent: Percent; fiveHourUsedPercent?: Percent | null; resetAt?: string | null; fiveHourResetAt?: string | null; checkedAt: string; source?: string }
export interface Reading { checkedAt: string; usedPercent: Percent }
export interface Settings { autoUpdate: boolean; updateTime: string; hiddenPanels: ("ranking" | "candidates")[] }
export interface Dashboard {
  scope?: string; revision?: number; demo?: boolean;
  usage?: { usedPercent: Percent; resetAt?: string | null; checkedAt: string; source?: string; plan?: string | null; extraTokens?: string | number | null } | null;
  gpt?: Limits | null; claude?: Limits | null;
  history?: Reading[]; gptHistory?: Reading[]; claudeHistory?: Reading[];
  rankings?: { id: number | string; name: string; frequency?: string | null; weight: number; basis?: string | null; savingHint?: string | null }[];
  candidates?: { id: number; title: string; description?: string | null; impact?: string | null; status: "candidate" | "requested" | "completed" }[];
  settings?: Settings;
}
type Changed = Dashboard | { dashboard: Dashboard; changed: false };
type Result = Promise<Changed> | Changed;
export interface ManualUsage { confirmReplace?: boolean; usedPercent: Percent; resetAt?: string; fiveHourUsedPercent?: Percent; fiveHourResetAt?: string }
export interface MeterActions {
  reload?(): Promise<Dashboard>;
  saveMuseUsage?(v: ManualUsage): Result; clearMuseUsage?(): Result;
  refresh?(): Result; updateSettings?(settings: Settings): Result;
  saveGptUsage?(v: ManualUsage): Result; clearGptUsage?(): Result; saveClaudeUsage?(v: ManualUsage): Result; clearClaudeUsage?(): Result;
  requestScript?(id: number): Result; completeScript?(id: number): Result; resetCandidate?(id: number): Result;
}
export type Theme = "light" | "dark";
export type Locale = "ko" | "en";
export interface Service { id: string; name: string; source?: string; connected?: boolean; manual?: boolean; windows: Record<string, unknown> }
export interface MeterOptions { scheduled?: boolean; onDashboard?(dashboard: Dashboard): void; theme?: Theme | "auto"; locale?: Locale; timeZone?: string; badge?: string; now?: number; actions?: MeterActions; icons?: Record<string, string>; errors?: { museError?: boolean; gptError?: boolean; claudeError?: boolean }; confirm?(message: string): boolean }
export interface WidgetOptions { size?: "small" | "medium" | "large"; fill?: boolean; theme?: Theme; locale?: Locale; timeZone?: string; now?: number; icons?: Record<string, string> }
export function fromDashboard(d: Dashboard | null | undefined, errors?: MeterOptions["errors"]): { demo: boolean; services: Service[] };
export function renderUsageMeter(host: HTMLElement, dashboard: Dashboard | null | undefined, options?: MeterOptions): { update(next: Dashboard | null | undefined): void; destroy(): void };
export function renderUsageWidget(host: HTMLElement, data: { demo?: boolean; services: Service[] }, options?: WidgetOptions): void;
export function createActions(call: (name: string, input: object) => Promise<any>, options: { scope: string; revision?: number; available?: string[] }): MeterActions;
export function newerBlock<T extends { checkedAt?: string } | null | undefined>(current: T, incoming: T, now?: number): T | null;
export function remaining(usedPercent: Percent): number;
export const STALE_MINUTES: number;
export const LOW_REMAINING: number;
