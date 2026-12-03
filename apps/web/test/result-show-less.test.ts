/**
 * Amir, 3.12.2026: the result screen shows less, with no clinical rule touched.
 * Shorter cards with the details folded away; "While you wait" once and no
 * service repeated in full; the secondary sections under "More about this
 * result". The crisis control and panel and the person to talk to are unchanged.
 *
 * What stays in view, whatever else folds:
 * - every talking-support (rung 2) card, whole (CLAUDE.md: its facts are "on the
 *   card and not behind a disclosure");
 * - the band and reflection, and the scope statement (CLAUDE.md: a result shows
 *   band + reflection and carries the scope statement).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { route, type AgeBand, type Budget, type Duration, type RoutingInput, type SafetyFlag } from '@reitti/engine';
import { Result } from '../src/components/Result';
import { directory, ladder, rules } from '../src/config';
import { setUiLanguage, t } from '../src/i18n';

const LANGS = ['en', 'fi', 'sv'] as const;
const DURATIONS: Duration[] = ['under-a-month', '1-6-months', '6-12-months', 'over-a-year'];
const AGES: AgeBand[] = ['18-29', '30-plus'];
const BUDGETS: Budget[] = ['none', 'low', 'moderate', 'flexible'];
const DOMAINS = ['mood', 'anxiety', 'social'];
const FLAGS: SafetyFlag[][] = [[], ['trauma' as SafetyFlag], ['substance' as SafetyFlag]];

afterEach(() => setUiLanguage('en'));

function render(
  severity: number,
  duration: Duration,
  lang: (typeof LANGS)[number],
  ageBand: AgeBand,
  budget: Budget,
  primaryDomain = 'mood',
  safetyFlags: SafetyFlag[] = [],
) {
  setUiLanguage(lang);
  const input: RoutingInput = { severity, primaryDomain, duration, budget, language: lang, safetyFlags, ageBand };
  const routing = route(input, rules as never, ladder as never);
  return renderToStaticMarkup(
    createElement(Result, {
      results: [],
      routing,
      careLanguage: lang,
      budget,
      ageBand,
      onRestart() {},
      onClearData() {},
      onHowItWorks() {},
    }),
  );
}

function* cases() {
  for (const lang of LANGS)
    for (let severity = 0; severity <= 4; severity++)
      for (const duration of DURATIONS)
        for (const ageBand of AGES)
          for (const budget of BUDGETS)
            for (const domain of DOMAINS)
              for (const flags of FLAGS)
                yield {
                  lang,
                  severity,
                  duration,
                  ageBand,
                  budget,
                  domain,
                  flags: flags.join('+') || 'none',
                  html: render(severity, duration, lang, ageBand, budget, domain, flags),
                };
}
const ALL = [...cases()];
const label = (c: (typeof ALL)[number]) => `${c.lang} s${c.severity} ${c.duration} ${c.ageBand} ${c.budget} ${c.domain} ${c.flags}`;

const cardsOf = (html: string) => [...html.matchAll(/<li id="result-svc-([^"]+)"[^>]*class="option-card"/g)].map((m) => m[1]);
/** Each result card's id, whole markup and position, matching nested <li> correctly. */
function cardBlocks(html: string): { id: string; html: string; at: number }[] {
  const out: { id: string; html: string; at: number }[] = [];
  for (const m of html.matchAll(/<li id="result-svc-([^"]+)"/g)) {
    let depth = 0;
    const re = /<li[\s>]|<\/li>/g;
    re.lastIndex = m.index!;
    for (let x = re.exec(html); x; x = re.exec(html)) {
      depth += x[0] === '</li>' ? -1 : 1;
      if (depth === 0) {
        out.push({ id: m[1], html: html.slice(m.index!, x.index + 5), at: m.index! });
        break;
      }
    }
  }
  return out;
}
const talking = new Set(directory.filter((e) => e.rungs.includes('peer-community')).map((e) => e.id));

