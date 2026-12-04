import { Fragment, type ReactNode } from 'react';

/**
 * Shows a translated sentence that has bold words in it. The bold part is marked in the wording itself, so
 * each language can put it where it belongs. Wrap the translated sentence: rich(t(sentence)), where the sentence
 * reads "<b>Nothing to pay today.</b> Add your card to start."
 * Only <b>…</b> is understood; everything else is shown as plain text, never as HTML.
 */
export function rich(text: string, boldClass = 'text-ink'): ReactNode {
  return text.split(/(<b>.*?<\/b>)/g).map((part, i) => (part.startsWith('<b>') && part.endsWith('</b>')
    ? <strong key={i} className={boldClass}>{part.slice(3, -4)}</strong>
    : <Fragment key={i}>{part}</Fragment>));
}
