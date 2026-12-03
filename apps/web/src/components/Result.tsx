/**
 * The result.
 *
 * V2 moved this screen behind the line HUS drew. Terapianavigaattori — anonymous,
 * validated, CE-marked under MDR, 367,506 cumulative users — deliberately makes
 * no automated conclusion and no treatment recommendation: a professional decides
 * at the ensijäsennys visit. Every EU/UK tool that does map scores to a care
 * level is a regulated device. So with `RECOMMEND_RUNG` off (the default), this
 * screen shows a band, a reflection, and the two or three rungs that fit — in
 * ascending ladder order, with what each costs and where to actually go — and
 * the person chooses.
 *
 * The rules engine still computed a single rung. It is deliberately not surfaced,
 * and `fittingRungs` sorts by ladder level so it cannot leak through position
 * either (invariant 9).
 *
 * The print view is the client-side PDF export from architecture v2 §7: produced
 * from on-device data by the browser, so it adds no health-data liability.
 */
import { useEffect, useState } from 'react';
import {
  entriesForRung,
  fittingRungs,
  humanOptionFor,
  type AgeBand,
  type Budget,
  type RoutingOutput,
  type Rung,
  type ScoreResult,
  mayAskForRating,
} from '@reitti/engine';
import type { RatingContext } from '@reitti/engine';
import { directory, feedback, humanFallback, instrumentById, ladder } from '../config';
import { t } from '../i18n';
import { Rating } from './Rating';
import { Feedback } from './Feedback';
import { RECOMMEND_RUNG } from '../flags';
import { Options } from './Options';
import { HumanOption } from './HumanOption';
import { LadderOverview } from './LadderOverview';
import { WhileYouWait, isReferralRung, whileYouWaitEntries } from './WhileYouWait';
import { GroupWaitlist } from './GroupWaitlist';

interface ResultProps {
  results: ScoreResult[];
  routing: RoutingOutput;
  careLanguage: string;
  budget: Budget;
  ageBand?: AgeBand;
  onRestart: () => void;
  onClearData: () => void;
  onHowItWorks: () => void;
  /**
   * Has the crisis path opened at any point this session? Sticky, and owned by
   * `App`, because the rating must stay away for the rest of the visit and not
   * just on the screen where it happened.
   */
  crisisTriggeredInSession?: boolean;
  /**
   * Screeners this run would have opened but that have no official translation
   * in the reader's language, so were not put to them (D-36). Non-empty, the
   * result says so in one line, in that language.
   */
  notOfferedInLanguage?: string[];
}

