import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';

// `updated` is the English date ("Last updated …" is added here). A translated page passes the whole line as
// `updatedLine` instead, plus a `note` saying it is a translation and the English version applies.
export function LegalPage({ title, updated, updatedLine, note, children }: { title: string; updated?: string; updatedLine?: string; note?: string; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{updatedLine ?? `Last updated ${updated}`}</p>
        {note ? <p className="mt-3 border border-stone p-3 text-sm text-muted">{note}</p> : null}
        <div className="prose-bayse mt-8 space-y-4 text-[15px] leading-7 [&_h2]:mt-8 [&_h2]:font-serif [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc">{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}
