import { expect, test, type Page } from "@playwright/test";

import { writeCode } from "./challenges/helpers";

const runnerPath = "/estaciones/01-estacion-espacial/01-variable-string";

const pythonErrors = [
  {
    name: "SyntaxError",
    code: `print("Hola"`,
  },
  {
    name: "NameError",
    code: `print(variable_inexistente)`,
  },
  {
    name: "TypeError",
    code: `print("5" + 5)`,
  },
  {
    name: "IndentationError",
    code: `if True:
print("Hola")`,
  },
  {
    name: "IndexError",
    code: `numeros = [1, 2]
print(numeros[5])`,
  },
  {
    name: "KeyError",
    code: `persona = {"nombre": "Ana"}
print(persona["edad"])`,
  },
  {
    name: "ZeroDivisionError",
    code: `print(10 / 0)`,
  },
] as const;

function getRunner(page: Page) {
  return {
    runButton: page.locator("[data-python-run]"),
    status: page.locator("[data-python-status-text]"),
    output: page.locator("[data-python-output]"),
    feedback: page.locator("[data-python-feedback]"),
    nextLink: page.locator("[data-python-next]"),
  };
}

test.describe("Python runner", () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(180_000);

    await page.goto(runnerPath);

    await expect(page.locator("[data-python-run]")).toBeEnabled({
      timeout: 90_000,
    });
  });

  test("ejecuta código con Control más Enter", async ({ page }) => {
    const { runButton, status, output, feedback, nextLink } = getRunner(page);

    await writeCode(
      page,
      `respuesta = "Cerrar"
print(respuesta)`,
    );

    await page.keyboard.press("Control+Enter");

    await expect(status).toHaveText("Ejecución terminada", {
      timeout: 90_000,
    });

    await expect(output).toContainText("Cerrar");
    await expect(feedback).toBeVisible();
    await expect(feedback).toHaveClass(/text-emerald-800/);
    await expect(nextLink).toBeVisible();
    await expect(runButton).toBeEnabled();
  });

  test("un desafío fallido no registra la habitación como completada", async ({
    page,
  }) => {
    const { runButton, feedback, nextLink } = getRunner(page);

    await page.evaluate(() => {
      localStorage.removeItem("pyschool-progress:v1");
    });

    await writeCode(page, `print("respuesta incorrecta")`);
    await runButton.click();

    await expect(feedback).toBeVisible({ timeout: 90_000 });
    await expect(feedback).not.toHaveClass(/text-emerald-800/);
    await expect(nextLink).toBeHidden();

    const progress = await page.evaluate(() => {
      const raw = localStorage.getItem("pyschool-progress:v1");

      return raw ? JSON.parse(raw) : { completedRooms: [] };
    });

    expect(progress.completedRooms).toEqual([]);
  });

  test("permite detener una ejecución infinita", async ({ page }) => {
    const { runButton, status, output, nextLink } = getRunner(page);

    await writeCode(
      page,
      `while True:
    pass`,
    );

    await runButton.click();

    await expect(runButton).toHaveAttribute("data-running", "true");

    await expect(runButton).toContainText("Detener ejecución");

    await expect(status).toHaveText("Ejecutando…", {
      timeout: 90_000,
    });

    await runButton.click();

    await expect(output).toContainText(
      "La ejecución fue detenida por el usuario.",
    );

    await expect(nextLink).toBeHidden();

    await expect(runButton).toBeEnabled({
      timeout: 90_000,
    });

    await expect(runButton).toHaveAttribute("data-running", "false");

    await expect(runButton).toContainText("Ejecutar código");

    await expect(status).toHaveText("Listo para ejecutar");
  });

  test("restablecer código cancela la ejecución activa", async ({ page }) => {
    const { runButton, output, nextLink } = getRunner(page);

    const resetButton = page.locator("[data-python-reset]");

    const editor = page.locator("[data-python-code] .cm-content");

    await writeCode(
      page,
      `respuesta = "Cerrar"

while True:
    pass`,
    );

    await runButton.click();

    await expect(runButton).toHaveAttribute("data-running", "true");

    await resetButton.click();

    await expect(editor).not.toContainText("while True");

    await expect(output).toHaveText("");
    await expect(nextLink).toBeHidden();

    await expect(runButton).toBeEnabled({
      timeout: 90_000,
    });

    await expect(runButton).toHaveAttribute("data-running", "false");

    await page.waitForTimeout(1_000);

    await expect(nextLink).toBeHidden();
  });

  test("aísla las variables entre ejecuciones", async ({ page }) => {
    const { runButton, status, output, feedback, nextLink } = getRunner(page);

    await writeCode(
      page,
      `respuesta = "Cerrar"
variable_temporal = 123
print(variable_temporal)`,
    );

    await runButton.click();

    await expect(feedback).toBeVisible({
      timeout: 90_000,
    });

    await expect(feedback).toHaveClass(/text-emerald-800/);

    await expect(output).toContainText("123");
    await expect(nextLink).toBeVisible();
    await expect(runButton).toBeEnabled();

    await writeCode(
      page,
      `print("variable_temporal" in globals())
print("respuesta" in globals())`,
    );

    await runButton.click();

    await expect(output).toContainText("False", {
      timeout: 90_000,
    });

    await expect(feedback).toBeVisible();

    await expect(feedback).toHaveClass(/text-amber-900/);

    await expect(nextLink).toBeHidden();

    await expect(status).toHaveText("Ejecución terminada");
  });

  test("muestra errores comunes y permite recuperarse", async ({ page }) => {
    const { runButton, status, output, feedback, nextLink } = getRunner(page);

    for (const pythonError of pythonErrors) {
      await test.step(`muestra ${pythonError.name}`, async () => {
        await writeCode(page, pythonError.code);
        await runButton.click();

        await expect(output).toContainText(pythonError.name, {
          timeout: 90_000,
        });

        await expect(status).toHaveText("Error");
        await expect(runButton).toBeEnabled();
        await expect(nextLink).toBeHidden();

        await expect(page.locator("html")).not.toHaveAttribute(
          "data-pyschool-celebrated",
          "true",
        );
      });
    }

    await test.step("permite corregir el código después de un error", async () => {
      await writeCode(
        page,
        `respuesta = "Cerrar"
print(respuesta)`,
      );

      await runButton.click();

      await expect(status).toHaveText("Ejecución terminada", {
        timeout: 90_000,
      });

      await expect(output).toContainText("Cerrar");

      await expect(feedback).toBeVisible();

      await expect(feedback).toHaveClass(/text-emerald-800/);

      await expect(nextLink).toBeVisible();

      await expect(page.locator("html")).toHaveAttribute(
        "data-pyschool-celebrated",
        "true",
      );
    });
  });
});
