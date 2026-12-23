/** Settings of the Kontext server, read once from the environment and checked. */
import { parseNetwork } from "@speicherstadt/auth-security/ip";
import { z } from "zod";

const isValidNetwork = (value: string): boolean => {
  try {
    parseNetwork(value);
    return true;
  } catch {
    return false;
  }
};

/**
 * A secret of at least 32 characters that is no placeholder: deploy/.env.example's
 * "change-me-…" is long enough, and with it the sessions, Stalwart's tokens or the calls would
 * hang on a value anyone can read on GitHub.
 */
const secret = () =>
  z
    .string()
    .min(32)
    .refine((value) => !/change-me/i.test(value), {
      message: "noch der Platzhalter aus .env.example – `openssl rand -base64 48`",
    });

const optional = <T extends z.ZodType>(type: T) =>
  z.preprocess((v) => v || undefined, type.optional());

/**
 * Ob die eingebundene App einen anderen Hostnamen hat als Kontext: Cookies kennen weder Port noch
 * Schema, auf demselben bekäme sie also Kontexts Sitzung. Wahr auch ohne App und solange eine der
 * Adressen keine ist: Das meldet ihre eigene Prüfung. `canParse` zuerst, denn zod führt diese Prüfung
 * auch nach einem solchen Fehler aus, und `new URL` würfe dann einen nackten TypeError.
 */
const hasOwnHostname = (env: { EMBEDDED_APP_URL?: string; BETTER_AUTH_URL: string }): boolean => {
  const { EMBEDDED_APP_URL: app, BETTER_AUTH_URL: own } = env;
  if (!app || !URL.canParse(app) || !URL.canParse(own)) return true;
  return new URL(app).hostname !== new URL(own).hostname;
};

/**
 * Ohne Nutzer, Passwort, Abfrage und Fragment: Die Adresse steht ohne Sitzung unter
 * /api/embedded-app und wörtlich im Permissions-Policy. Auch ein "?" oder "#" ohne etwas dahinter,
 * das `URL` als leer meldet. Wahr, wenn es keine Adresse ist: Das meldet ihre eigene Prüfung.
 */