describe('no service repeated in full, and no step reduced to links', () => {
  it('each anchor once, and every "shown above" line points to a card higher up', () => {
    for (const c of ALL) {
      const ids = cardsOf(c.html);
      expect(new Set(ids).size, label(c)).toBe(ids.length);
      for (const m of c.html.matchAll(/<li class="option-ref" data-entry-ref="([^"]+)"><a href="#result-svc-([^"]+)">/g)) {
        expect(m[1], label(c)).toBe(m[2]);
        const target = c.html.indexOf(`id="result-svc-${m[2]}"`);
        expect(target, `${label(c)}: ${m[2]} has no card above`).toBeGreaterThan(-1);
        expect(target, label(c)).toBeLessThan(m.index!);
      }
    }
  });

  // With RECOMMEND_RUNG off no rung may stand out (CLAUDE.md), and a rung of
  // nothing but links would: so a rung whose services all appeared above keeps
  // its cards. The review of #49 found the computed rung collapsing this way.
  it('every fitting step shows at least one card', () => {
    let repeatsSeen = 0;
    for (const c of ALL) {
      for (const m of c.html.matchAll(/<li class="fitting-rung" data-rung="([^"]+)"[^>]*>([\s\S]*?)(?=<li class="fitting-rung"|<\/ol>)/g)) {
        const list = m[2].slice(m[2].indexOf('<ul class="option-list"'), m[2].indexOf('</ul>') + 5);
        expect(list, `${label(c)} ${m[1]}`).toMatch(/class="option-card"/);
        if (list.includes('option-ref')) repeatsSeen++;
      }
    }
    expect(repeatsSeen).toBeGreaterThan(0);
  });

  it('the person to talk to is always a full card, first', () => {
    for (const c of ALL) {
      const human = c.html.slice(c.html.indexOf('class="human-option"'), c.html.indexOf('</section>', c.html.indexOf('class="human-option"')));
      expect(human, label(c)).toMatch(/class="option-card"/);
      expect(human, label(c)).not.toContain('data-folded');
    }
  });
});

describe('"While you wait" once', () => {
  it('exactly one block when any fitting step is a referral, none otherwise', () => {
    let sawReferral = 0;
    for (const c of ALL) {
      const blocks = c.html.match(/class="while-you-wait"/g)?.length ?? 0;
      const referral = /class="fitting-rung" data-rung="(nettiterapia|short-term-individual|kela-rehabilitative)"/.test(c.html);
      expect(blocks, label(c)).toBe(referral ? 1 : 0);
      if (referral) sawReferral++;
    }
    expect(sawReferral).toBeGreaterThan(0);
  });
});

describe('shorter cards, but never for talking support', () => {
  it('a talking-support card is never folded and keeps its facts on the card', () => {
    for (const c of ALL) {
      for (const card of cardBlocks(c.html)) {
        if (!talking.has(card.id)) continue;
        expect(card.html, `${label(c)} ${card.id}`).not.toContain('data-folded');
        expect(card.html, `${label(c)} ${card.id}`).not.toContain('class="option-details"');
        expect(card.html, `${label(c)} ${card.id}`).toContain('class="option-operator"');
        expect(card.html, `${label(c)} ${card.id}`).toContain('class="option-verified mono"');
      }
    }
  });

  it('a folded card keeps name, cost, hours and the link in view, and the rest one tap away', () => {
    let folded = 0;
    for (const c of ALL) {
      for (const card of cardBlocks(c.html)) {
        if (!card.html.includes('data-folded="true"')) continue;
        folded++;
        const id = card.id;
        const m = card.html.match(/^([\s\S]*?)<details class="option-details"><summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/);
        expect(m, `${label(c)} ${id}`).not.toBeNull();
        const [, shown, summary, hidden] = m!;
        expect(talking.has(id), id).toBe(false);
        // "Details", then the service's name for screen readers.
        expect(summary.startsWith(t('directory.details', c.lang)), `${label(c)} ${id}`).toBe(true);
        expect(summary, `${label(c)} ${id}`).toContain('class="sr-only"');
        for (const cls of ['option-name', 'option-cost', 'option-facts', 'option-link']) expect(shown, `${label(c)} ${id} ${cls}`).toContain(`class="${cls}`);
        for (const cls of ['option-operator', 'option-tags', 'option-verified']) expect(hidden, `${label(c)} ${id} ${cls}`).toContain(`class="${cls}`);
      }
    }
    expect(folded).toBeGreaterThan(0);
  });
});

describe('"More about this result"', () => {
  it('holds how these were chosen and every step with its cost; band, reflection and scope statement stay in view', () => {
    for (const c of ALL) {
      const start = c.html.indexOf('<details class="result-more">');
      const end = c.html.indexOf('</details>', c.html.indexOf('class="ladder-overview'));
      expect(start, label(c)).toBeGreaterThan(-1);
      const more = c.html.slice(start, end);
      expect(more, label(c)).toContain(`<summary>${t('result.more', c.lang)}</summary>`);
      expect(more, label(c)).toContain('class="ladder-overview');
      const reasons = c.html.indexOf('class="reasons"');
      if (reasons > -1) expect(reasons > start && reasons < end, label(c)).toBe(true);
      // In view: outside the fold.
      const band = c.html.indexOf(t('result.band.heading', c.lang));
      expect(band, label(c)).toBeGreaterThan(-1);
      expect(band, label(c)).toBeLessThan(start);
      const scope = c.html.indexOf('class="scope-statement"');
      expect(scope, label(c)).toBeGreaterThan(end);
      expect(c.html.indexOf('class="disclaimer"'), label(c)).toBeLessThan(start);
    }
  });
});
