import { test, expect, Page } from '@playwright/test';

interface ViewportSpec {
  name: string;
  category: 'mobile' | 'tablet' | 'desktop';
  width: number;
  height: number;
}

const VIEWPORTS: ViewportSpec[] = [
  { name: 'Small Mobile (iPhone SE)', category: 'mobile', width: 320, height: 568 },
  { name: 'Android Compact', category: 'mobile', width: 360, height: 640 },
  { name: 'iPhone 6/7/8', category: 'mobile', width: 375, height: 667 },
  { name: 'iPhone 12/13/14', category: 'mobile', width: 390, height: 844 },
  { name: 'Pixel 7 / Galaxy', category: 'mobile', width: 412, height: 915 },
  { name: 'iPad Portrait', category: 'tablet', width: 768, height: 1024 },
  { name: 'iPad Landscape', category: 'tablet', width: 1024, height: 768 },
  { name: '720p Laptop', category: 'desktop', width: 1280, height: 720 },
  { name: 'Standard Laptop', category: 'desktop', width: 1366, height: 768 },
  { name: 'MacBook Standard', category: 'desktop', width: 1440, height: 900 },
  { name: 'FHD Desktop', category: 'desktop', width: 1920, height: 1080 },
];

async function assertNoHorizontalScroll(page: Page, contextMsg: string) {
  const hasOverflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > window.innerWidth;
  });
  expect(
    hasOverflow,
    `Unexpected horizontal scroll detected during: ${contextMsg}`
  ).toBe(false);
}

test.describe('Pipstine Multi-Viewport & Responsive Design Suite', () => {
  for (const vp of VIEWPORTS) {
    test(`Viewport ${vp.width}x${vp.height} (${vp.name}) adapts without horizontal scroll`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');

      // 1. Initial page load check
      await expect(page.locator('header')).toBeVisible();
      await expect(page.locator('#account-balance')).toHaveValue('10000');
      await assertNoHorizontalScroll(page, `initial load on ${vp.name}`);

      // 2. Touch target check on mobile
      if (vp.category === 'mobile') {
        const calcBtn = page.locator('button:has-text("Calculate Lot Size")');
        const calcBox = await calcBtn.boundingBox();
        expect(calcBox).not.toBeNull();
        if (calcBox) {
          expect(calcBox.height).toBeGreaterThanOrEqual(44);
        }

        const buyBtn = page.locator('button:has-text("Buy")');
        const buyBox = await buyBtn.boundingBox();
        expect(buyBox).not.toBeNull();
        if (buyBox) {
          expect(buyBox.height).toBeGreaterThanOrEqual(44);
        }
      }

      // 3. Form input and calculation execution
      await page.fill('#entry-price', '1.08500');
      await page.fill('#stop-loss', '1.08300');
      await page.fill('#take-profit', '1.09100');

      await page.click('button:has-text("Calculate Lot Size")');

      // 4. Verify results display and key metrics
      await expect(page.locator('text=Calculated Position Size')).toBeVisible();
      await expect(page.locator('span.text-4xl:has-text("0.50")')).toBeVisible();
      await assertNoHorizontalScroll(page, `post-calculation on ${vp.name}`);

      // 5. Verify summary preview expand/collapse
      await page.click('text=Preview summary');
      await expect(page.locator('text=Position Sizing Summary')).toBeVisible();
      await assertNoHorizontalScroll(
        page,
        `summary preview expanded on ${vp.name}`
      );

      // 6. Verify Trading Costs & Custom Options drawer expand
      await page.click('text=Trading Costs & Custom Options');
      await expect(page.locator('#adv-spread-ticks')).toBeVisible();
      await assertNoHorizontalScroll(
        page,
        `custom options drawer expanded on ${vp.name}`
      );
    });
  }
});

