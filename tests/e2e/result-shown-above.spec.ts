/**
 * Amir, 3.12.2026: a "shown above" link on the result (#49) must land its card
 * clear of the sticky header, at every width. The header wraps on a phone
 * (about 194px on a Pixel 5, 217px on an iPhone 13), so a fixed offset that
 * cleared the 82px desktop header left the card's name under it on phones.
 */
import { expect, test } from '@playwright/test';
import { answerContext, answerInstrumentsAt, openHome, setUiLanguage, startAssessment } from './flow';

test('a "shown above" link lands its card below the header', async ({ page }) => {
  await openHome(page);
  await setUiLanguage(page, 'en');
  await startAssessment(page);
  await answerContext(page, { domain: 'mood', duration: '1-6-months', budget: 'none', careLanguage: 'en', ageBand: '18-29' });
  expect(await answerInstrumentsAt(page, 2, { avoidCrisisItem: true })).toBe('result');

  const refs = page.locator('.option-ref a');
  const count = await refs.count();
  expect(count, 'this journey repeats a service, so it has a "shown above" link').toBeGreaterThan(0);

  for (let i = 0; i < Math.min(count, 3); i++) {
    const ref = refs.nth(i);
    const href = (await ref.getAttribute('href'))!;
    await ref.scrollIntoViewIfNeeded();
    await ref.click();
    await expect(page.locator(href)).toBeInViewport();
    // Polled, so a smooth scroll can settle: the card's name ends up below the
    // header's bottom edge.
    await expect
      .poll(
        () =>
          page.evaluate((h) => {
            const header = document.querySelector('.app-header')!.getBoundingClientRect();
            const name = document.querySelector(`${h} .option-name`)!.getBoundingClientRect();
            return Math.round(name.top - header.bottom);
          }, href),
        { message: `${href}: the card's name is under the header` },
      )
      .toBeGreaterThanOrEqual(0);
  }
});
