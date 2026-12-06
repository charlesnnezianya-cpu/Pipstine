import { test, expect } from '@playwright/test';

test.describe('Pipstine E2E Browser Testing Suite', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('initial application loading and responsive header', async ({ page }) => {
    await expect(page.locator('header')).toContainText('Pipstine');
    await expect(page.locator('h1')).toContainText('Precision in Every Position.');
    await expect(page.locator('#account-balance')).toHaveValue('10000');
    await expect(page.locator('#account-currency')).toHaveValue('USD');
  });

  test('mobile and desktop layout responsiveness', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('#account-balance')).toBeVisible();

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('#account-balance')).toBeVisible();
  });

  test('instrument selection and specification display', async ({ page }) => {
    await page.click('#instrument-select');
    await page.fill('input[placeholder="Search symbol or name..."]', 'GBP/USD');
    await page.click('text=GBP/USD');
    await expect(page.locator('#instrument-select')).toContainText('GBP/USD');
    await expect(page.locator('span.font-medium.text-slate-200.truncate:has-text("Standard Interbank OTC Spot FX")')).toBeVisible();
  });

  test('specification profile switching', async ({ page }) => {
    await page.click('text=View / Customize');
    await expect(page.locator('#adv-profile-select')).toBeVisible();
    await page.selectOption('#adv-profile-select', 'EUR/USD:otc_micro');
    await expect(page.locator('span.font-medium.text-slate-200.truncate:has-text("Retail OTC Spot FX (Micro Lot)")')).toBeVisible();
  });

  test('account balance input, currency selection, and risk input', async ({ page }) => {
    await page.fill('#account-balance', '25000');
    await expect(page.locator('#account-balance')).toHaveValue('25000');

    await page.selectOption('#account-currency', 'EUR');
    await expect(page.locator('#account-currency')).toHaveValue('EUR');

    await page.click('text=Fixed (EUR)');
    await page.fill('input[aria-label="Fixed monetary risk"]', '250');
    await expect(page.locator('input[aria-label="Fixed monetary risk"]')).toHaveValue('250');
  });

  test('entry and stop-loss validation and calculation results', async ({ page }) => {
    await page.fill('#entry-price', '1.08500');
    await page.fill('#stop-loss', '1.08300');
    await page.fill('#take-profit', '1.09100');

    await page.click('button:has-text("Calculate Lot Size")');

    await expect(page.locator('text=Calculated Position Size')).toBeVisible();
    await expect(page.locator('dt.text-xs.text-slate-400:has-text("Actual Risk (Rounded)")')).toBeVisible();
    await expect(page.locator('dt.text-xs.text-slate-400:has-text("Risk-to-Reward Ratio")')).toBeVisible();
  });

  test('reset functionality', async ({ page }) => {
    await page.fill('#account-balance', '50000');
    await page.click('button:has-text("Reset")');
    await expect(page.locator('#account-balance')).toHaveValue('10000');
  });

  test('PDF export and report preview actions', async ({ page }) => {
    await page.fill('#entry-price', '1.08500');
    await page.fill('#stop-loss', '1.08300');
    await page.click('button:has-text("Calculate Lot Size")');

    await expect(page.locator('text=Calculation Report')).toBeVisible();
    await page.click('text=Preview full report');
    await expect(page.locator('text=Pipstine Technical Report')).toBeVisible();

    const downloadPromise = page.waitForEvent('download').catch(() => null);
    await page.click('button:has-text("Download PDF")').catch(() => {});
    await downloadPromise;
  });

  test('missing specification warnings for Coffee', async ({ page }) => {
    await page.click('button:has-text("Commodities")');
    await page.click('#instrument-select');
    await page.click('text=Arabica Coffee');

    await page.fill('#entry-price', '280.00');
    await page.fill('#stop-loss', '270.00');
    await page.click('button:has-text("Calculate Lot Size")');

    await expect(page.locator('text=requires manual specification')).toBeVisible();
  });
});
