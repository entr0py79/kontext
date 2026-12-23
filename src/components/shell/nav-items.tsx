import {
  Bot,
  CalendarDays,
  FileText,
  ListChecks,
  Mail,
  MessagesSquare,
  Phone,
  Users,
} from "lucide-react";
import { createContext, type ReactNode, useContext } from "react";
import { useTabChoice } from "@/components/shell/tab-bar-settings";
import { moreModules, tabBarModules } from "@/lib/tab-bar";
import { m } from "@/paraglide/messages";

/** The apps of the core suite, in the order of the rail (and of the shortcuts 1–5). */
export const NAV_ITEMS = [
  { to: "/mail", label: m.nav_mail, icon: Mail },
  { to: "/calendar", label: m.nav_calendar, icon: CalendarDays },
  { to: "/contacts", label: m.nav_contacts, icon: Users },
  { to: "/tasks", label: m.nav_tasks, icon: ListChecks },
  { to: "/chat", label: m.nav_chat, icon: MessagesSquare },
] as const;

/** Documents (Schreibzeug), the sixth app, where the server has it (shortcut 6). */
const DOCUMENTS_ITEM = { to: "/documents", label: m.nav_documents, icon: FileText } as const;

/** Telephony, for whoever may telephone through the box (in the rail below the apps). */
const PHONE_ITEM = { to: "/phone", label: m.nav_phone, icon: Phone } as const;

/** Die eingebundene App unter ihrem Namen, wo der Server eine hat. */
const embeddedItem = (name: string) => ({ to: "/embedded", label: () => name, icon: Bot }) as const;

export type NavItem =
  | (typeof NAV_ITEMS)[number]
  | typeof DOCUMENTS_ITEM
  | typeof PHONE_ITEM
  | ReturnType<typeof embeddedItem>;

/**
 * What the features say about the apps this person has: documents where the server has them, the
 * telephone for whoever may telephone through the box, the name of the embedded app (null without
 * one). The app shell (src/shell) provides it, so that the navigation needs no feature and the
 * settings can show it.
 */
export type NavFacts = { documents: boolean; phone: boolean; embedded: string | null };

const NavFactsContext = createContext<NavFacts>({
  documents: false,
  phone: false,
  embedded: null,
});

export const NavFactsProvider = ({ facts, children }: { facts: NavFacts; children: ReactNode }) => (
  <NavFactsContext.Provider value={facts}>{children}</NavFactsContext.Provider>
);

/** "Telefon" in the rail and on the phone, for whoever may telephone through the box. */
export const usePhoneNav = (): boolean => useContext(NavFactsContext).phone;

/** Dokumente und die eingebundene App, je als Liste: leer, wo es sie nicht gibt. */
const useExtraItems = () => {
  const { documents, embedded } = useContext(NavFactsContext);
  return {
    documents: documents ? [DOCUMENTS_ITEM] : [],
    embedded: embedded === null ? [] : [embeddedItem(embedded)],
  };
};

/** The apps of the rail: the core suite, then the embedded app and documents when there are. */
export const useNavItems = (): readonly NavItem[] => {
  const { documents, embedded } = useExtraItems();
  return [...NAV_ITEMS, ...embedded, ...documents];
};

/** Dieselben Apps für die Zifferntasten, die eingebundene zuletzt: So bleibt die 6 bei Dokumenten. */
export const useShortcutItems = (): readonly NavItem[] => {
  const { documents, embedded } = useExtraItems();
  return [...NAV_ITEMS, ...documents, ...embedded];
};

/** Every app this person has, for the phone: the rail's apps and the telephone. */
export const usePhoneApps = (): readonly NavItem[] => {
  const items = useNavItems();
  return usePhoneNav() ? [...items, PHONE_ITEM] : items;
};

const pick = (apps: readonly NavItem[], paths: readonly string[]) =>
  paths.map((to) => apps.find((app) => app.to === to)!);

/** The phone's tab bar: the apps chosen in the settings (by default the four used most). */
export const useTabItems = (): readonly NavItem[] => {
  const apps = usePhoneApps();
  return pick(
    apps,
    tabBarModules(
      useTabChoice(),
      apps.map((app) => app.to),
    ),
  );
};

/** The apps under "Mehr" on the phone: those not in the tab bar. */
export const useMoreItems = (): readonly NavItem[] => {
  const apps = usePhoneApps();
  const available = apps.map((app) => app.to);
  return pick(apps, moreModules(available, tabBarModules(useTabChoice(), available)));
};
