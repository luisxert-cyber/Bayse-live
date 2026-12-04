import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { Notice } from '@/components/ui';
import { currentDevice } from '@/lib/devices';
import { DeviceList } from '@/components/member/DeviceList';
import { signOutOthers } from '@/app/devices/actions';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('My devices') };
}
export const dynamic = 'force-dynamic';

export default async function MyDevices({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t } = await getI18n();
  const user = await requireUser('/you/devices');
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: devices }, { data: settings }, me] = await Promise.all([
    supabase.from('user_devices').select('*').eq('user_id', user.id).order('last_seen', { ascending: false }),
    supabase.from('site_settings').select('max_devices').single(),
    currentDevice(),
  ]);
  return (
    <main className="page space-y-5">
      <p className="text-sm"><Link href="/you" className="text-muted">{t('← You')}</Link></p>
      <div>
        <h1 className="text-2xl font-bold uppercase">{t('My devices')}</h1>
        <p className="mt-1 text-muted">{t('You can use BAYSE on up to {max} devices. Your membership is just for you, so please don’t share your login.', { max: settings?.max_devices ?? 2 })}</p>
      </div>
      {sp.removed && <Notice tone="success">{t('Device removed.')}</Notice>}
      {sp.others && <Notice tone="success">{t('Signed out everywhere else. Only this device is signed in now.')}</Notice>}
      <DeviceList devices={devices ?? []} thisDevice={me.id} back="/you/devices" />
      <form action={signOutOthers}><FormButton className="inline-flex min-h-[48px] items-center border border-current px-5 text-sm font-bold uppercase">{t('Sign out of all other devices')}</FormButton></form>
      <p className="text-xs text-muted">{t('See a device you don’t recognise? Sign out of the others and change your password with Forgot password on the sign-in page.')}</p>
    </main>
  );
}
