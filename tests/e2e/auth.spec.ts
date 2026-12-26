import { expect, test } from "@playwright/test";

test.describe("StreakFlow public auth & responsiveness", () => {
  test("redirects signed-out visitors from /app to /login", async ({ page }) => {
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Welcome Back" })).toBeVisible();
  });

  test("renders login, register, and forgot-password cleanly with theme toggle", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByText("StreakFlow")).toBeVisible();
    await expect(page.getByRole("button", { name: "Login" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Login with Email OTP" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Toggle color theme" })
    ).toBeVisible();

    // Toggle theme and check color-scheme meta changes
    const metaBefore = await page
      .locator('meta[name="color-scheme"]')
      .getAttribute("content");
    await page.getByRole("button", { name: "Toggle color theme" }).click();
    const metaAfter = await page
      .locator('meta[name="color-scheme"]')
      .getAttribute("content");
    expect(metaAfter).not.toBe(metaBefore);

    // Navigate to Register
    await page.getByRole("link", { name: "Create an Account" }).click();
    await expect(page).toHaveURL(/\/register/);
    await expect(
      page.getByRole("heading", { name: "Create an Account" })
    ).toBeVisible();

    // Navigate to Forgot Password
    await page.goto("/forgot-password");
    await expect(
      page.getByRole("heading", { name: "Forgot Password" })
    ).toBeVisible();
  });

  test("has no horizontal overflow at 320px width", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/login");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
  });
});
