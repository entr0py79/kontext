// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readEnv } from "./env";

const SECRET = "x".repeat(48);

describe("settings", () => {
  it("start with real secrets", () => {
    const env = readEnv({ BETTER_AUTH_SECRET: SECRET, LIVEKIT_API_SECRET: SECRET });
    expect(env.LIVEKIT_API_SECRET).toBe(SECRET);
  });

  it("refuse the placeholders from .env.example, long as they are", () => {
    const placeholder = "change-me-to-48-random-characters";
    expect(() => readEnv({ BETTER_AUTH_SECRET: placeholder })).toThrow(/Platzhalter/);
    expect(() => readEnv({ BETTER_AUTH_SECRET: SECRET, LIVEKIT_API_SECRET: placeholder })).toThrow(
      /LIVEKIT_API_SECRET/,
    );
    expect(() =>
      readEnv({ BETTER_AUTH_SECRET: SECRET, SCHREIBZEUG_CLIENT_SECRET: placeholder }),
    ).toThrow(/SCHREIBZEUG_CLIENT_SECRET/);
  });

  it("leave calls and documents off without their secrets", () => {
    const env = readEnv({ BETTER_AUTH_SECRET: SECRET, LIVEKIT_API_SECRET: "" });
    expect(env.LIVEKIT_API_SECRET).toBeUndefined();
  });

  it("ask Photon for places unless PLACES_URL is set empty", () => {
    expect(readEnv({ BETTER_AUTH_SECRET: SECRET }).PLACES_URL).toBe(
      "https://photon.komoot.io/api/",
    );
    expect(readEnv({ BETTER_AUTH_SECRET: SECRET, PLACES_URL: "" }).PLACES_URL).toBe("");
    expect(() => readEnv({ BETTER_AUTH_SECRET: SECRET, PLACES_URL: "photon" })).toThrow(
      /PLACES_URL/,
    );
  });

  it("checks TRUSTED_PROXIES as comma-separated IP addresses or CIDRs", () => {
    expect(readEnv({ BETTER_AUTH_SECRET: SECRET }).TRUSTED_PROXIES).toBeUndefined();
    expect(
      readEnv({ BETTER_AUTH_SECRET: SECRET, TRUSTED_PROXIES: "  " }).TRUSTED_PROXIES,
    ).toBeUndefined();
    expect(
      readEnv({ BETTER_AUTH_SECRET: SECRET, TRUSTED_PROXIES: "10.0.0.0/8, 172.18.0.2" })
        .TRUSTED_PROXIES,
    ).toEqual(["10.0.0.0/8", "172.18.0.2"]);
    expect(() => readEnv({ BETTER_AUTH_SECRET: SECRET, TRUSTED_PROXIES: "not-a-cidr" })).toThrow(
      /TRUSTED_PROXIES/,
    );
    expect(() => readEnv({ BETTER_AUTH_SECRET: SECRET, TRUSTED_PROXIES: " , , " })).toThrow(
      /TRUSTED_PROXIES/,
    );
  });
});

describe("the embedded app", () => {
  const read = (extra: Record<string, string>) => readEnv({ BETTER_AUTH_SECRET: SECRET, ...extra });
  const KONTEXT = "https://kontext.firma.test";

  it("REQ1 is off by default, named App", () => {
    const env = read({});
    expect(env.EMBEDDED_APP_URL).toBeUndefined();
    expect(env.EMBEDDED_APP_NAME).toBe("App");
  });

  it("REQ2 counts an empty address and an empty name as unset", () => {
    const env = read({ EMBEDDED_APP_URL: "", EMBEDDED_APP_NAME: "" });
    expect(env.EMBEDDED_APP_URL).toBeUndefined();
    expect(env.EMBEDDED_APP_NAME).toBe("App");
  });

  it.each(["https://ki.firma.test/chat?x=1", "http://10.0.0.5:8080/a/?b=c#d"])(
    "REQ3 keeps the address %s as given",
    (url) => {
      expect(read({ EMBEDDED_APP_URL: url }).EMBEDDED_APP_URL).toBe(url);
    },
  );

  it.each(["javascript:alert(1)", "data:text/html,x", "ftp://ki.firma.test", "ws://ki.firma.test"])(
    "REQ4 refuses %s: only http and https",
    (url) => {
      expect(() => read({ EMBEDDED_APP_URL: url })).toThrow(/EMBEDDED_APP_URL/);
    },
  );

  it.each(["ki.firma.test", "//ki.firma.test", "/chat"])("REQ5 refuses %s, no address", (url) => {
    expect(() => read({ EMBEDDED_APP_URL: url })).toThrow(
      /Einstellungen fehlen[\s\S]*EMBEDDED_APP_URL/,
    );
  });

  it("REQ5 names both settings when neither address is one", () => {
    const both = { BETTER_AUTH_URL: "kontext", EMBEDDED_APP_URL: "ki" };
    expect(() => read(both)).toThrow(/Einstellungen fehlen[\s\S]*BETTER_AUTH_URL/);
    expect(() => read(both)).toThrow(/EMBEDDED_APP_URL/);
  });

  it("REQ5 guard: a wrong BETTER_AUTH_URL beside a good app is a settings error", () => {
    const env = { BETTER_AUTH_URL: "kontext", EMBEDDED_APP_URL: "https://ki.firma.test" };
    expect(() => read(env)).toThrow(/Einstellungen fehlen[\s\S]*BETTER_AUTH_URL/);
  });

  it.each([
    [KONTEXT, `${KONTEXT}/ki`],
    [KONTEXT, "https://kontext.firma.test:443/"],
    [`${KONTEXT}/`, "https://KONTEXT.Firma.test"],
    ["http://localhost:5173", "http://localhost:5173/x"],
  ])("REQ6 refuses an app on Kontext's own origin (%s, %s)", (own, app) => {
    const env = { BETTER_AUTH_URL: own, EMBEDDED_APP_URL: app };
    expect(() => read(env)).toThrow(/eigene Adresse/);
    expect(() => read(env)).toThrow(/EMBEDDED_APP_URL/);
  });

  it("REQ6 compares with the default BETTER_AUTH_URL too", () => {
    expect(() => read({ EMBEDDED_APP_URL: "http://localhost:5173/ki" })).toThrow(/eigene Adresse/);
  });

  it.each([
    "https://kontext.firma.test:8443",
    "http://kontext.firma.test",
    "https://ki.kontext.firma.test",
  ])("REQ6 accepts %s, another origin", (app) => {
    const env = read({ BETTER_AUTH_URL: KONTEXT, EMBEDDED_APP_URL: app });
    expect(env.EMBEDDED_APP_URL).toBe(app);
  });

  it.each([
    [" KI ", "KI"],
    ["\tMein Chat\n", "Mein Chat"],
    ["   ", "App"],
  ])("REQ7 trims the name %j to %j", (given, name) => {
    expect(read({ EMBEDDED_APP_NAME: given }).EMBEDDED_APP_NAME).toBe(name);
  });

  it.each(["abcdefghijklmnopqrst", "Assistent der Firma!"])(
    "REQ8 accepts 20 characters (%s), spaces around them not counted",
    (name) => {
      expect(read({ EMBEDDED_APP_NAME: `  ${name}  ` }).EMBEDDED_APP_NAME).toBe(name);
    },
  );

  it.each(["abcdefghijklmnopqrstu", "Assistent der Firma Weber"])(
    "REQ8 refuses more than 20 characters (%s)",
    (name) => {
      expect(() => read({ EMBEDDED_APP_NAME: name })).toThrow(/EMBEDDED_APP_NAME/);
    },
  );
});
