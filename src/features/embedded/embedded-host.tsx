/**
 * Die eingebundene App (EMBEDDED_APP_URL) im Inhaltsbereich. Ein Frame, beim ersten Besuch angelegt
 * und behalten, während man anderswo ist, damit die App bleibt, wie sie war. Anders als bei den
 * Dokumenten gibt es keine Nachrichten zwischen den Seiten: Kontext gibt der App nichts mit.
 */
import { useRouterState } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { TabBar } from "@/components/shell/tab-bar-slot";
import { cn } from "@/lib/cn";
import { useEmbeddedApp } from "./queries";

export const EMBEDDED_PATH = "/embedded";

/** Neben den Seiten eingehängt (routes/_app.tsx); zu sehen ist der Frame nur unter /embedded. */
export const EmbeddedHost = (): ReactNode => {
  const app = useEmbeddedApp();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // Auch mit Schrägstrich am Ende: Die Route passt darauf und zeigt selbst nichts.
  const active = pathname === EMBEDDED_PATH || pathname === `${EMBEDDED_PATH}/`;
  const [visited, setVisited] = useState(active);
  useEffect(() => {
    if (active) setVisited(true);
  }, [active]);
  if (!app || !visited) return null;
  return (
    <main className={cn("min-w-0 flex-1 flex-col", active ? "flex" : "hidden")}>
      <iframe
        src={app.url}
        title={app.name}
        allow="clipboard-read; clipboard-write; microphone; fullscreen"
        className="min-h-0 w-full flex-1 border-0 bg-bg"
      />
      <TabBar />
    </main>
  );
};
