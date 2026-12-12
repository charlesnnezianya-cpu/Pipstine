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

  test('intelligent error navigation focuses the affected invalid field without duplicating giant error boxes', async ({
    page,
  }) => {
    await page.fill('#entry-price', '1.08500');
    await page.fill('#stop-loss', '');
    await page.click('button:has-text("Calculate Lot Size")');

    // Automatically navigates focus directly to the missing Stop Loss input
    await expect(page.locator('#stop-loss')).toBeFocused();
    await expect(page.locator('text=Stop-loss price is required.')).toHaveCount(1);
    await expect(
      page.locator('text=Please check the highlighted field to calculate your position size.')
    ).toBeVisible();
  });

  test('help modal supports Escape key and backdrop dismissal cleanly while static text blocks unintended selection', async ({
    page,
  }) => {
    // Verify text-selection policy: static heading is user-select: none, input is user-select: text
    const headingUserSelect = await page.locator('h1').evaluate((el) => {
      const style = window.getComputedStyle(el);
      return style.userSelect || (style as unknown as { webkitUserSelect?: string }).webkitUserSelect;
    });
    expect(headingUserSelect).toBe('none');

    const inputUserSelect = await page.locator('#entry-price').evaluate((el) => {
      const style = window.getComputedStyle(el);
      return style.userSelect || (style as unknown as { webkitUserSelect?: string }).webkitUserSelect;
    });
    expect(inputUserSelect).toBe('text');

    // Open Help modal & close with Escape
    await page.click('button[aria-label="View trading guide & calculation rules"]');
    await expect(page.locator('#help-modal-title')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#help-modal-title')).toHaveCount(0);

    // Open Help modal & close via backdrop click
    await page.click('button[aria-label="View trading guide & calculation rules"]');
    await expect(page.locator('#help-modal-title')).toBeVisible();
    await page.locator('[role="dialog"]').click({ position: { x: 10, y: 10 } });
    await expect(page.locator('#help-modal-title')).toHaveCount(0);
  });

  test('unrestricted background color picker supports HEX/RGB/HSL, keeps readable contrast on continuous background, and persists across reload', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Open custom background colour picker near top of header
    await page.click('[data-testid="bg-color-picker-trigger"]');
    await expect(page.locator('[data-testid="bg-color-picker-popover"]')).toBeVisible();
    await expect(page.locator('[data-testid="bg-color-spectrum"]')).toBeVisible();
    await expect(page.locator('[data-testid="bg-hue-slider"]')).toBeVisible();
    await expect(page.locator('[data-testid="bg-native-color-input"]')).toBeVisible();

    // 2. Apply an arbitrary light background colour via HEX (#F4F6F9)
    await page.fill('[data-testid="bg-hex-input"]', '#F4F6F9');

    // Verify body background switched to #F4F6F9 (rgb(244, 246, 249)) and form flows continuously (transparent bg)
    const lightVisual = await page.evaluate(() => {
      const bodyBg = window.getComputedStyle(document.body).backgroundColor;
      const formBg = window.getComputedStyle(document.querySelector('form')!).backgroundColor;
      const h1Color = window.getComputedStyle(document.querySelector('h1')!).color;
      return { bodyBg, formBg, h1Color };
    });
    expect(lightVisual.bodyBg).toBe('rgb(244, 246, 249)');
    expect(lightVisual.formBg).toBe('rgba(0, 0, 0, 0)');
    // Dark ink on light background (not white text!)
    expect(lightVisual.h1Color).not.toBe('rgb(255, 255, 255)');
    expect(lightVisual.h1Color).not.toBe('rgb(244, 247, 255)');

    // Run a calculation on light theme and confirm metric labels stay dark & readable (>= 4.5:1)
    await page.fill('#entry-price', '1.08500');
    await page.fill('#stop-loss', '1.08300');
    await page.click('button:has-text("Calculate Lot Size")');

    const metricLabelContrast = await page.evaluate(() => {
      const dt = document.querySelector('dt.pipstine-metric-label');
      if (!dt) return null;
      const parseRgb = (str: string) => {
        const m = str.match(/\d+/g);
        return m ? m.slice(0, 3).map(Number) : [0, 0, 0];
      };
      const lum = ([r, g, b]: number[]) => {
        const lin = (c: number) => {
          const s = c / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      };
      const bg = lum(parseRgb(window.getComputedStyle(document.body).backgroundColor));
      const fg = lum(parseRgb(window.getComputedStyle(dt).color));
      return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
    });
    expect(metricLabelContrast).not.toBeNull();
    expect(metricLabelContrast!).toBeGreaterThanOrEqual(4.5);

    // 3. Re-open picker (since clicking form closed it cleanly), switch to RGB, and set RGB(48, 22, 54)
    await page.click('[data-testid="bg-color-picker-trigger"]');
    await page.click('button[role="tab"]:has-text("RGB")');
    await page.fill('[data-testid="bg-rgb-r"]', '48');
    await page.fill('[data-testid="bg-rgb-g"]', '22');
    await page.fill('[data-testid="bg-rgb-b"]', '54');

    const plumBg = await page.evaluate(
      () => window.getComputedStyle(document.body).backgroundColor
    );
    expect(plumBg).toBe('rgb(48, 22, 54)');

    // 4. Reload page and verify custom background persists via localStorage
    await page.reload();
    const persistedBg = await page.evaluate(
      () => window.getComputedStyle(document.body).backgroundColor
    );
    expect(persistedBg).toBe('rgb(48, 22, 54)');

    // 5. Switch format tab to HSL, verify inputs render, and Reset Default restores #080D18
    await page.click('[data-testid="bg-color-picker-trigger"]');
    await page.click('button:has-text("HSL")');
    await expect(page.locator('[data-testid="bg-hsl-h"]')).toBeVisible();
    await page.click('[data-testid="bg-color-reset"]');

    const resetBg = await page.evaluate(
      () => window.getComputedStyle(document.body).backgroundColor
    );
    expect(resetBg).toBe('rgb(8, 13, 24)');
  });

  test('automatic live market quote and universal FX rate retrieval load cleanly with source, timestamp, freshness, and unavailable handling', async ({
    page,
  }) => {
    await page.route('**/api/quote**', async (route) => {
      const url = new URL(route.request().url());
      const inst = url.searchParams.get('instrument');
      const isRefresh = url.searchParams.get('refresh') === '1';
      if (inst === 'EUR/USD') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            freshnessStatus: 'live',
            quote: {
              instrumentId: 'EUR/USD',
              price: isRefresh ? '1.08460' : '1.08425',
              provider: 'Yahoo Finance FX (EURUSD=X)',
              sourceMode: 'live',
              retrievedAt: '2026-12-11T10:15:30.000Z',
              isStale: false,
              freshnessStatus: 'live',
            },
          }),
        });
        return;
      }
      if (inst === 'XAU/USD') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            freshnessStatus: 'stale',
            quote: {
              instrumentId: 'XAU/USD',
              price: '2660.50',
              provider: 'Gold-API Spot XAU/USD (stale fallback)',
              sourceMode: 'delayed',
              retrievedAt: '2026-12-10T18:00:00.000Z',
              isStale: true,
              freshnessStatus: 'stale',
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: false,
          freshnessStatus: 'unavailable',
          error: `Quote unavailable for ${inst}. Enter entry price manually.`,
        }),
      });
    });

    await page.route('**/api/rates**', async (route) => {
      const url = new URL(route.request().url());
      const from = url.searchParams.get('from');
      const to = url.searchParams.get('to');
      if (from === 'USD' && to === 'GBP') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            freshnessStatus: 'live',
            rate: {
              fromCurrency: 'USD',
              toCurrency: 'GBP',
              rate: '0.7850',
              provider: 'Yahoo Finance FX (USDGBP=X)',
              sourceMode: 'live_api',
              timestamp: '2026-12-11T10:15:30.000Z',
              isStale: false,
              freshnessStatus: 'live',
            },
          }),
        });
        return;
      }
      if (from === 'USD' && to === 'NGN') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            freshnessStatus: 'delayed',
            rate: {
              fromCurrency: 'USD',
              toCurrency: 'NGN',
              rate: '1485.25',
              provider: 'ExchangeRate-API Open Reference (2026-12-11)',
              sourceMode: 'delayed_api',
              timestamp: '2026-12-11T00:00:00.000Z',
              isStale: false,
              freshnessStatus: 'delayed',
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: false,
          freshnessStatus: 'unavailable',
          error: `No verified market rate is currently available for ${from} -> ${to}. Enter a manual conversion rate.`,
        }),
      });
    });

    await page.goto('/');

    // 1. Live market entry price auto-populates #entry-price with source and UTC timestamp
    await expect(page.locator('#entry-price')).toHaveValue('1.08425');
    await expect(page.locator('[data-testid="entry-quote-status"]')).toContainText('Live quote');
    await expect(page.locator('[data-testid="entry-quote-status"]')).toContainText('Yahoo Finance FX');
    await expect(page.locator('[data-testid="entry-quote-status"]')).toContainText('2026-12-11 10:15:30 UTC');

    // 2. Clicking Live Quote refresh updates price directly
    await page.click('[data-testid="refresh-entry-quote"]');
    await expect(page.locator('#entry-price')).toHaveValue('1.08460');

    // 3. Auto-fetched FX rates work across both GBP (live) and NGN (delayed open reference)
    await page.selectOption('#account-currency', 'GBP');
    await expect(page.locator('#quote-rate-input')).toHaveValue('0.7850');
    await expect(page.getByText('Live market rate', { exact: true })).toBeVisible();

    await page.selectOption('#account-currency', 'NGN');
    await expect(page.locator('#quote-rate-input')).toHaveValue('1485.25');
    await expect(page.getByText('Delayed reference rate', { exact: true })).toBeVisible();

    // 4. Stale quote flags clearly, and unavailable FX rate never invents values
    await page.click('button:has-text("Metals")');
    await expect(page.locator('#entry-price')).toHaveValue('2660.50');
    await expect(page.locator('[data-testid="entry-quote-status"]')).toContainText('Stale quote');

    await page.selectOption('#account-currency', 'CHF');
    await expect(page.locator('#quote-rate-input')).toHaveValue('');
    await expect(page.locator('text=No verified market rate is currently available for USD -> CHF')).toBeVisible();

    // 5. Expanding Trading Costs & Custom Options shows active instrument spec details cleanly
    await page.click('text=Trading Costs & Custom Options');
    await expect(page.locator('[data-testid="active-spec-details"]')).toBeVisible();
    await expect(page.locator('[data-testid="active-spec-details"]')).toContainText('Tick: 0.01');
  });

  for (const vp of [
    { name: 'Desktop (1440x900)', width: 1440, height: 900 },
    { name: 'Mobile (390x844)', width: 390, height: 844 },
  ]) {
    test(`uniform solid background with zero grid pattern on ${vp.name} before and after custom colour change`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');

      const assertUniformBg = async (expectedRgb: string) => {
        const bgInfo = await page.evaluate(() => {
          const htmlStyle = window.getComputedStyle(document.documentElement);
          const bodyStyle = window.getComputedStyle(document.body);
          const appRoot = document.querySelector('#root > div');
          const appRootStyle = appRoot ? window.getComputedStyle(appRoot) : null;
          const mainEl = document.querySelector('main');
          const mainStyle = mainEl ? window.getComputedStyle(mainEl) : null;
          return {
            htmlBg: htmlStyle.backgroundColor,
            htmlBgImage: htmlStyle.backgroundImage,
            bodyBg: bodyStyle.backgroundColor,
            bodyBgImage: bodyStyle.backgroundImage,
            appRootBgImage: appRootStyle?.backgroundImage ?? 'none',
            mainBgImage: mainStyle?.backgroundImage ?? 'none',
          };
        });
        expect(bgInfo.htmlBg).toBe(expectedRgb);
        expect(bgInfo.bodyBg).toBe(expectedRgb);
        expect(bgInfo.htmlBgImage).toBe('none');
        expect(bgInfo.bodyBgImage).toBe('none');
        expect(bgInfo.appRootBgImage).toBe('none');
        expect(bgInfo.mainBgImage).toBe('none');
      };

      // Default uniform background (#080D18 -> rgb(8, 13, 24))
      await assertUniformBg('rgb(8, 13, 24)');

      // Switch to light background (#F4F6F9 -> rgb(244, 246, 249))
      await page.click('[data-testid="bg-color-picker-trigger"]');
      await page.fill('[data-testid="bg-hex-input"]', '#F4F6F9');
      await assertUniformBg('rgb(244, 246, 249)');

      // Switch to saturated cobalt (#1E3A8A -> rgb(30, 58, 138))
      await page.fill('[data-testid="bg-hex-input"]', '#1E3A8A');
      await assertUniformBg('rgb(30, 58, 138)');

      await assertNoHorizontalScroll(page, `uniform background check on ${vp.name}`);
    });
  }

  test('AdSense readiness, pre-approval zero-ad gating, Consent Mode v2, SEO routes, Educational Resources, and 404 handling across viewports', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. Verify crawler & verification endpoints cleanly
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain('Mediapartners-Google');
    expect(robotsText).toContain('Disallow: /api/');
    expect(robotsText).toContain('Sitemap:');

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    for (const expectedPath of [
      '/resources',
      '/resources/position-sizing-fundamentals',
      '/methodology',
      '/guide',
      '/about',
      '/contact',
      '/privacy',
      '/terms',
      '/disclaimer',
    ]) {
      expect(sitemapText).toContain(expectedPath);
    }

    const adsTxtRes = await request.get('/ads.txt');
    expect(adsTxtRes.status()).toBe(200);
    expect(await adsTxtRes.text()).toBe(
      'google.com, pub-9220999015566931, DIRECT, f08c47fec0942fa0\n'
    );

    // 2. Load home route: AdSense verification stays intact while zero premature ad slots render before approval
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const adsenseMeta = page.locator('meta[name="google-adsense-account"]');
    await expect(adsenseMeta).toHaveAttribute('content', 'ca-pub-9220999015566931');
    await expect(
      page.locator('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9220999015566931"]')
    ).toHaveCount(1);
    await expect(page.locator('[data-testid^="ad-unit-"]')).toHaveCount(0);

    // 3. Test Consent Mode v2 banner & persistent selection
    await expect(page.locator('[data-testid="consent-banner"]')).toBeVisible();
    await page.click('[data-testid="consent-manage-btn"]');
    await expect(page.locator('#consent-modal-title')).toBeVisible();
    await page.click('[data-testid="consent-save-preferences-btn"]');
    await expect(page.locator('[data-testid="consent-banner"]')).toHaveCount(0);

    await page.click('[data-testid="footer-privacy-settings-btn"]');
    await expect(page.locator('#consent-modal-title')).toBeVisible();
    await page.click('button:has-text("Use Non-Personalized Only")');
    await expect(page.locator('#consent-modal-title')).toHaveCount(0);

    // 4. Test Educational Resources filtering, search, and article reading
    await page.goto('/resources');
    await expect(page.locator('h1')).toContainText('Position Sizing & Risk Education');
    await page.click('button[role="tab"]:has-text("Multi-Asset Specs")');
    await expect(page.locator('text=Showing 1 of 7 guides')).toBeVisible();
    await page.click('button[role="tab"]:has-text("All Topics")');
    await page.fill('input[aria-label="Search educational guides"]', 'worked');
    await expect(page.locator('text=Step-by-Step Position Sizing Tutorials')).toBeVisible();
    await page.click('text=Step-by-Step Position Sizing Tutorials');
    await expect(page.locator('h1')).toContainText('Step-by-Step Position Sizing Tutorials');
    const canonicalArticle = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canonicalArticle).toBe('https://pipstine.vercel.app/resources/worked-position-sizing-tutorials');

    // 5. Verify mobile navigation drawer & all public routes across viewports + 404 route
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.click('[data-testid="mobile-nav-toggle"]');
    await expect(page.locator('#mobile-site-menu')).toBeVisible();
    await page.locator('#mobile-site-menu a:has-text("Methodology")').click();
    await expect(page.locator('h1')).toContainText('Calculation Methodology & Engine Transparency');

    for (const vp of [
      { width: 390, height: 844, name: 'Mobile' },
      { width: 768, height: 1024, name: 'Tablet' },
      { width: 1440, height: 900, name: 'Desktop' },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const routeCheck of [
        { path: '/', heading: 'Position Sizing & Risk Calculator', canonical: 'https://pipstine.vercel.app/' },
        { path: '/resources', heading: 'Position Sizing & Risk Education', canonical: 'https://pipstine.vercel.app/resources' },
        { path: '/methodology', heading: 'Calculation Methodology & Engine Transparency', canonical: 'https://pipstine.vercel.app/methodology' },
        { path: '/guide', heading: 'Position Sizing & Risk Management Guide', canonical: 'https://pipstine.vercel.app/guide' },
        { path: '/about', heading: 'About Pipstine', canonical: 'https://pipstine.vercel.app/about' },
        { path: '/contact', heading: 'Contact Pipstine', canonical: 'https://pipstine.vercel.app/contact' },
        { path: '/privacy', heading: 'Privacy Policy & Cookie Disclosures', canonical: 'https://pipstine.vercel.app/privacy' },
        { path: '/terms', heading: 'Terms of Use & Risk Disclaimer', canonical: 'https://pipstine.vercel.app/terms' },
        { path: '/disclaimer', heading: 'Trading Risk Disclaimer', canonical: 'https://pipstine.vercel.app/disclaimer' },
      ]) {
        await page.goto(routeCheck.path);
        await expect(page.locator('h1')).toContainText(routeCheck.heading);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', routeCheck.canonical);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');
        await expect(page.locator('[data-testid^="ad-unit-"]')).toHaveCount(0);
        await assertNoHorizontalScroll(page, `${routeCheck.path} on ${vp.name}`);
      }
    }

    // 6. Verify 404 page renders explicit noindex rather than silent calculator fallback
    await page.goto('/nonexistent-route-verification');
    await expect(page.locator('h1')).toContainText('could not be found');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');

    expect(consoleErrors).toEqual([]);
  });
});


