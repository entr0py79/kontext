/** Die eingebundene App vom Server (/api/embedded-app, server/embedded-app.ts). */
import { useQuery } from "@tanstack/react-query";

export type EmbeddedApp = { url: string; name: string };

const fetchApp = async (): Promise<EmbeddedApp | null> => {
  const response = await fetch("/api/embedded-app", { credentials: "same-origin" });
  if (!response.ok) throw new Error(String(response.status));
  return ((await response.json()) as { app: EmbeddedApp | null }).app;
};

/** Die App; null, wenn es keine gibt oder der Server nicht geantwortet hat; undefined beim Fragen. */
export const useEmbeddedApp = (): EmbeddedApp | null | undefined => {
  const { data, isError } = useQuery({
    queryKey: ["embedded-app"],
    queryFn: fetchApp,
    staleTime: Number.POSITIVE_INFINITY,
  });
  // Der Fehler bleibt einer, statt zur Antwort null zu werden: Nach ihm wird neu gefragt.
  return isError ? null : data;
};
