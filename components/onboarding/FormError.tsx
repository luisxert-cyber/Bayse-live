'use client';
import { useI18n } from '@/lib/i18n/client';

// The server sends its messages in English; they are put into the visitor's language here, where they are shown.
export function FormError({ message }: { message?: string }) {
  const { t } = useI18n();
  if (!message) return null;
  return <p role="alert" className="rounded-2xl border border-clay/40 bg-clay/10 px-4 py-3 text-sm text-ink">{t(message)}</p>;
}
