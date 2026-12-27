import type { ReactElement } from "react";
import type { Dashboard, Locale, MeterActions, Theme } from "./index.js";
export function UsageMeter(props: { dashboard: Dashboard | null | undefined; actions?: MeterActions; theme?: Theme | "auto"; locale?: Locale; timeZone?: string; badge?: string; scheduled?: boolean; icons?: Record<string, string>; onDashboard?: (dashboard: Dashboard) => void }): ReactElement;
export function UsageWidget(props: { dashboard: Dashboard | null | undefined; size?: "small" | "medium" | "large"; theme?: Theme; fill?: boolean; icons?: Record<string, string>; locale?: Locale; timeZone?: string }): ReactElement;
