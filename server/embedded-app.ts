/** Die eingebundene App (EMBEDDED_APP_URL), wie der Browser sie erfährt (/api/embedded-app). */
import type { Env } from "./env";

export type EmbeddedApp = { url: string; name: string };

/** Adresse, wie eingestellt, und Name; null ohne Adresse. */
export const embeddedAppOf = (
  env: Pick<Env, "EMBEDDED_APP_URL" | "EMBEDDED_APP_NAME">,
): EmbeddedApp | null =>
  env.EMBEDDED_APP_URL ? { url: env.EMBEDDED_APP_URL, name: env.EMBEDDED_APP_NAME } : null;
