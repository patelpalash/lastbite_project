import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function screenshot(page: Page, filename: string) {
  const directory = process.env.LASTBITE_SCREENSHOTS_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: join(directory, filename), fullPage: true });
}

async function demoSignIn(page: Page, role: "Food provider" | "Administrator") {
  await page.goto("/login");
  await page.getByRole("button", { name: role, exact: true }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("the public site shows Firestore data and fits a mobile viewport", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Good food deserves a second chance." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Market harvest bowl" })).toBeVisible();
  await expect(page.getByRole("img", { name: "A takeaway box of seasonal vegetables, grains and chickpeas" })).toBeVisible();
  await screenshot(page, "landing.png");
  await page.getByRole("link", { name: "Find available food" }).click();
  await expect(page.getByRole("heading", { name: "Browse food" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Surprise pastry box" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: "Roasted tomato soup" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await screenshot(page, "browse-mobile.png");
});

test("a provider creates, edits and cancels a listing seen by a separate public browser", async ({ page, browser, baseURL }) => {
  const consumerPage = await browser.newPage({ baseURL });
  try {
    await demoSignIn(page, "Food provider");
    await expect(page).toHaveURL(/\/provider$/);
    await expect(page.getByRole("heading", { name: "Provider dashboard" })).toBeVisible();
    await page.getByRole("button", { name: "New listing" }).click();
    const modal = page.getByRole("dialog", { name: "New food listing" });
    await modal.getByLabel("Food name").fill("Review lunch box");
    await modal.getByLabel("Description").fill("Surplus vegetable pasta and a small seasonal salad.");
    await modal.getByLabel("Original price (€)").fill("8.50");
    await modal.getByLabel("LastBite price (€)").fill("3.50");
    await modal.getByLabel("Available quantity").fill("5");
    await modal.getByRole("checkbox", { name: "Vegetarian", exact: true }).check();
    await screenshot(page, "new-listing.png");
    await modal.getByRole("button", { name: "Create listing" }).click();
    await expect(page.getByRole("status")).toHaveText("Listing created.");
    const providerRow = page.getByRole("row", { name: /Review lunch box/ });
    await expect(providerRow).toBeVisible();

    await consumerPage.goto("/food");
    const publicListing = consumerPage.getByRole("article").filter({ hasText: "Review lunch box" });
    await expect(publicListing).toContainText("5 left");
    await expect(publicListing).toContainText("€3.50");

    await providerRow.getByRole("button", { name: "Edit Review lunch box" }).click();
    const edit = page.getByRole("dialog", { name: "Edit food listing" });
    await edit.getByLabel("Available quantity").fill("9");
    await edit.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status")).toHaveText("Listing updated.");
    await expect(providerRow.getByRole("cell", { name: "9", exact: true })).toBeVisible();
    await screenshot(page, "provider.png");
    await consumerPage.reload();
    await expect(publicListing).toContainText("9 left");

    await providerRow.getByRole("button", { name: "Cancel Review lunch box" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel listing", exact: true }).click();
    await expect(providerRow).toContainText("Cancelled");
    await consumerPage.reload();
    await expect(publicListing).toHaveCount(0);
  } finally {
    await consumerPage.close();
  }
});

test("an administrator sees actual listing metrics and recent activity", async ({ page }) => {
  await demoSignIn(page, "Administrator");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Admin dashboard" })).toBeVisible();
  await expect(page.getByText("Providers with listings", { exact: true }).locator("..")).toContainText("2");
  await expect(page.getByRole("row", { name: /Surprise pastry box/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent listing activity" })).toBeVisible();
  await screenshot(page, "admin.png");
});

test("email registration creates a consumer that cannot open management pages", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "New to LastBite? Create an account" }).click();
  await page.getByLabel("Email address").fill(`review-consumer-${Date.now()}@lastbite.test`);
  await page.getByLabel("Password", { exact: true }).fill("review-consumer-password");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/food$/);
  await page.route("**/api/config", (route) => route.fulfill({ status: 502 }), { times: 1 });
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/food$/);
  await page.goto("/provider");
  await expect(page).toHaveURL(/\/food$/);
});
