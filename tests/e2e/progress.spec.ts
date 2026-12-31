import { expect, test } from "@playwright/test";
import { writeCode } from "./challenges/helpers";

const runnerPath = "/estaciones/01-estacion-espacial/01-variable-string";
const storageKey = "pyschool-progress:v1";

async function completeChallenge(page: import("@playwright/test").Page) {
  await page.goto(runnerPath);

  const runButton = page.locator("[data-python-run]");

  await expect(runButton).toBeEnabled({ timeout: 90_000 });

  await writeCode(page, `respuesta = "Cerrar"\nprint(respuesta)`);
  await runButton.click();

  await expect(page.locator("[data-python-feedback]")).toHaveClass(
    /text-emerald-800/,
    { timeout: 90_000 },
  );
}

test.describe("Progreso local", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.evaluate((key) => localStorage.removeItem(key), storageKey);
  });

  test("comienza con el progreso vacío", async ({ page }) => {
    await completeChallenge(page);

    const progress = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
      storageKey,
    );

    expect(progress.completedRooms).toEqual([runnerPath]);
  });

  test("persiste el progreso después de recargar", async ({ page }) => {
    await completeChallenge(page);
    await page.reload();

    const progress = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
      storageKey,
    );

    expect(progress.completedRooms).toEqual([runnerPath]);
  });

  test("recupera el progreso cuando el JSON está corrupto", async ({
    page,
  }) => {
    await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
      key: storageKey,
      value: "{invalid-json",
    });

    await completeChallenge(page);

    const progress = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
      storageKey,
    );

    expect(progress.completedRooms).toEqual([runnerPath]);
  });

  test("reconoce rutas con barras finales", async ({ page }) => {
    await page.evaluate(
      ({ key, value }) => localStorage.setItem(key, JSON.stringify(value)),
      {
        key: storageKey,
        value: { completedRooms: [`${runnerPath}///`] },
      },
    );

    await completeChallenge(page);

    const progress = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
      storageKey,
    );

    expect(progress.completedRooms).toHaveLength(1);
  });

  test("no agrega habitaciones duplicadas", async ({ page }) => {
    await completeChallenge(page);

    await page.reload();
    await completeChallenge(page);

    const progress = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
      storageKey,
    );

    expect(progress.completedRooms).toEqual([runnerPath]);
  });
});
