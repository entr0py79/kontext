// @vitest-environment node
/**
 * Die eingebundene App: was der Server dem Browser über sie sagt (embedded-app.ts), und dass
 * createApp Route und Richtlinie verdrahtet. Anmeldung und die Module sind hier Attrappen: ohne
 * bun:sqlite und ohne Stalwart.
 */
import type { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { embeddedAppOf } from "./embedded-app";
import { readEnv } from "./env";

vi.mock("./db", async () => ({
  schema: { ...(await import("./db/schema")), ...(await import("./db/oauth-schema")) },
}));
vi.mock("./wiring/sign-in", () => ({
  createSignIn: async () => ({ db: {}, auth: {}, grants: {}, documents: null }),
  // Eine Seite, an der die Richtlinie der App zu sehen ist.
  mountSignIn: (app: Hono) => app.get("/seite", (c) => c.html("<p>Seite</p>")),
}));
vi.mock("./wiring/agents", () => ({ mountAgents: async () => ({}) }));
vi.mock("./wiring/calls", () => ({ mountCalls: async () => undefined }));
vi.mock("./wiring/chat", () => ({ createChat: () => ({}), mountChat: () => undefined }));
vi.mock("./wiring/company", () => ({ mountCompany: async () => null }));
vi.mock("./wiring/encryption", () => ({ mountEncryption: () => undefined }));
vi.mock("./wiring/mail", () => ({
  mountCategories: () => undefined,
  mountExternalAccounts: async () => undefined,
  mountInvitations: async () => undefined,
  mountMailHelpers: () => undefined,
}));
vi.mock("./wiring/push", () => ({ mountPush: async () => ({}) }));
vi.mock("./wiring/tasks", () => ({ mountDav: () => undefined, mountTasks: () => ({}) }));

const SECRET = "x".repeat(48);
const APPS = [
  { url: "https://ki.firma.test/chat?x=1", name: "KI", origin: "https://ki.firma.test" },
  { url: "http://10.0.0.5:8080/", name: "Mein Chat", origin: "http://10.0.0.5:8080" },
];

const serverWith = async (settings: Record<string, string>) =>
  (await createApp(readEnv({ BETTER_AUTH_SECRET: SECRET, ...settings }))).app;

const appWith = (url: string, name: string) =>
  serverWith({ EMBEDDED_APP_URL: url, EMBEDDED_APP_NAME: name });

describe("embeddedAppOf", () => {
  it.each(APPS)("REQ9 gives the address as set and the name ($name)", ({ url, name }) => {
    expect(embeddedAppOf({ EMBEDDED_APP_URL: url, EMBEDDED_APP_NAME: name })).toEqual({
      url,
      name,
    });
  });

  it.each(["App", "KI"])("REQ9 is null without an address, also with the name %s", (name) => {
    expect(embeddedAppOf({ EMBEDDED_APP_URL: undefined, EMBEDDED_APP_NAME: name })).toBeNull();
  });
});

describe("GET /api/embedded-app", () => {
  it.each(APPS)("REQ9 answers without a session with $name", async ({ url, name }) => {
    const response = await (await appWith(url, name)).request("/api/embedded-app");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ app: { url, name } });
  });

  it("REQ9 answers { app: null } without an app", async () => {
    const response = await (await serverWith({})).request("/api/embedded-app");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ app: null });
  });
});

describe("the policy on the server's pages", () => {
  const frameSrc = async (app: Hono) =>
    (await app.request("/seite")).headers
      .get("content-security-policy")
      ?.split("; ")
      .find((directive) => directive.startsWith("frame-src"));

  it.each(APPS)("REQ10 lets the pages frame $origin", async ({ url, name, origin }) => {
    expect(await frameSrc(await appWith(url, name))).toBe(`frame-src 'self' blob: ${origin}`);
  });

  it("REQ10 guard: names no other frame without an app", async () => {
    expect(await frameSrc(await serverWith({}))).toBe("frame-src 'self' blob:");
  });
});
