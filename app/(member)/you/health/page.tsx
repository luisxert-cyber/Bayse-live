import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { Notice } from '@/components/ui';
import { HealthForm } from '@/components/health/HealthForm';
import { saveHealthMember } from '@/lib/health/actions';
import { getI18n } from '@/lib/i18n/server';
import { HTML_LANG } from '@/lib/i18n/config';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Health check') };
}
export const dynamic = 'force-dynamic';

export default async function Health({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t, locale } = await getI18n();
  const user = await requireUser('/you/health');
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: last }, { data: profile }] = await Promise.all([
    supabase.from('health_declarations').select('created_at, expires_at, any_yes').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('profiles').select('first_name').eq('id', user.id).maybeSingle(),
  ]);
  const current = last && new Date(last.expires_at) > new Date();
  const d = (iso: string) => new Date(iso).toLocaleDateString(HTML_LANG[locale], { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <main className="page space-y-5">
      <p className="text-sm"><Link href="/you" className="text-muted">{t('← You')}</Link></p>
      <div>
        <h1 className="text-2xl font-bold uppercase">{t('Health check')}</h1>
        <p className="mt-1 text-muted">{sp.next ? t('Before your first class, please answer a few health questions and agree to our safety terms. It takes about a minute.') : t('Keep this up to date if anything about your health changes, such as an injury, a new condition or a pregnancy.')}</p>
      </div>
      {sp.saved && <Notice tone="success">{t('Thank you. Your health check is saved.')}</Notice>}
      {current && !sp.next && <Notice tone="info">{t('Last confirmed {from}. Valid until {to}.', { from: d(last.created_at), to: d(last.expires_at) })}{last.any_yes ? ` ${t('You told us about a health condition, so please keep following your doctor’s advice.')}` : ''}</Notice>}
      {last && !current && <Notice tone="warning">{t('Your health check has expired. Please confirm it again.')}</Notice>}
      <HealthForm action={saveHealthMember} next={sp.next} defaultName={profile?.first_name ?? undefined} />
    </main>
  );
}
