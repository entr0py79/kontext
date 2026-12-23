/**
 * Die eingebundene App in der Navigation: ihr Platz in Leiste, Tab-Leiste und „Mehr“, und in der App-
 * Hülle (src/shell/app-shell.tsx) ihr Name vom Server und die Zifferntasten.
 */
import { cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { Bot } from "lucide-react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type NavFacts,
  NavFactsProvider,
  useMoreItems,
  useNavItems,
  usePhoneApps,
  useShortcutItems,
  useTabItems,
} from "@/components/shell/nav-items";
import { setTabChoice } from "@/components/shell/tab-bar-settings";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppShell } from "@/shell/app-shell";

const server = vi.hoisted(() => ({
  app: null as { url: string; name: string } | null,
  documents: null as string | null,
  navigate: vi.fn(),
}));
vi.mock("@/features/embedded/queries", () => ({ useEmbeddedApp: () => server.app }));
vi.mock("@/features/documents/queries", () => ({ useDocumentsUrl: () => server.documents }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => server.navigate,
  useRouterState: ({ select }: { select: (state: unknown) => unknown }) =>
    select({ location: { pathname: "/mail" } }),
}));
vi.mock("@/auth/auth", () => ({ useAuth: () => ({ logout: vi.fn() }) }));
vi.mock("@/auth/session", () => ({
  useSession: () => ({ data: { username: "jonas@weber.test" } }),
}));
vi.mock("@/shell/account-avatar", () => ({
  AccountAvatar: () => null,
  StorageSummary: () => null,
  storageText: () => "",
  useOwnQuota: () => null,
}));
vi.mock("@/components/shortcuts-dialog", () => ({ ShortcutsDialog: () => null }));
vi.mock("@/features/tour/tour", () => ({ Tour: () => null }));
vi.mock("@/features/documents/frame-store", () => ({ useFrameState: () => ({ unsaved: false }) }));
vi.mock("@/features/phone/queries", () => ({
  usePhone: () => ({ enabled: false, allowed: false }),
}));
vi.mock("@/features/notifications/app-badges", () => ({ useAppBadges: () => ({}) }));

afterEach(() => {
  cleanup();
  setTabChoice(null);
  server.app = null;
  server.documents = null;
  server.navigate.mockReset();
});

const CORE = ["/mail", "/calendar", "/contacts", "/tasks", "/chat"];
const OFF: NavFacts = { documents: false, phone: false, embedded: null };

const withFacts = <T,>(hook: () => T, facts: Partial<NavFacts>) =>
  renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <NavFactsProvider facts={{ ...OFF, ...facts }}>{children}</NavFactsProvider>
    ),
  }).result.current;

const paths = (items: readonly { to: string }[]) => items.map((item) => item.to);
const embeddedOf = (items: ReturnType<typeof useNavItems>) =>
  items.find((item) => item.to === "/embedded");

describe("useNavItems with an embedded app", () => {
  it("REQ13 puts it after Chat and before Documents", () => {
    const items = withFacts(useNavItems, { documents: true, embedded: "KI" });
    expect(paths(items)).toEqual([...CORE, "/embedded", "/documents"]);
    expect(embeddedOf(items)?.label()).toBe("KI");
  });

  it("REQ13 names it as set and gives it the Bot icon, without Documents too", () => {
    const items = withFacts(useNavItems, { embedded: "Mein Chat" });
    expect(paths(items)).toEqual([...CORE, "/embedded"]);
    expect(embeddedOf(items)?.label()).toBe("Mein Chat");
    expect(embeddedOf(items)?.icon).toBe(Bot);
  });

  it("REQ14 guard: is in none of the lists without an app", () => {
    const facts = { documents: true, phone: true };
    for (const hook of [useNavItems, usePhoneApps, useTabItems, useMoreItems]) {
      expect(paths(withFacts(hook, facts))).not.toContain("/embedded");
    }
  });

  it("REQ14 guard: is absent without a provider", () => {
    expect(paths(renderHook(useNavItems).result.current)).toEqual(CORE);
  });
});

describe("useShortcutItems", () => {
  it("REQ15 keeps Documents sixth and puts the app seventh", () => {
    const items = withFacts(useShortcutItems, { documents: true, phone: true, embedded: "KI" });
    expect(paths(items)).toEqual([...CORE, "/documents", "/embedded"]);
  });

  it("REQ15 makes the app sixth without Documents", () => {
    const items = withFacts(useShortcutItems, { embedded: "AI" });
    expect(paths(items)).toEqual([...CORE, "/embedded"]);
  });

  it("REQ15 has the apps of the rail without an app", () => {
    const items = withFacts(useShortcutItems, { documents: true });
    expect(paths(items)).toEqual([...CORE, "/documents"]);
  });
});

describe("the embedded app on the phone", () => {
  const facts = { documents: true, phone: true, embedded: "KI" };

  it("REQ16 waits under More with the default tab bar", () => {
    expect(paths(withFacts(useMoreItems, facts))).toEqual([
      "/contacts",
      "/embedded",
      "/documents",
      "/phone",
    ]);
    expect(paths(withFacts(useTabItems, facts))).not.toContain("/embedded");
  });

  it.each([
    [["/embedded", "/mail", "/calendar", "/chat"]],
    [["/mail", "/chat", "/embedded", "/documents"]],
  ])("REQ16 moves into the tab bar when chosen (%j)", (choice) => {
    setTabChoice(choice);
    expect(paths(withFacts(useTabItems, facts))).toEqual(choice);
    expect(paths(withFacts(useMoreItems, facts))).not.toContain("/embedded");
  });

  it("REQ14 guard: drops a chosen app that is no longer set up", () => {
    setTabChoice(["/embedded", "/mail", "/calendar", "/chat"]);
    expect(paths(withFacts(useTabItems, {}))).toEqual(["/mail", "/calendar", "/chat", "/tasks"]);
  });
});

describe("AppShell", () => {
  const renderShell = () =>
    render(
      <TooltipProvider>
        <AppShell>Seite</AppShell>
      </TooltipProvider>,
    );
  const rail = () => screen.getAllByRole("navigation", { name: "Apps" })[0]!;
  const press = (key: string) => fireEvent.keyDown(document.body, { key });
  const app = (name: string) => ({ url: "https://ki.firma.test", name });

  it.each(["KI", "Mein Chat"])("REQ13 shows %s from the server in the rail", (name) => {
    server.app = app(name);
    renderShell();
    const link = within(rail()).getByRole("link", { name });
    expect(link.getAttribute("href")).toBe("/embedded");
  });

  it("REQ15 opens Documents with 6 and the app with 7", () => {
    server.app = app("KI");
    server.documents = "https://dokumente.firma.test";
    renderShell();
    press("6");
    press("7");
    expect(server.navigate.mock.calls).toEqual([[{ to: "/documents" }], [{ to: "/embedded" }]]);
  });

  it("REQ15 opens the app with 6 without Documents", () => {
    server.app = app("KI");
    renderShell();
    press("6");
    expect(server.navigate.mock.calls).toEqual([[{ to: "/embedded" }]]);
  });

  it("REQ14 guard: has no entry and no seventh key without an app", () => {
    server.documents = "https://dokumente.firma.test";
    renderShell();
    press("7");
    expect(rail().querySelector('a[href="/embedded"]')).toBeNull();
    expect(server.navigate).not.toHaveBeenCalled();
  });
});
