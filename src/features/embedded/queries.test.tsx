/** useEmbeddedApp: die Frage an den Server, was er antwortet, und die Antwort der Demo. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handleApi } from "@/demo/api";
import { createStore } from "@/demo/store";
import { useEmbeddedApp } from "./queries";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const APPS = [
  { url: "https://ki.firma.test/chat?x=1", name: "KI" },
  { url: "http://10.0.0.5:8080/", name: "Mein Chat" },
];

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

const open = (client = newClient()) =>
  renderHook(useEmbeddedApp, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

const answering = (answer: () => Promise<Response>) => {
  const fetch = vi.fn((_input: string, _init?: RequestInit) => answer());
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

/** Bis die Frage beantwortet oder gescheitert ist. */
const settled = (client: QueryClient) =>
  waitFor(() =>
    expect(["success", "error"]).toContain(client.getQueryState(["embedded-app"])?.status),
  );

describe("useEmbeddedApp", () => {
  it.each(APPS)("REQ17 is undefined while asking, then $name", async (app) => {
    const fetch = answering(async () => Response.json({ app }));
    const { result } = open();
    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current).toEqual(app));
    expect(fetch.mock.calls).toEqual([["/api/embedded-app", { credentials: "same-origin" }]]);
  });

  it("REQ17 is null when there is no app", async () => {
    answering(async () => Response.json({ app: null }));
    const { result } = open();
    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current).toBeNull());
  });

  it("REQ17 asks once: the answer is kept", async () => {
    const fetch = answering(async () => Response.json({ app: APPS[0] }));
    const client = newClient();
    const first = open(client);
    await settled(client);
    first.unmount();
    expect(open(client).result.current).toEqual(APPS[0]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["status 500", async () => Response.json({ app: APPS[0] }, { status: 500 })],
    ["status 404", async () => new Response("Not found", { status: 404 })],
    ["a page instead of JSON", async () => new Response("<!doctype html><p>Kontext</p>")],
    ["no connection", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("REQ18 is null after %s", async (_, answer) => {
    answering(answer);
    const client = newClient();
    const { result } = open(client);
    await settled(client);
    await waitFor(() => expect(result.current).toBeNull());
  });

  it.each(APPS)("REQ18 asks again after a failure and finds $name", async (app) => {
    const client = newClient();
    answering(async () => new Response("", { status: 502 }));
    const first = open(client);
    await settled(client);
    first.unmount();
    answering(async () => Response.json({ app }));
    const { result } = open(client);
    await waitFor(() => expect(result.current).toEqual(app));
  });
});

describe("the demo", () => {
  it("REQ17 answers that it has no other app", async () => {
    const url = new URL("https://demo.test/api/embedded-app");
    const response = await handleApi(createStore(), new Request(url), url);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ app: null });
  });
});
