/**
 * Where you can actually go.
 *
 * This component is value #1 of V2 made visible: public, Kela, third-sector and
 * private in one list, free routes first, with what each costs. It is the
 * difference between "start with structured online therapy" and "here are three
 * ways to start it this week, and this one is free."
 *
 * It orders; it never filters. The only entries missing from a list are ones the
 * age gate removed — see `entriesForRung` and invariant 12.
 */
import { entriesForRung, languageMismatch, visitLink, type AgeBand, type DirectoryEntry } from '@reitti/engine';
import type { Budget } from '@reitti/engine';
import { directory } from '../config';
import { formatDate } from '../formatDate';
import { servicePath } from '../../services/paths';
import { t, uiLanguage } from '../i18n';

interface OptionsProps {
  rungId: string;
  careLanguage: string;
  budget?: Budget;
  ageBand?: AgeBand;
  /** Rung 2 shows who-answers and anonymity on the card, not behind a disclosure. */
  detailed?: boolean;
  /** Fold the secondary facts away (result screen; never a talking-support entry). */
  compact?: boolean;
  /** The result screen's map of where each service first appears; see `ResultPlacement`. */
  placement?: ResultPlacement;
}

/**
 * How the result screen places each service (Amir, 3.12.2026: no service
 * repeated). `firstAt` maps an entry id to the section where it first appears
 * in full, which is where "shown above" links land. `full` is what this section
 * shows as cards; anything else here is a one-line link up to its card. Nothing
 * leaves a list: the entry is still named where it fits, only not twice in full.
 */
export interface ResultPlacement {
  firstAt: ReadonlyMap<string, string>;
  full: ReadonlySet<string>;
  here: string;
}

/** Card or one-line link, and whether the card carries the anchor. */
export function placed(placement: ResultPlacement | undefined, entryId: string): { asCard: boolean; anchorId?: string } {
  if (!placement) return { asCard: true };
  if (!placement.full.has(entryId)) return { asCard: false };
  return { asCard: true, anchorId: placement.firstAt.get(entryId) === placement.here ? resultAnchor(entryId) : undefined };
}

/** The anchor a "shown above" line links to. */
export const resultAnchor = (entryId: string) => `result-svc-${entryId}`;

/**
 * Talking support keeps every fact on the card wherever it appears: CLAUDE.md
 * says each rung-2 entry shows who runs it, hours, language, anonymity, who
 * answers and its check date "on the card and not behind a disclosure".
 */
export const isTalkingSupport = (entry: DirectoryEntry) => entry.rungs.includes('peer-community');

export function Options({ rungId, careLanguage, budget, ageBand, detailed, compact, placement }: OptionsProps) {
  const entries = entriesForRung(directory, rungId, { careLanguage, budget, ageBand });

  if (entries.length === 0) {
    return <p className="option-empty">{t('directory.empty')}</p>;
  }

  return (
    <ul className="option-list" data-rung={rungId}>
      {entries.map((entry) => {
        const { asCard, anchorId } = placed(placement, entry.id);
        return asCard ? (
          <OptionCard
            key={entry.id}
            entry={entry}
            careLanguage={careLanguage}
            detailed={detailed}
            compact={compact}
            anchorId={anchorId}
          />
        ) : (
          <OptionRef key={entry.id} entry={entry} />
        );
      })}
    </ul>
  );
}

/** A service whose full card is already higher up the result screen. */
export function OptionRef({ entry }: { entry: DirectoryEntry }) {
  return (
    <li className="option-ref" data-entry-ref={entry.id}>
      <a href={`#${resultAnchor(entry.id)}`}>{t(entry.nameRef)}</a> {t('result.shownAbove')}
    </li>
  );
}