export function Result({
  results,
  routing,
  careLanguage,
  budget,
  ageBand = '30-plus',
  onRestart,
  onClearData,
  onHowItWorks,
  crisisTriggeredInSession = false,
  notOfferedInLanguage = [],
}: ResultProps) {
  const fitting = fittingRungs(routing, ladder);

  // "Save or print this summary" is what someone hands a professional, so it
  // prints what is folded too: the reasons, the ladder with its costs and each
  // card's details. Opened for the print, closed again after.
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    const open = () => {
      opened = [...document.querySelectorAll<HTMLDetailsElement>('.result-more:not([open]), .option-details:not([open])')];
      for (const d of opened) d.open = true;
    };
    const close = () => {
      for (const d of opened) d.open = false;
      opened = [];
    };
    window.addEventListener('beforeprint', open);
    window.addEventListener('afterprint', close);
    return () => {
      window.removeEventListener('beforeprint', open);
      window.removeEventListener('afterprint', close);
    };
  }, []);

  // The budget the person is exploring with right now. Starts at what they told
  // us and can be changed here — a reordering is more honestly explained by
  // letting someone try it than by asking once and applying it silently.
  const [exploredBudget, setExploredBudget] = useState<Budget>(budget);

  /** Asked once and shared, so the pair cannot disagree about whether to render. */
  const ratingContext: RatingContext = {
    screen: 'result',
    crisisTriggeredInSession: crisisTriggeredInSession || routing.crisis,
    safetyFlags: results.flatMap((result) => result.safetyFlags),
    ageBand,
  };

  return (
    <section>
      <header className="result-header">
        <p className="eyebrow" style={{ marginBottom: '0.5rem', color: 'var(--accent)' }}>
          {RECOMMEND_RUNG ? t('result.suggested.eyebrow') : t('result.eyebrow')}
        </p>
        <h1 className="section-title">
          {RECOMMEND_RUNG && routing.suggestedRung
            ? t(routing.suggestedRung.labelRef)
            : t('result.heading')}
        </h1>
      </header>

      <p className="disclaimer">{t('app.notDiagnosis')}</p>

      {/* The branch had a screener this language has no official version of.
          It was not asked, and the rungs below fit without it. Said once. */}
      {notOfferedInLanguage.length > 0 && <p className="result-not-offered">{t('result.notOfferedInLanguage')}</p>}

      {/* C1: a person to talk to, above the rungs, whatever the questions said. */}
      <HumanOption careLanguage={careLanguage} ageBand={ageBand} />

      {RECOMMEND_RUNG ? (
        <RecommendedRung
          routing={routing}
          careLanguage={careLanguage}
          budget={exploredBudget}
          ageBand={ageBand}
        />
      ) : (
        <FittingRungs
          rungs={fitting}
          careLanguage={careLanguage}
          budget={exploredBudget}
          ageBand={ageBand}
        />
      )}

      <div style={{ marginTop: '2rem' }}>
        <p className="tags-label" style={{ marginTop: 0 }}>
          {t('result.band.heading')}
        </p>
        {results.map((result) => {
          const instrument = instrumentById(result.instrumentId);
          return (
            <div key={result.instrumentId} className="score-row">
              <div className="score-row-head">
                <span className="score-name">{instrument.name}</span>
                <span className="score-value">
                  {result.score}
                  {maxScoreLabel(result.instrumentId)}
                </span>
              </div>
              <p className="reflection">{t(result.reflectionRef)}</p>
            </div>
          );
        })}
      </div>

      {/* Amir, 3.12.2026: the parts most people skip, folded under one line.
          Band and reflection stay above and the scope statement below, in view
          (CLAUDE.md: a result shows band + reflection and carries the scope
          statement). Folded, not removed: one tap opens all of it. */}
      <details className="result-more">
        <summary>{t('result.more')}</summary>
        {/* The clinician's sign-off line, shown to the person unchanged. One string,
            so the explanation can never drift from the rule that actually fired.
            With the flag off these lines explain how the *set* was assembled — which
            is what actually happened — so the heading says "these", not "this". */}
        {routing.reasons.length > 0 && (
          <div className="reasons">
            <p className="reasons-label">{t('result.howChosen')}</p>
            <ul>
              {routing.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            <p className="reasons-foot">{t('result.howChosen.foot')}</p>
            {/* The natural place for it: somebody reading why they were routed
                here is the person most likely to want the whole mechanism. */}
            <button type="button" className="link" onClick={onHowItWorks}>
              {t('howItWorks.navLabel')}
            </button>
          </div>
        )}

        {routing.providerTags.length > 0 && (
          <div className="tags">
            <p className="tags-label">{t('result.tags.heading')}</p>
            <ul>
              {routing.providerTags.map((tag) => (
                <li key={tag} className="tag">
                  {TAG_COPY[tag] ?? tag}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* A2: the whole ladder with what each step costs. Budget reorders it and
            never shortens it — invariant 7. */}
        <LadderOverview budget={exploredBudget} onBudgetChange={setExploredBudget} />

      </details>

      <ScopeStatement />

      <p className="fine-print" style={{ marginTop: '1.5rem' }}>
        {t('app.onDevice')}
      </p>

      {/* The rating and the note box, as one block at the foot of the result.
          Both appear together or not at all, and never on the crisis path:
          `mayAskForRating` is asked with this session's crisis history and this
          result's own safety flags. Any flag counts, not only the crisis one:
          trauma and substance flags do not open the crisis panel, but they are
          not a moment to ask someone to rate a page either.

          Suppressing the note box alongside the rating takes nothing away. The
          header carries the same form on every screen, including this one, so a
          person who wants to write still can. What it avoids is a free-text box
          sitting under a crisis-flagged result, which is the one place the copy
          inside it is warning people away from. */}
      {mayAskForRating(feedback.rating, ratingContext) && (
        <div className="result-feedback">
          <Rating {...ratingContext} />
          <Feedback />
        </div>
      )}

      <div className="panel-actions no-print">
        <button type="button" className="btn" onClick={() => window.print()}>
          {t('result.print')}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onRestart}>
          {t('app.startOver')}
        </button>
      </div>

      <button type="button" className="link danger no-print" onClick={onClearData}>
        {t('result.clearData')}
      </button>

      <p className="mono audit no-print">
        Rules version {routing.rulesVersion} · matched {routing.matchedRuleId}
        {routing.appliedModifierIds.length > 0 && ` + ${routing.appliedModifierIds.join(', ')}`}
      </p>
    </section>
  );
}

/**
 * The default consumer view: a set, in ladder order, with no member marked as
 * the answer. Every rung carries the same heading weight and the same affordances
 * on purpose — a visual hierarchy here would be a recommendation.
 */
function FittingRungs({
  rungs,
  careLanguage,
  budget,
  ageBand,
}: {
  rungs: Rung[];
  careLanguage: string;
  budget?: Budget;
  ageBand: AgeBand;
}) {
  if (rungs.length === 0) return null;

  // Amir, 3.12.2026: "While you wait" once, after the first referral rung, which
  // still keeps every referral from standing alone (C2, invariant 16): the
  // block is the same for every referral rung, so a second copy only repeated it.
  const firstReferral = rungs.find((rung) => isReferralRung(rung.id))?.id;
  const { firstAt, fullAt } = placements(rungs, firstReferral, { careLanguage, budget, ageBand });
  const at = (here: string) => ({ firstAt, full: fullAt.get(here) ?? new Set<string>(), here });

  return (
    <section className="fitting" data-fitting-count={rungs.length}>
      <h2 className="fitting-heading">{t('result.fittingRungs.heading')}</h2>
      <p className="fitting-help">{t('result.fittingRungs.help')}</p>

      <ol className="fitting-list">
        {rungs.map((rung) => (
          <li key={rung.id} className="fitting-rung" data-rung={rung.id} data-level={rung.level}>
            <div className="fitting-rung-head">
              <h3 className="fitting-rung-name">{t(rung.labelRef)}</h3>
              <span className="fitting-rung-cost">{t(rung.costLabelRef)}</span>
            </div>
            <p className="fitting-rung-description">{t(rung.descriptionRef)}</p>
            <Options
              rungId={rung.id}
              careLanguage={careLanguage}
              budget={budget}
              ageBand={ageBand}
              detailed={rung.id === RUNG_TWO}
              compact
              placement={at(`rung:${rung.id}`)}
            />
            {/* A3: on the group rung itself, pooling is the point. */}
            {rung.id === 'group-therapy' && (
              <GroupWaitlist rungId={rung.id} careLanguage={careLanguage} />
            )}
            {/* C2: a referral is a queue. Nobody leaves this screen with only a
                link to join it. */}
            {rung.id === firstReferral && (
              <WhileYouWait
                careLanguage={careLanguage}
                ageBand={ageBand}
                rungId={rung.id}
                compact
                placement={at(WYW)}
              />
            )}
          </li>
        ))}
      </ol>

      <p className="fitting-you-choose">{t('result.youChoose')}</p>
    </section>
  );
}

/**
 * The regulated view, behind `RECOMMEND_RUNG`. Unchanged from V1 in substance:
 * one suggested rung and the "too much / not enough" pair either side.
 */
function RecommendedRung({
  routing,
  careLanguage,
  budget,
  ageBand,
}: {
  routing: RoutingOutput;
  careLanguage: string;
  budget?: Budget;
  ageBand: AgeBand;
}) {
  const suggested = routing.suggestedRung;
  if (!suggested) return null;

  return (
    <section className="recommended" data-recommended-rung={suggested.id}>
      <p className="rung-description">{t(suggested.descriptionRef)}</p>
      <Options
        rungId={suggested.id}
        careLanguage={careLanguage}
        budget={budget}
        ageBand={ageBand}
        detailed={suggested.id === RUNG_TWO}
      />
      {isReferralRung(suggested.id) && (
        <WhileYouWait careLanguage={careLanguage} ageBand={ageBand} rungId={suggested.id} />
      )}

      {routing.adjacentRungs.below && (
        <div className="adjacent">
          <p className="adjacent-label">{t('result.adjacent.below')}</p>
          <p className="adjacent-rung">{t(routing.adjacentRungs.below.labelRef)}</p>
          <p className="adjacent-description">{t(routing.adjacentRungs.below.descriptionRef)}</p>
        </div>
      )}
      {routing.adjacentRungs.above && (
        <div className="adjacent">
          <p className="adjacent-label">{t('result.adjacent.above')}</p>
          <p className="adjacent-rung">{t(routing.adjacentRungs.above.labelRef)}</p>
          <p className="adjacent-description">{t(routing.adjacentRungs.above.descriptionRef)}</p>
        </div>
      )}
    </section>
  );
}

/**
 * B3. Present on every result render, in both flag states, and in the print
 * view — a summary handed to a professional needs to say what it is not.
 */
export function ScopeStatement() {
  return (
    <aside className="scope-statement" role="note">
      <p className="scope-statement-title">{t('result.scopeStatement.title')}</p>
      <p className="scope-statement-body">{t('result.scopeStatement.body')}</p>
    </aside>
  );
}

/**
 * Rung 2 — the talking-support rung. Its cards show who answers, the hours and
 * the anonymity on the card rather than behind a disclosure, because choosing
 * between a crisis professional, a trained volunteer and a peer with lived
 * experience is a real choice and it should not need a click to see.
 */
const RUNG_TWO = 'peer-community';

const HUMAN = 'human';
const WYW = 'while-you-wait';

/**
 * How each service is placed on the result, in page order: the person to talk
 * to, then each fitting rung, with "While you wait" straight after the first
 * referral rung. A service seen higher up becomes a one-line link, EXCEPT where
 * that would leave a section with no card at all: then the section shows its
 * cards in full. A rung of nothing but links would set it apart from the others,
 * and with RECOMMEND_RUNG off no rung may carry a visual distinction (CLAUDE.md);
 * the rung that collapsed was often the computed one.
 *
 * Computed up front rather than recorded while rendering, so a double render
 * (StrictMode) cannot mark everything as already shown.
 */
function placements(
  rungs: Rung[],
  firstReferral: string | undefined,
  { careLanguage, budget, ageBand }: { careLanguage: string; budget?: Budget; ageBand: AgeBand },
): { firstAt: ReadonlyMap<string, string>; fullAt: ReadonlyMap<string, ReadonlySet<string>> } {
  const firstAt = new Map<string, string>();
  const fullAt = new Map<string, Set<string>>();
  const place = (ids: string[], here: string) => {
    const fresh = ids.filter((id) => !firstAt.has(id));
    fullAt.set(here, new Set(fresh.length > 0 ? fresh : ids));
    for (const id of fresh) firstAt.set(id, here);
  };
  place([humanOptionFor(directory, careLanguage, ageBand, humanFallback).id], HUMAN);
  for (const rung of rungs) {
    place(entriesForRung(directory, rung.id, { careLanguage, budget, ageBand }).map((e) => e.id), `rung:${rung.id}`);
    if (rung.id === firstReferral) {
      const { selfHelp, peer } = whileYouWaitEntries(ageBand);
      place([...selfHelp, ...peer].map((e) => e.id), WYW);
    }
  }
  return { firstAt, fullAt };
}

/** Plain-language tag copy. Tags come from config; unknown ones fall back to the raw id. */
const TAG_COPY: Record<string, string> = {
  'trauma-informed': 'Someone trained in trauma-informed care',
  'substance-aware': 'Support that includes alcohol or substance use',
  'language-match-needed': 'Check they work in your language',
  'public-first': 'Free and public options first',
  'free-options': 'There are no-cost routes into this',
  'group-suitable': 'A group is likely a good fit',
  structured: 'A structured, session-by-session programme',
  'long-term': 'Longer-term support rather than a short block',
  'psychiatrist-referral': "You'll need a doctor's or psychiatrist's statement",
  priority: 'Worth arranging soon rather than waiting',
  preventive: 'Prevention and maintenance rather than treatment',
};

function maxScoreLabel(instrumentId: string): string {
  const instrument = instrumentById(instrumentId);
  const max = instrument.items.reduce((sum, item) => {
    const scale = item.scale ?? instrument.scale ?? [];
    return sum + Math.max(...scale.map((o) => o.value));
  }, 0);
  const ceiling = instrument.scoreTransform ? max * instrument.scoreTransform.multiplier : max;
  return ` / ${ceiling}`;
}
