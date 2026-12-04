// Shared pieces for the translated legal pages (terms and privacy policy). The English originals live in
// app/terms/page.tsx and app/privacy/page.tsx; each file here is a translation of one of them, section for section.
// When the English changes, change every translation with it. The English version is the one that applies.
import type { ReactNode } from 'react';

export type LegalMeta = {
  /** Browser tab title. */ title: string;
  /** Heading at the top of the page. */ heading: string;
  /** The "last updated" line, written out in full. */ updated: string;
  /** "This is a translation; the English version applies." */ note: string;
};
export type TermsProps = { mail: ReactNode; questions: number; agreement: { title: string; body: string }[] };
export type PrivacyProps = { mail: ReactNode };

/** The three-column "what we collect and why" table in the privacy policy. */
export function PrivacyTable({ head, rows }: { head: [string, string, string]; rows: [string, string, string][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border border-stone text-left text-sm">
        <thead><tr className="text-xs uppercase tracking-[0.06em] text-muted">{head.map((h) => <th key={h} className="p-2 font-normal">{h}</th>)}</tr></thead>
        <tbody>{rows.map(([a, b, c]) => <tr key={a} className="border-t border-stone align-top"><td className="p-2">{a}</td><td className="p-2">{b}</td><td className="p-2">{c}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