const isPlainAddress = (address: string): boolean => {
  if (!URL.canParse(address)) return true;
  const { username, password } = new URL(address);
  return !username && !password && !/[?#]/.test(address);
};

const settings = z.object({
  /** Where the server listens. */
  PORT: z.coerce.number().default(18090),
  /** Stalwart's HTTP listener, reached directly (not through Caddy). */
  STALWART_URL: z.url().default("http://127.0.0.1:18080"),
  /** The public address of Kontext, e.g. https://kontext.firma.de (cookies, passkeys later). */
  BETTER_AUTH_URL: z.url().default("http://localhost:5173"),
  /** At least 32 random characters; signs the session cookies and encrypts the Stalwart tokens. */
  BETTER_AUTH_SECRET: secret(),
  /** The SQLite file: sessions, tasks, chat, telephony and the rest of server/db/schema.ts. */
  DATABASE_PATH: z.string().default(".dev/server/kontext.db"),
  /** Sign-in attempts per minute and address (the e2e tests sign in far more often). */
  SIGN_IN_PER_MINUTE: z.coerce.number().default(10),
  /**
   * Vertraute Proxys für X-Forwarded-For (Adressen oder CIDR-Netze, kommagetrennt). Ohne Angabe
   * zählt genau ein Proxy aus Loopback oder privaten Netzen (Caddy im Container-Netz).
   */
  TRUSTED_PROXIES: z
    .string()
    .optional()
    .transform((value) =>
      value?.trim()
        ? value
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean)
        : undefined,
    )
    .refine(
      (networks) => !networks || (networks.length > 0 && networks.every(isValidNetwork)),
      "Adressen oder Netze wie 10.0.0.0/8, mit Komma getrennt",
    ),
  /**
   * Stalwart key for the Firmenverwaltung: an API key ("API_…") of an admin account, best limited
   * to the account permissions (see docs/installation.md), or "name:password". Without it the
   * Firmenverwaltung is off.
   */
  STALWART_ADMIN_KEY: z.preprocess((v) => v || undefined, z.string().optional()),
  /** Tests only: moves over IMAP may use any port and servers without TLS (the local Stalwart). */
  MAIL_SYNC_ALLOW_PLAIN: z.stringbool().default(false),
  /** DNS-over-HTTPS for the check of the domains' mail security (JSON API). */
  DOH_URL: z.url().default("https://cloudflare-dns.com/dns-query"),
  /**
   * More authorities whose S/MIME certificates count as trusted, besides those Bun brings
   * (Mozilla's list): a PEM file, e.g. the root of the Verwaltungs-PKI.
   */
  SMIME_ROOTS: z.preprocess((v) => v || undefined, z.string().optional()),
  /** Tests only: one-click unsubscribe to any address, inside the network, any certificate. */
  UNSUBSCRIBE_ANY_TARGET: z.stringbool().default(false),
  /** Tests only: subscribed calendars from any address, also http and inside the network. */
  CALENDAR_SUBSCRIBE_ANY_TARGET: z.stringbool().default(false),
  /** Tests only: push to any address, not only to the browsers' push services. */
  PUSH_ANY_ENDPOINT: z.stringbool().default(false),
  /** How often due Wiedervorlagen are brought back; tests make it short. */
  SNOOZE_TICK_MS: z.coerce.number().int().min(100).default(60_000),
  /** How often task reminders are looked for; tests make it short. */
  REMINDER_TICK_MS: z.coerce.number().int().min(100).default(60_000),
  /** How often mails a rule marked become tasks; tests make it short. */
  RULE_TASK_TICK_MS: z.coerce.number().int().min(100).default(60_000),
  /** Tests only: a stand-in for Microsoft's sign-in and Graph (dev/fake-graph.ts). */
  M365_LOGIN_URL: z.url().default("https://login.microsoftonline.com"),
  GRAPH_URL: z.url().default("https://graph.microsoft.com/v1.0"),
  /**
   * LiveKit for calls in the chat: its API as the Kontext server reaches it (http://livekit:7880),
   * and the key and secret both use (the secret at least 32 characters). Without them calls are off.
   */
  LIVEKIT_URL: z.preprocess((v) => v || undefined, z.url().optional()),
  LIVEKIT_API_KEY: z.preprocess((v) => v || undefined, z.string().optional()),
  LIVEKIT_API_SECRET: optional(secret()),
  /** Where browsers reach LiveKit, if not through Kontext's own address (/rtc via Caddy). */
  LIVEKIT_PUBLIC_URL: z.preprocess((v) => v || undefined, z.url().optional()),
  /**
   * Telephony: where the telephone boxes reach LiveKit SIP – the server's public name (default:
   * the host of BETTER_AUTH_URL) and SIP port (TCP).
   */
  PHONE_SIP_HOST: z.preprocess((v) => v || undefined, z.string().optional()),
  PHONE_SIP_PORT: z.coerce.number().default(5060),
  /**
   * Schreibzeug, the documents: where browsers reach it (https://dokumente.firma.de). With it Kontext
   * shows the module "Dokumente"; with the client secret too, Schreibzeug signs in through Kontext.
   */
  SCHREIBZEUG_URL: z.preprocess((v) => v || undefined, z.url().optional()),
  SCHREIBZEUG_CLIENT_ID: z.string().min(1).default("schreibzeug"),
  /** The secret Schreibzeug sends with the code (its OIDC_CLIENT_SECRET), at least 32 characters. */
  SCHREIBZEUG_CLIENT_SECRET: optional(secret()),
  /**
   * Eine weitere App, die Kontext in einem Frame zeigt: wo Browser sie erreichen. Ohne Angabe bleibt
   * alles, wie es ist. Ihr Name steht in der Navigation.
   */
  EMBEDDED_APP_URL: optional(
    z
      .url({ protocol: /^https?$/ })
      .refine(
        isPlainAddress,
        "nur die Adresse, ohne Nutzer, Passwort, Abfrage (?) und Fragment (#)",
      ),
  ),
  EMBEDDED_APP_NAME: z.preprocess(
    (v) => (typeof v === "string" && v.trim()) || undefined,
    z.string().max(20).default("App"),
  ),
  /**
   * Place suggestions for an appointment's "Ort": a Photon search address (komoot/photon, /api).
   * What people type there goes to it from the server; empty turns the suggestions off.
   */
  PLACES_URL: z.union([z.literal(""), z.url()]).default("https://photon.komoot.io/api/"),
  /** The built app (dist/); when set, the server delivers it too. Empty in dev (Vite does). */
  STATIC_DIR: z.string().optional(),
});

const schema = settings.refine(hasOwnHostname, {
  path: ["EMBEDDED_APP_URL"],
  message:
    "braucht eine eigene Adresse: einen anderen Hostnamen als Kontext, ein Port genügt nicht",
});

export type Env = z.infer<typeof schema>;

export const readEnv = (source: Record<string, string | undefined> = process.env): Env => {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new Error(`Einstellungen fehlen oder sind falsch:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
};
