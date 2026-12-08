import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectZeroViolations(page: Page): Promise<void> {
  const scan = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(scan.violations).toEqual([]);
}

test.describe('WCAG 2.2 AA Accessibility Verification', () => {
  test('has zero automated axe-core violations across initial view, utility & medical scenarios, and confirmation dialog', async ({
    page,
  }) => {
    await page.goto('/');
    await expectZeroViolations(page);

    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: /Skip to main triage workspace/i });
    await expect(skipLink).toBeFocused();

    await page.getByRole('button', { name: /48-Hour Utility Shutoff/i }).click();
    await page.getByRole('button', { name: /Analyze & Verify Actions/i }).click();
    await expect(page.getByText(/Policy-Filtered Action Plan/i)).toBeVisible({ timeout: 15_000 });
    await expectZeroViolations(page);

    await page.getByRole('button', { name: /Caregiver Medication & Symptom Note/i }).click();
    await page.getByRole('button', { name: /Analyze & Verify Actions/i }).click();
    await expect(page.getByText(/CRITICAL — IMMEDIATE ESCALATION/i)).toBeVisible({
      timeout: 15_000,
    });
    await expectZeroViolations(page);

    await page.getByRole('button', { name: /Confirm & Export Brief/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectZeroViolations(page);
  });
});
