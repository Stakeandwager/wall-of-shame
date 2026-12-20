import "server-only";
import { demonstrationVisible, getPool } from "@wos/backend";

export const db = () => getPool();
export const visibility = () => ({ includeDemonstration: demonstrationVisible() });
