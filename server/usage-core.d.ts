export interface Store { get(key: string): unknown; set(key: string, value: unknown): unknown; transaction<T>(fn: () => Promise<T>): Promise<T> }
export class UsageError extends Error { code: string; constructor(message: string, code?: string) }
type Provider = () => Promise<{ usedPercent: number; checkedAt: string; resetAt?: string | null; plan?: string | null; extraTokens?: string | number | null; source?: string }>;
export interface CoreOptions { store: Store; readMuseUsage?: Provider; readDemoUsage?: Provider; demoData?: () => object | Promise<object>; now?: () => number }
export function createUsageCore(options: CoreOptions): { actionNames: string[]; run(name: string, input?: unknown): Promise<any> };
export function memoryStore(): Store;
export const DEFAULT_SETTINGS: {autoUpdate: boolean; updateTime: string; hiddenPanels: string[]};
