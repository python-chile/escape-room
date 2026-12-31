import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const accountPath = "/cuenta";
const storageKey = "pyschool-progress:v1";

function getSupabaseUrl() {
  if (process.env.PUBLIC_SUPABASE_URL) {
    return process.env.PUBLIC_SUPABASE_URL;
  }

  for (const file of [
    ".env",
    ".env.local",
    ".env.development",
    ".env.development.local",
  ]) {
    try {
      const contents = readFileSync(file, "utf8");
      const match = contents.match(/^PUBLIC_SUPABASE_URL=(.*)$/m);

      if (match) {
        return match[1].trim().replace(/^["']|["']$/g, "");
      }
    } catch {
      // Try the next environment file.
    }
  }

  throw new Error("PUBLIC_SUPABASE_URL no está configurada.");
}

const projectRef = new URL(getSupabaseUrl()).hostname.split(".")[0];
const authStorageKey = `sb-${projectRef}-auth-token`;

const user = {
  id: "e2e-user",
  aud: "authenticated",
  role: "authenticated",
  email: "e2e@example.com",
  app_metadata: {
    provider: "github",
    providers: ["github"],
  },
  user_metadata: {
    user_name: "playwright-user",
    avatar_url: "https://example.com/avatar.png",
  },
  created_at: "2026-01-01T00:00:00.000Z",
};

const session = {
  access_token: "e2e-access-token",
  refresh_token: "e2e-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user,
};

async function mockSupabase(page: Page) {
  await page.route("**/rest/v1/room_progress**", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "[]",
      });
      return;
    }

    await route.fulfill({ status: 204, body: "" });
  });

  await page.route("**/auth/v1/logout**", async (route) => {
    await route.fulfill({ status: 204, body: "" });
  });

  await page.addInitScript(
    ({ key, storedSession }) => {
      localStorage.setItem(key, JSON.stringify(storedSession));
    },
    {
      key: authStorageKey,
      storedSession: session,
    },
  );
}

test.describe("Cuenta", () => {
  test("redirige al inicio cuando no hay una sesión", async ({ page }) => {
    await page.goto(accountPath);

    await expect(page).toHaveURL("/");
  });

  test.describe("con sesión autenticada", () => {
    test.beforeEach(async ({ page }) => {
      await mockSupabase(page);
      await page.goto(accountPath);

      await expect(page.locator("[data-account-name]")).toHaveText(
        "playwright-user",
      );
    });

    test("muestra el perfil autenticado", async ({ page }) => {
      await expect(page.locator("[data-account-avatar]")).toHaveAttribute(
        "src",
        user.user_metadata.avatar_url,
      );

      await expect(page.locator("[data-account-logout]")).toBeVisible();
    });

    test("calcula el progreso general y por estación", async ({ page }) => {
      const firstStation = page.locator("[data-account-station]").first();

      const roomPaths = await firstStation.evaluate((element) =>
        JSON.parse(element.getAttribute("data-room-paths") ?? "[]"),
      );

      expect(roomPaths.length).toBeGreaterThan(0);

      await page.evaluate(
        ({ key, completedRooms }) => {
          localStorage.setItem(key, JSON.stringify({ completedRooms }));

          window.dispatchEvent(new Event("pyschool-progress-change"));
        },
        {
          key: storageKey,
          completedRooms: roomPaths.slice(0, 1),
        },
      );

      await expect(firstStation.locator("[data-station-completed]")).toHaveText(
        "1",
      );

      await expect
        .poll(() =>
          firstStation
            .locator("[data-station-progress]")
            .evaluate((element) => (element as HTMLElement).style.width),
        )
        .toBe(`${Math.round(100 / roomPaths.length)}%`);

      await expect(page.locator("[data-account-total]")).toHaveText("1");
      await expect(page.locator("[data-account-available]")).not.toHaveText(
        "0",
      );
    });

    test("cierra la sesión y redirige al inicio", async ({ page }) => {
      await page.locator("[data-account-logout]").click();

      await expect(page).toHaveURL("/");
    });
  });
});
