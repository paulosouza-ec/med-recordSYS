import { test, expect } from "@playwright/test";

test.describe("ProntoFlow E2E", () => {
  test("displays ProntoFlow authentication screen", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("ProntoFlow")).toBeVisible();
    await expect(page.getByRole("button", { name: /Entrar/i })).toBeVisible();
  });
});