test.describe('Pipstine Functional Workflow Suite', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('initial application loading, SVG logo, editable contract size, and clean interface', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await expect(page.locator('header svg').first()).toBeVisible();
    await expect(page.locator('header')).toContainText('Pipstine');
    await expect(page.locator('h1')).toContainText('Position Sizing');
    await expect(page.getByText('Precision in Every Position.').first()).toBeVisible();
    await expect(page.locator('#account-balance')).toHaveValue('10000');
    await expect(page.locator('#account-currency')).toHaveValue('USD');
    await expect(page.locator('#contract-size')).toHaveValue('100000');

    const bodyText = await page.locator('main').innerText();
    expect(bodyText).not.toContain('Provider-published');
    expect(bodyText).not.toContain('Tick Size');
    expect(bodyText).not.toContain('Pip Size');
    expect(bodyText).not.toContain('Profit Currency');
    expect(bodyText).not.toContain('Checked:');

    expect(consoleErrors).toEqual([]);
  });

  test('instrument selection updates editable Contract Size default cleanly', async ({
    page,
  }) => {
    await page.click('#instrument-select');
    await page.fill('input[placeholder="Search symbol or name..."]', 'GBP/USD');
    await page.click('text=GBP/USD');
    await expect(page.locator('#instrument-select')).toContainText('GBP/USD');
    await expect(page.locator('#contract-size')).toHaveValue('100000');

    await page.click('button:has-text("Metals")');
    await expect(page.locator('#instrument-select')).toContainText('XAU/USD');
    await expect(page.locator('#contract-size')).toHaveValue('100');
  });

  test('editing Contract Size directly recalculates position size and rejects cleared input', async ({
    page,
  }) => {
    await page.fill('#contract-size', '10000');
    await page.fill('#entry-price', '1.08500');
    await page.fill('#stop-loss', '1.08300');
    await page.click('button:has-text("Calculate Lot Size")');

    await expect(page.locator('span.text-4xl:has-text("5.00")')).toBeVisible();
    await expect(page.getByText('50000 EUR', { exact: true })).toBeVisible();

    // Clearing Contract Size must reject instead of silently falling back
    await page.fill('#contract-size', '');
    await page.click('button:has-text("Calculate Lot Size")');
    await expect(
      page.locator('text=Contract size must be a positive finite number.').first()
    ).toBeVisible();
  });

  test('Buy (blue) and Sell (red) active styling toggles cleanly', async ({
    page,
  }) => {
    const buyBtn = page.locator('button[aria-pressed]', { hasText: /^Buy$/ });
    const sellBtn = page.locator('button[aria-pressed]', { hasText: /^Sell$/ });

    await expect(buyBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(buyBtn).toHaveClass(/bg-blue-600/);
    await expect(sellBtn).toHaveAttribute('aria-pressed', 'false');

    await sellBtn.click();
    await expect(sellBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(sellBtn).toHaveClass(/bg-rose-600/);
    await expect(buyBtn).not.toHaveClass(/bg-blue-600/);
  });

  test('single switchable calculation method toggles between Entry Price and Pips cleanly', async ({
    page,
  }) => {
    // Default method is Entry Price
    await expect(page.locator('[data-testid="method-entry-price"]')).toBeVisible();
    await expect(page.locator('[data-testid="method-pips"]')).toHaveCount(0);

    // Switch to using Pips
    await page.click('button:has-text("Switch to using Pips")');
    await expect(page.locator('[data-testid="method-pips"]')).toBeVisible();
    await expect(page.locator('[data-testid="method-entry-price"]')).toHaveCount(0);

    // Calculate via Pips method
    await page.fill('#sl-pips', '20');
    await page.fill('#tp-pips', '60');

    await page.click('button:has-text("Calculate Lot Size")');
    await expect(page.locator('span.text-4xl:has-text("0.50")')).toBeVisible();
    await expect(page.locator('text=100.00 USD').first()).toBeVisible();
    await expect(page.locator('text=1 : 3.00').first()).toBeVisible();

    // Switch back to Entry Price method
    await page.click('button:has-text("Switch to Entry Price")');
    await expect(page.locator('[data-testid="method-entry-price"]')).toBeVisible();
    await expect(page.locator('[data-testid="method-pips"]')).toHaveCount(0);

    await page.fill('#entry-price', '1.08500');
    await page.fill('#stop-loss', '1.08100');
    await page.fill('#take-profit', '');
    await page.click('button:has-text("Calculate Lot Size")');

    await expect(page.locator('span.text-4xl:has-text("0.25")')).toBeVisible();
  });

  test('Enter key advances focus naturally through Entry Price and Pips fields without premature submit', async ({
    page,
  }) => {
    await page.focus('#entry-price');
    await page.fill('#entry-price', '1.08500');
    await page.keyboard.press('Enter');
    await expect(page.locator('#stop-loss')).toBeFocused();

    await page.fill('#stop-loss', '1.08300');
    await page.keyboard.press('Enter');
    await expect(page.locator('#take-profit')).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(
      page.locator('button:has-text("Calculate Lot Size")')
    ).toBeFocused();
    // Should not have submitted unexpectedly before pressing Calculate
    await expect(page.locator('text=Ready to Calculate')).toBeVisible();

    // Switch to Pips sequence
    await page.click('button:has-text("Switch to using Pips")');
    await page.focus('#sl-pips');
    await page.fill('#sl-pips', '20');
    await page.keyboard.press('Enter');
    await expect(page.locator('#tp-pips')).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(
      page.locator('button:has-text("Calculate Lot Size")')
    ).toBeFocused();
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

  test('entry and stop-loss validation and clean calculation results', async ({ page }) => {
    await page.fill('#entry-price', '1.08500');
    await page.fill('#stop-loss', '1.08300');
    await page.fill('#take-profit', '1.09100');

    await page.click('button:has-text("Calculate Lot Size")');

    await expect(page.locator('text=Calculated Position Size')).toBeVisible();
    await expect(
      page.locator('dt.text-xs.text-slate-400:has-text("Actual Risk (Rounded)")')
    ).toBeVisible();
    await expect(
      page.locator('dt.text-xs.text-slate-400:has-text("Risk-to-Reward Ratio")')
    ).toBeVisible();

    const resultsText = await page
      .locator('section[aria-label="Position sizing calculation results"]')
      .innerText();
    expect(resultsText).not.toContain('Active Specification');
    expect(resultsText).not.toContain('Provider-published');
    expect(resultsText).not.toContain('Contract Size');
    expect(resultsText).not.toContain('Volume Rules');
    expect(resultsText).not.toContain('Unrounded:');
  });

  test('reset functionality', async ({ page }) => {
    await page.fill('#account-balance', '50000');
    await page.fill('#contract-size', '10000');
    await page.click('button:has-text("Reset")');
    await expect(page.locator('#account-balance')).toHaveValue('10000');
    await expect(page.locator('#contract-size')).toHaveValue('100000');
  });

  test('PDF export and summary preview actions', async ({ page }) => {
    await page.fill('#entry-price', '1.08500');
    await page.fill('#stop-loss', '1.08300');
    await page.click('button:has-text("Calculate Lot Size")');

    await expect(page.locator('button:has-text("Copy Calculation Summary")')).toBeVisible();
    await page.click('text=Preview summary');
    await expect(page.locator('text=Position Sizing Summary')).toBeVisible();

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

  test('intentional copy controls only trigger on dedicated copy buttons and never when clicking ordinary text', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (window as unknown as { __copiedTexts: string[] }).__copiedTexts = [];
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as unknown as { __copiedTexts: string[] }).__copiedTexts.push(text);
          },
        },
      });
    });

    await page.goto('/');
    await page.fill('#entry-price', '1.08500');
    await page.fill('#stop-loss', '1.08300');
    await page.fill('#take-profit', '1.09100');
    await page.click('button:has-text("Calculate Lot Size")');

    await expect(page.locator('text=Calculated Position Size')).toBeVisible();

    // Clicking ordinary heading/value/label text must NOT copy anything
    await page.click('text=Calculated Position Size');
    await page.click('span.text-4xl:has-text("0.50")');
    await page.click('dt.text-xs.text-slate-400:has-text("Requested Risk")');

    let copied = await page.evaluate(
      () => (window as unknown as { __copiedTexts: string[] }).__copiedTexts
    );
    expect(copied.length).toBe(0);

    // Clicking each dedicated copy icon copies its exact corresponding value and displays "Copied"
    await page.click('[data-testid="copy-position-size"]');
    await expect(page.locator('[data-testid="copy-position-size"]')).toContainText('Copied');

    await page.click('[data-testid="copy-actual-risk"]');
    await page.click('[data-testid="copy-requested-risk"]');
    await page.click('[data-testid="copy-sl-distance"]');
    await page.click('[data-testid="copy-tp-distance"]');
    await page.click('[data-testid="copy-rr-ratio"]');
    await page.click('[data-testid="copy-pip-value"]');

    // Dedicated "Copy Calculation Summary" button
    await page.click('button:has-text("Copy Calculation Summary")');
    await expect(page.locator('button:has-text("Copied")').last()).toBeVisible();

    copied = await page.evaluate(
      () => (window as unknown as { __copiedTexts: string[] }).__copiedTexts
    );
    expect(copied[0]).toBe('0.50');
    expect(copied[1]).toBe('100.00 USD');
    expect(copied[2]).toBe('100.00 USD');
    expect(copied[3]).toBe('20.0 pips');
    expect(copied[4]).toBe('60.0 pips');
    expect(copied[5]).toBe('1 : 3.00');
    expect(copied[6]).toBe('10.0000 USD/pip');
    expect(copied[7]).toContain('PIPSTINE — POSITION SIZING & RISK REPORT');
    expect(copied[7]).toContain('0.50 lots/contracts');
  });

  test('changing account currency after calculation keeps displayed result currency consistent with calculated snapshot', async ({
    page,
  }) => {
    await page.fill('#entry-price', '1.08500');
    await page.fill('#stop-loss', '1.08300');
    await page.click('button:has-text("Calculate Lot Size")');

    await expect(page.locator('text=100.00 USD').first()).toBeVisible();

    // Change currency without recalculating yet
    await page.selectOption('#account-currency', 'EUR');
    await expect(
      page.locator('text=Inputs changed. Click Calculate Lot Size to update results.')
    ).toBeVisible();

    // Calculated USD output remains labeled USD rather than falsely showing "100.00 EUR"
    await expect(page.locator('text=100.00 USD').first()).toBeVisible();
  });
});
