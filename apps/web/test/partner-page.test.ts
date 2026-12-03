/**
 * The partner page (Amir, 14.11.2026): the draft's text with his two changes,
 * live at /partners, in the sitemap and llms.txt, under the crisis lines.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { llms } from '../api/llms';
import { sitemap } from '../api/sitemap';
import { LEDE, PARTNER_PATH, SECTIONS, TITLE, partnerPage } from '../partners/page';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const SCRIPT = join(ROOT, 'scripts/build-partners.ts');
const VITE_NODE = join(ROOT, 'node_modules/.bin/vite-node');

describe('the partner page', () => {
  const html = partnerPage();

  it('carries the draft: title, lede and its sections, with "How it is kept up to date" added', () => {
    expect(html).toContain(`<h1>${TITLE}</h1>`);
    expect(html).toContain(LEDE);
    expect(SECTIONS.map((s) => s.heading)).toEqual([
      'What it does',
      'What it never does',
      'Privacy, in plain words',
      'How it has been checked, and what has not been yet',
      'How it is kept up to date',
      'How to link to it',
      'Who runs it',
      'Contact',
    ]);
    expect(html).toContain('href="mailto:tietosuoja@mielenreitti.fi"');
  });

  it('says the Finnish review began on 3 December 2026 and is not finished (Amir, 3.12.2026)', () => {
    expect(html).toContain(
      '<strong>A review by a Finland-registered psychologist began on 3 December 2026 and is not finished.</strong>',
    );
    expect(html).not.toMatch(/psychologist is booked/);
    expect(html).not.toContain('in progress');
  });

  it('says nobody can pay to be shown first (Amir, 23.11.2026)', () => {
    expect(html).toContain('<li>Nobody can pay to be shown first. Using it is free.</li>');
    expect(html).not.toContain('pays to be listed');
  });

  it('says Nyyti links to us, word for word, with a link to its page and no logo (Amir, 24.11.2026)', () => {
    const line =
      '<p>Nyyti ry links to Mielenreitti on its English page, <a href="https://www.nyyti.fi/en/general-information-about-mental-health/" rel="noopener">General information about mental health</a>.</p>';
    const section = html.slice(html.indexOf('How to link to it'), html.indexOf('Who runs it'));
    expect(section).toContain(line);
    // Once, in that section, and nothing else about Nyyti anywhere on the page.
    expect(html.split('Nyyti').length - 1).toBe(1);
    expect(html.split('nyyti.fi').length - 1).toBe(1);
    expect(html).not.toContain('<img');
  });

  it('keeping it up to date: check dates, the daily address test, the monthly re-check, same-day corrections', () => {
    const section = html.slice(html.indexOf('How it is kept up to date'), html.indexOf('How to link to it'));
    expect(section).toContain('date its details were last checked');
    expect(section).toContain('tested automatically each day');
    expect(section).toContain('we correct it the same day');
    // Amir, 17.11.2026, once the job had run (.github/workflows/directory-reverify.yml).
    expect(section).toContain(
      'Every entry is re-checked against its source on the 1st of each month, and the four sites that block automated readers are read by hand.',
    );
  });

  it('is under the crisis lines like every static page (invariant 1)', () => {
    expect(html.indexOf('112')).toBeGreaterThan(-1);
    expect(html.indexOf('112')).toBeLessThan(html.indexOf('<main'));
  });

  it('is open to search engines and listed in the sitemap and llms.txt, at one address', () => {
    expect(html).not.toContain('noindex');
    expect(html).toContain(`<link rel="canonical" href="https://mielenreitti.fi${PARTNER_PATH}">`);
    expect(sitemap()).toContain(`<loc>https://mielenreitti.fi${PARTNER_PATH}</loc>`);
    expect(llms()).toContain(`[${TITLE}](https://mielenreitti.fi${PARTNER_PATH})`);
  });

  it('has no em dash and no script', () => {
    expect(html).not.toContain('—');
    expect(html).not.toContain('<script');
  });
});

describe('scripts/build-partners.ts', () => {
  it('writes the page, in a production build too', () => {
    const dir = mkdtempSync(join(tmpdir(), 'partners-'));
    try {
      execFileSync(VITE_NODE, [SCRIPT, '--out', dir], { cwd: ROOT, env: { ...process.env, VERCEL_ENV: 'production' }, stdio: 'pipe' });
      expect(readFileSync(join(dir, 'partners/index.html'), 'utf8')).toBe(partnerPage());
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
