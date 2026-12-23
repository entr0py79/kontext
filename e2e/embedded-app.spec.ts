import { expect, type Page, test } from "@playwright/test";
import { login } from "./helpers";

/**
 * Die eingebundene App (EMBEDDED_APP_URL): ein Eintrag in der Navigation und ihre Seite in einem
 * Frame, der beim Wechsel bleibt. Die Antwort des Servers und die App sind hier Platzhalter; in
 * playwright.config.ts stünde der Eintrag sonst in jedem Test und in den Screenshots der Doku.
 */
const APP = "https://ki.firma.test/";

const setUpApp = async (page: Page) => {
  await page.route("**/api/embedded-app", (route) =>
    route.fulfill({ json: { app: { url: APP, name: "KI" } } }),
  );
  await page.route(`${APP}**`, (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: '<!doctype html><title>KI</title><input aria-label="Frage">',
    }),
  );
};

const apps = (page: Page) => page.getByRole("navigation", { name: "Apps" }).first();
const frame = (page: Page) => page.locator('iframe[title="KI"]');
const field = (page: Page) => page.frameLocator('iframe[title="KI"]').getByLabel("Frage");

const openUnderMore = async (page: Page) => {
  await apps(page).getByRole("button", { name: /^Mehr/ }).click();
  await page.getByRole("menuitem", { name: "KI" }).click();
  await expect(page).toHaveURL(/\/embedded$/);
};

test.describe("Eingebundene App", () => {
  test("REQ24 bleibt beim Wechsel zu Mail, wie sie war", async ({ page }) => {
    await setUpApp(page);
    await login(page);
    await apps(page).getByRole("link", { name: "KI" }).click();
    await field(page).fill("bleibt stehen");
    await expect(apps(page)).toBeVisible();
    await apps(page).getByRole("link", { name: "Mail" }).click();
    await expect(page).toHaveURL(/\/mail\//);
    await expect(frame(page)).toBeHidden();
    await expect(apps(page)).toBeVisible();
    await apps(page).getByRole("link", { name: "KI" }).click();
    await expect(page).toHaveURL(/\/embedded$/);
    await expect(field(page)).toHaveValue("bleibt stehen");
    await expect(apps(page)).toBeVisible();
    expect(page.context().pages()).toHaveLength(1);
  });

  test("REQ25 steht am Handy unter „Mehr“, mit der Tab-Leiste darunter @phone", async ({
    page,
  }) => {
    await setUpApp(page);
    await login(page);
    await openUnderMore(page);
    await expect(field(page)).toBeVisible();
    await expect(apps(page)).toBeVisible();
    const app = (await frame(page).boundingBox())!;
    const bar = (await apps(page).boundingBox())!;
    expect(bar.y).toBeGreaterThanOrEqual(app.y + app.height - 1);
  });

  test("REQ25 lässt am Handy die Tab-Leiste, wenn die App nicht lädt @phone", async ({ page }) => {
    await setUpApp(page);
    await page.route(`${APP}**`, (route) => route.abort());
    await login(page);
    await openUnderMore(page);
    await expect(frame(page)).toBeVisible();
    await expect(apps(page)).toBeVisible();
  });

  test("REQ26 sagt ohne eingerichtete App, dass es keine gibt", async ({ page }) => {
    await login(page);
    await page.goto("/embedded");
    await expect(
      page.getByText("Auf diesem Server ist keine weitere App eingebunden."),
    ).toBeVisible();
    await expect(apps(page).locator('a[href="/embedded"]')).toHaveCount(0);
  });
});
