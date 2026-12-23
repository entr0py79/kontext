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

  it.each(["https://ki.firma.test/chat", "http://10.0.0.5:8080/a/"])(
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

  // Cookies kennen weder Port noch Schema: Auf demselben Hostnamen bekäme die App Kontexts Sitzung.
  it.each([
    [KONTEXT, `${KONTEXT}/ki`],
    [KONTEXT, "https://kontext.firma.test:443/"],
    [`${KONTEXT}/`, "https://KONTEXT.Firma.test"],
    [KONTEXT, "https://kontext.firma.test:8443"],
    [KONTEXT, "http://kontext.firma.test"],
    [KONTEXT, "http://kontext.firma.test:8080/ki"],
    ["https://kontext.firma.test:8443", KONTEXT],
    ["http://localhost:5173", "http://localhost:5173/x"],
    ["http://10.0.0.5:5173", "https://10.0.0.5:8080"],
  ])("REQ6 refuses an app on Kontext's own hostname (%s, %s)", (own, app) => {
    const env = { BETTER_AUTH_URL: own, EMBEDDED_APP_URL: app };
    expect(() => read(env)).toThrow(/eigene Adresse/);
    expect(() => read(env)).toThrow(/EMBEDDED_APP_URL/);
  });

  it.each(["http://localhost:5173/ki", "http://localhost:3000"])(
    "REQ6 compares with the default BETTER_AUTH_URL too (%s)",
    (app) => {
      expect(() => read({ EMBEDDED_APP_URL: app })).toThrow(/eigene Adresse/);
    },
  );

  it.each([
    [KONTEXT, "https://ki.kontext.firma.test"],
    [KONTEXT, "https://firma.test"],
    [KONTEXT, "https://kontext.firma.test.andere.test"],
    ["http://localhost:5173", "http://127.0.0.1:5173"],
  ])("REQ6 accepts an app on another hostname (%s, %s)", (own, app) => {
    const env = read({ BETTER_AUTH_URL: own, EMBEDDED_APP_URL: app });
    expect(env.EMBEDDED_APP_URL).toBe(app);
  });

  // Die Adresse steht ohne Sitzung unter /api/embedded-app und wörtlich im Permissions-Policy.
  it.each([
    "https://jonas:geheim@ki.firma.test",
    "https://jonas@ki.firma.test",
    "https://:geheim@ki.firma.test",
    "https://ki.firma.test/?x=1",
    "https://ki.firma.test/chat?token=geheim",
    "https://ki.firma.test/#neu",
    "http://10.0.0.5:8080/a/#d",
  ])("REQ27 refuses %s: no user, password, query or fragment", (url) => {
    expect(() => read({ EMBEDDED_APP_URL: url })).toThrow(
      /Einstellungen fehlen[\s\S]*EMBEDDED_APP_URL/,
    );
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
