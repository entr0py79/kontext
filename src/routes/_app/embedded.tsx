import { createFileRoute } from "@tanstack/react-router";
import { TabBar } from "@/components/shell/tab-bar-slot";
import { useEmbeddedApp } from "@/features/embedded/queries";
import { m } from "@/paraglide/messages";

/**
 * Die eingebundene App: Ihr Frame lebt neben den Seiten (features/embedded/embedded-host.tsx), die
 * Seite selbst zeigt nur, dass keine eingerichtet ist, mit der Tab-Leiste als Weg zurück am Handy.
 */
export const Route = createFileRoute("/_app/embedded")({ component: EmbeddedRoute });

function EmbeddedRoute() {
  if (useEmbeddedApp() !== null) return null;
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <main className="flex flex-1 items-center justify-center p-8 text-[14px] text-muted">
        {m.embedded_missing()}
      </main>
      <TabBar />
    </div>
  );
}
