import type { DatabaseSync } from "node:sqlite";
import type { CoreOptions, Store, createUsageCore } from "./usage-core.js";
interface Access { db: DatabaseSync; sessionUserId: string; ownerId: string; spaceId: string }
export function sqliteStore(options: Access): Store;
export function createOwnerCore(options: Access & Omit<CoreOptions, "store">): ReturnType<typeof createUsageCore>;
