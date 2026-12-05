import Link from 'next/link';
import { cookies } from 'next/headers';
import { requireUser } from '@/lib/auth/session';
import { getI18n } from '@/lib/i18n/server';
import { buttonClass, Notice } from '@/components/ui';
import { FormButton } from '@/components/ui/FormButton';
import { googleConnection, googleCookie, googleHealthConfig, readGoogleCookie, wearableCalories } from '@/lib/daily/google-health';

export default async function Wearables({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const [user, { t, locale }, jar, status] = await Promise.all([requireUser('/you/wearables'), getI18n(), cookies(), searchParams]);
  const config = googleHealthConfig();
  const saved = config ? readGoogleCookie(config.key, jar.get(googleCookie)?.value, googleConnection) : null;
  const connection = saved && saved.user === user.id && saved.expires > Date.now() ? saved : null;
  const calories = config && connection ? await wearableCalories(config, connection.refresh).catch(() => undefined) : null;
  return (
    <main className="page space-y-4">
      <Link href="/you/progress" className="text-sm underline">{t('Progress')}</Link>
      <h1 className="text-2xl font-bold">{t('Wearables')}</h1>
      <section className="space-y-3 border border-stone p-4">
        <h2 className="font-bold">Fitbit / Google Pixel Watch</h2>
        <p>{t('Connect Google Health to see today’s active calorie estimate from your wearable on this browser.')}</p>
        {status.google === 'failed' && <Notice tone="warning">{t('Google Health could not connect. Please try again.')}</Notice>}
        {status.google === 'local-disconnect' && <Notice tone="warning">{t('Removed from this browser. Check your Google Account to revoke access.')}</Notice>}
        {connection ? <>
          {calories === undefined ? <Notice tone="warning">{t('Google Health is unavailable. Reconnect or try again later.')}</Notice>
            : calories === null ? <p>{t('No wearable data for today yet.')}</p>
            : <p>{t('Today’s wearable estimate: {n} kcal', { n: new Intl.NumberFormat(locale).format(calories) })}</p>}
          <form action="/api/wearables/google/disconnect" method="post">
            <FormButton className={buttonClass('secondary')}>{t('Disconnect Google Health')}</FormButton>
          </form>
        </> : config ? <form action="/api/wearables/google/connect" method="get">
          <FormButton className={buttonClass('secondary')}>{t('Connect Google Health')}</FormButton>
        </form>
          : <p>{t('Google Health is not available yet.')}</p>}
      </section>
    </main>
  );
}