export function OptionCard({
  entry,
  careLanguage,
  detailed,
  showCost = true,
  pageLink = false,
  revealIndex,
  compact,
  anchorId,
}: {
  entry: DirectoryEntry;
  careLanguage: string;
  detailed?: boolean;
  /**
   * The cost chip. Off where the surrounding section has already said it: under
   * "Free, right now" every card is free, and inside a ladder panel the rung's
   * own cost line sits directly above. Repeating it turns a real fact into
   * wallpaper, and the page was saying "Free" eleven times.
   */
  showCost?: boolean;
  /**
   * A link to the service's own page. Only on /directory: everywhere else (the
   * result, the person-to-talk-to card, the under-18 screen, the landing page) a
   * same-tab link out of the app would lose a screen that cannot be restored and,
   * with it, the session's memory that the crisis path opened (invariants 11, 23).
   */
  pageLink?: boolean;
  /** Where a section deals its cards in on the landing page: this card's place. */
  revealIndex?: number;
  /**
   * Result screen only (Amir, 3.12.2026): who runs it, anonymity, the language
   * and format tags and the check date go behind "Details". Ignored for a
   * talking-support entry and for a `detailed` card (see `isTalkingSupport`).
   */
  compact?: boolean;
  /** An id for "shown above" links to land on; result screen only. */
  anchorId?: string;
}) {
  // The engine's answer, which the ordering uses too: an entry whose languages
  // are not stated claims none, so it warns of no mismatch.
  const speaksIt = !languageMismatch(entry, careLanguage);
  // The page in the reader's language where there is one; otherwise the link
  // says which language it opens in, before they click (Nyyti's English pages).
  const visit = visitLink(entry, uiLanguage());
  const visitLabel = visit.labelLanguage ? t(`directory.visitIn.${visit.labelLanguage}`) : t('directory.visit');
  const folded = Boolean(compact) && !detailed && !isTalkingSupport(entry);

  const operator = (
    <p className="option-operator">
      {t('directory.label.operator')}: {entry.operatorRef ? t(entry.operatorRef) : entry.operator}
    </p>
  );
  const anonymity = (
    <div>
      <dt>{t('directory.label.anonymity')}</dt>
      <dd>{t(entry.anonymityRef ?? `directory.anonymity.${entry.anonymity}`)}</dd>
    </div>
  );
  // Languages and how you reach it, as tags rather than "Label: value" rows
  // (D-37): they are short, repeated values that a reader scans, and the
  // directory filters on exactly these. Each list carries its label for
  // assistive tech. Not links, and no colour coding.
  const tags = (
    <div className="option-tags">
      <ul className="option-chips" aria-label={t('directory.label.languages')} data-tags="languages">
        {entry.languagesRef ? (
          <li className="tag-chip">{t(entry.languagesRef)}</li>
        ) : (
          entry.languages.map((l) => (
            <li key={l} className="tag-chip">
              {t(`directory.language.${l}`)}
            </li>
          ))
        )}
      </ul>
      <ul className="option-chips" aria-label={t('directory.label.formats')} data-tags="formats">
        {entry.formats.map((f) => (
          <li key={f} className="tag-chip">
            {t(`directory.format.${f}`)}
          </li>
        ))}
      </ul>
    </div>
  );
  // Shown, not hidden, everywhere but a folded result card: the date is the
  // claim's expiry, and a person can see how old our information about a
  // service actually is. Folded, it is one tap away under "Details".
  const verified = (
    <p className="option-verified mono">
      {t('directory.verifiedOn')} <time dateTime={entry.verifiedOn}>{formatDate(entry.verifiedOn, uiLanguage())}</time>
    </p>
  );

  return (
    <li
      id={anchorId}
      data-reveal={revealIndex === undefined ? undefined : 'card'}
      style={revealIndex === undefined ? undefined : ({ ['--i' as string]: revealIndex })}
      className="option-card"
      data-entry={entry.id}
      data-cost={entry.costBand}
      data-fallback={entry.fallbackOnly ? 'true' : undefined}
      data-folded={folded ? 'true' : undefined}
    >
      <div className="option-head">
        <h4 className="option-name">{t(entry.nameRef)}</h4>
        {showCost && (
          <span className="option-cost" data-cost-band={entry.costBand}>
            {t(`cost.band.${entry.costBand}`)}
          </span>
        )}
      </div>

      {!folded && operator}

      {/* Who it is for, above the cost: a free group you are not eligible for is
          not free to you. Not a filter, since we never ask. */}
      {entry.audienceRef && <p className="option-audience">{t(entry.audienceRef)}</p>}

      {entry.costNoteRef && <p className="option-cost-note">{t(entry.costNoteRef)}</p>}

      {/* The caution is part of the entry, not a footnote: an entry that carries
          one may never render without it (invariant 13). */}
      {entry.cautionRef && <p className="option-caution">{t(entry.cautionRef)}</p>}

      {/* Saying "this one is Finnish only" is the honest move. Hiding it would
          make the list look better and the person's afternoon worse. */}
      {!speaksIt && (
        <p className="option-language-warning">
          {t('directory.languageMismatch')}{' '}
          {entry.languages.map((l) => t(`directory.language.${l}`)).join(', ')}
        </p>
      )}

      <dl className={detailed ? 'option-facts option-facts-detailed' : 'option-facts'}>
        <div>
          <dt>{t('directory.label.hours')}</dt>
          <dd>{t(entry.hoursRef)}</dd>
        </div>
        {/* Omitted entirely for a website you use alone. "Who you talk to: no
            one" is a non-answer to a question nobody asked of a self-guided
            programme, and on a mental-health page it lands bleaker than it
            reads here. Where a person does answer, this is the most important
            row on the card. */}
        {entry.whoAnswers !== 'not-applicable' && (
          <div>
            <dt>{t('directory.label.whoAnswers')}</dt>
            <dd>{t(`directory.whoAnswers.${entry.whoAnswers}`)}</dd>
          </div>
        )}
        {!folded && anonymity}
      </dl>

      {!folded && tags}

      {entry.hasConsentCode && (
        <p className="option-consent-code">{t('directory.terapianavigaattori.haveCode')}</p>
      )}

      <p className="option-actions">
        <a
          className="option-link"
          href={visit.href}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={`${visitLabel}: ${t(entry.nameRef)} (${t('directory.newTab')})`}
        >
          {visitLabel}
          <span aria-hidden="true"> &#8599;</span>
        </a>
        {entry.phone && <span className="option-phone">{entry.phone}</span>}
        {/* Its own page, with the same facts at an address of its own (Amir,
            12.11.2026), linked from /directory only (see `pageLink`). None for a
            fallback-only entry: 7 Cups never gets a page that could become
            someone's first search result for it. */}
        {pageLink && !entry.fallbackOnly && (
          <a
            className="option-more"
            href={servicePath(entry.id, uiLanguage())}
            aria-label={`${t('directory.servicePage')}: ${t(entry.nameRef)}`}
          >
            {t('directory.servicePage')}
          </a>
        )}
      </p>

      {!folded && verified}

      {folded && (
        <details className="option-details">
          <summary>
            {t('directory.details')}
            {/* Which service, for someone moving between controls by screen reader. */}
            <span className="sr-only">: {t(entry.nameRef)}</span>
          </summary>
          {operator}
          <dl className="option-facts">{anonymity}</dl>
          {tags}
          {verified}
        </details>
      )}
    </li>
  );
}
