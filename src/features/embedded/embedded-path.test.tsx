/**
 * /embedded mit Schrägstrich am Ende, mit dem echten Router: Seite und Frame wie in routes/_app.tsx.
 * embedded-host.test.tsx gibt den Pfad selbst vor und sähe nicht, was der Router daraus macht.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TabBarProvider } from "@/components/shell/tab-bar-slot";
import { m } from "@/paraglide/messages";
import { Route } from "@/routes/_app/embedded";
import { EmbeddedHost } from "./embedded-host";

const APP = { url: "https://ki.firma.test/", name: "KI" };

beforeEach(() => vi.stubGlobal("scrollTo", () => undefined));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = async (path: string, app: unknown) => {
  vi.stubGlobal("fetch", async () => Response.json({ app }));
  const root = createRootRoute({
    component: () => (
      <>
        <Outlet />
        <EmbeddedHost />
      </>
    ),
  });
  const embedded = Route.update({
    id: "/embedded",
    path: "/embedded",
    getParentRoute: () => root,
  } as never);
  const mail = createRoute({ getParentRoute: () => root, path: "/mail", component: () => null });
  const router = createRouter({
    routeTree: root.addChildren([embedded, mail]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TabBarProvider tabBar={<nav aria-label="Apps">Tabs</nav>}>
        <RouterProvider router={router as never} />
      </TabBarProvider>
    </QueryClientProvider>,
  );
  await act(async () => {});
  return router;
};

const shownFrame = () =>
  waitFor(() => {
    const frame = document.querySelector("iframe");
    expect(frame?.getAttribute("src")).toBe(APP.url);
    expect(frame?.closest("main")?.classList).not.toContain("hidden");
  });

describe("/embedded/", () => {
  it.each(["/embedded", "/embedded/"])("REQ28 shows the app when opened at %s", async (path) => {
    await open(path, APP);
    await shownFrame();
  });

  it("REQ28 shows the app when reached from another page", async () => {
    const router = await open("/mail", APP);
    await act(() => router.navigate({ href: "/embedded/" }));
    await shownFrame();
  });

  it("REQ28 says that no app is set up", async () => {
    await open("/embedded/", null);
    await screen.findByText(m.embedded_missing());
  });
});
