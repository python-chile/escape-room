import { expect, test, type Page } from "@playwright/test";

const stationPath = "/estaciones/01-estacion-espacial";
const runnerPath = `${stationPath}/01-variable-string`;

async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
}

test.describe("Experiencia responsive móvil", () => {
  test("la portada no presenta overflow horizontal", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("main")).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Acciones principales" }),
    ).toBeVisible();

    await expectNoHorizontalOverflow(page);
  });

  test("permite desplegar el recorrido de una estación", async ({ page }) => {
    await page.goto(stationPath);

    const mobileNavigation = page.locator("details.mobile-sidebar");

    await expect(mobileNavigation).toBeVisible();
    await expect(mobileNavigation).not.toHaveAttribute("open", "");

    await mobileNavigation.locator("summary").click();

    await expect(mobileNavigation).toHaveAttribute("open", "");
    await expect(
      mobileNavigation.getByRole("navigation", {
        name: /Recorrido de/,
      }),
    ).toBeVisible();

    await expectNoHorizontalOverflow(page);
  });

  test("permite abrir y cerrar el selector de misiones", async ({ page }) => {
    await page.goto(stationPath);

    const switcher = page.locator("[data-mission-switcher]");

    await expect(switcher).toBeVisible();
    await switcher.locator(":scope > summary").click();

    await expect(switcher).toHaveAttribute("open", "");
    await expect(
      page.getByRole("list", { name: "Misiones disponibles" }),
    ).toBeVisible();

    await page
      .getByRole("button", {
        name: "Cerrar selector de misiones",
      })
      .click();

    await expect(switcher).not.toHaveAttribute("open", "");
    await expectNoHorizontalOverflow(page);
  });

  test("el runner es visible y utilizable en móvil", async ({ page }) => {
    await page.goto(runnerPath);

    const runButton = page.locator("[data-python-run]");

    await expect(runButton).toBeVisible();
    await expect(runButton).toBeEnabled();

    await expect(page.locator("[data-python-code]")).toBeVisible();
    await expect(page.locator("[data-python-output]")).toBeVisible();

    await expectNoHorizontalOverflow(page);
  });
});
