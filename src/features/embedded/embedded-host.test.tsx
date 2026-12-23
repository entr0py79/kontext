/**
 * Der Frame der eingebundenen App (embedded-host.tsx) und die Seite /embedded
 * (routes/_app/embedded.tsx). Der Server ist ein Platzhalter für fetch, der Pfad kommt aus `page`.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { type ComponentType, type ReactNode, Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TabBarProvider } from "@/components/shell/tab-bar-slot";
import { m } from "@/paraglide/messages";
import { Route } from "@/routes/_app/embedded";
import { EMBEDDED_PATH, EmbeddedHost } from "./embedded-host";

const page = vi.hoisted(() => ({ pathname: "/mail", navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => page.navigate,
  useRouterState: ({ select }: { select: (state: unknown) => unknown }) =>
    select({ location: { pathname: page.pathname } }),
}));

const APPS = [
  { url: "https://ki.firma.test/chat?x=1#neu", name: "KI" },
  { url: "http://10.0.0.5:8080/", name: "Mein Chat" },
];
const KI = APPS[0]!;

let client: QueryClient;
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  page.navigate.mockReset();
});

const serverHas = (app: unknown) => vi.stubGlobal("fetch", async () => Response.json({ app }));

/** Die Antwort des Servers zurückhalten, bis der Test sie gibt. */
const heldAnswer = () => {
  const held = {} as { answer: (app: unknown) => void };
  const response = new Promise<Response>((ok) => {
    held.answer = (app) => ok(Response.json({ app }));
  });
  vi.stubGlobal("fetch", () => response);
  return held;
};

const tree = (children: ReactNode) => (
  <QueryClientProvider client={client}>
    <TabBarProvider tabBar={<nav aria-label="Apps">Tabs</nav>}>{children}</TabBarProvider>
  </QueryClientProvider>
);

/** Die App an diesem Pfad; `go` wechselt die Seite. */
const open = (pathname: string) => {
  page.pathname = pathname;
  const view = render(tree(<EmbeddedHost />));
  const go = (next: string) => {
    page.pathname = next;
    view.rerender(tree(<EmbeddedHost />));
  };
  return { ...view, go };
};

const answered = () =>
  waitFor(() =>
    expect(["success", "error"]).toContain(client.getQueryState(["embedded-app"])?.status),
  );
/** Die Antwort liegt schon vor, gleich wann der Host fragt. */
const known = (app: unknown) => client.setQueryData(["embedded-app"], app);
const frame = () => document.querySelector("iframe");
const shownFrame = () =>
  waitFor(() => {
    expect(frame()).not.toBeNull();
    return frame()!;
  });
const classes = (element: Element) => [...element.closest("main")!.classList];

describe("EmbeddedHost", () => {
  it.each(["/mail", "/documents", "/settings"])("REQ19 makes no frame on %s", async (path) => {
    serverHas(KI);
    known(KI);
    const { container } = open(path);
    await act(async () => {});
    expect(container.innerHTML).toBe("");
  });

  it.each([
    ["there is none", async () => Response.json({ app: null })],
    ["the server fails", async () => new Response("", { status: 500 })],
  ])("REQ19 shows nothing on /embedded when %s", async (_, answer) => {
    vi.stubGlobal("fetch", answer);
    const { container } = open("/embedded");
    await answered();
    expect(container.innerHTML).toBe("");
  });

  it.each(APPS)("REQ20 frames $name as set, without a sandbox", async (app) => {
    serverHas(app);
    open("/embedded");
    const iframe = await shownFrame();
    expect(document.querySelectorAll("iframe")).toHaveLength(1);
    expect(iframe.getAttribute("src")).toBe(app.url);
    expect(iframe.getAttribute("title")).toBe(app.name);
    expect(iframe.getAttribute("allow")).toBe(
      "clipboard-read; clipboard-write; microphone; fullscreen",
    );
    expect(iframe.hasAttribute("sandbox")).toBe(false);
  });

  it("REQ20 shows the frame in a main with the tab bar below", async () => {
    serverHas(KI);
    open("/embedded");
    const iframe = await shownFrame();
    const main = screen.getByRole("main");
    expect(main.firstElementChild).toBe(iframe);
    expect(main.lastElementChild).toBe(screen.getByRole("navigation", { name: "Apps" }));
    expect(classes(iframe)).toContain("flex");
    expect(classes(iframe)).not.toContain("hidden");
  });

  it.each(["/mail", "/calendar"])("REQ21 keeps the frame, hidden, while on %s", async (other) => {
    serverHas(KI);
    const view = open("/embedded");
    const iframe = await shownFrame();
    view.go(other);
    expect(frame()).toBe(iframe);
    expect(classes(iframe)).toContain("hidden");
    view.go("/embedded");
    expect(frame()).toBe(iframe);
    expect(classes(iframe)).not.toContain("hidden");
  });

  it("REQ21 makes the frame on the first visit from another page and keeps it", async () => {
    serverHas(KI);
    known(KI);
    const view = open("/mail");
    expect(frame()).toBeNull();
    view.go(EMBEDDED_PATH);
    const iframe = await shownFrame();
    view.go("/mail");
    expect(frame()).toBe(iframe);
    expect(classes(iframe)).toContain("hidden");
  });

  it("REQ22 listens for no messages from the frame", async () => {
    const listen = vi.spyOn(window, "addEventListener");
    serverHas(KI);
    open("/embedded");
    await shownFrame();
    expect(listen.mock.calls.map(([type]) => type)).not.toContain("message");
  });

  it.each(APPS)("REQ23 keeps $name hidden when it answers after leaving", async (app) => {
    const server = heldAnswer();
    const view = open("/embedded");
    view.go("/mail");
    expect(frame()).toBeNull();
    await act(async () => server.answer(app));
    const iframe = await shownFrame();
    expect(classes(iframe)).toContain("hidden");
    expect(page.pathname).toBe("/mail");
    expect(page.navigate).not.toHaveBeenCalled();
  });
});

describe("the page /embedded", () => {
  const visit = async () => {
    const Page = Route.options.component as ComponentType & { preload?: () => Promise<void> };
    // Der Build lädt die Seite erst beim Besuch; ohne das Warten wäre sie auch mit App leer.
    await Page.preload?.();
    return render(
      tree(
        <Suspense>
          <Page />
        </Suspense>,
      ),
    );
  };

  it("REQ26 says in a main that no app is set up, with the tab bar below", async () => {
    serverHas(null);
    await visit();
    const notice = await screen.findByText(m.embedded_missing());
    expect(notice.textContent).toBe("Auf diesem Server ist keine weitere App eingebunden.");
    expect(notice.closest("main")).not.toBeNull();
    screen.getByRole("navigation", { name: "Apps" });
  });

  it.each(APPS)("REQ26 shows nothing of its own when there is $name", async (app) => {
    serverHas(app);
    const { container } = await visit();
    await answered();
    await waitFor(() => expect(container.innerHTML).toBe(""));
  });

  it("REQ26 shows nothing while asking", async () => {
    heldAnswer();
    const { container } = await visit();
    await act(async () => {});
    await waitFor(() => expect(client.getQueryState(["embedded-app"])).toBeDefined());
    expect(container.innerHTML).toBe("");
  });
});
