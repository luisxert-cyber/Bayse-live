import { FormButton } from '@/components/ui/FormButton';
import { removeDevice } from '@/app/devices/actions';
import { getI18n } from '@/lib/i18n/server';
import { HTML_LANG } from '@/lib/i18n/config';

type D = { id: string; device_id: string; label: string; first_seen: string; last_seen: string };
export async function DeviceList({ devices, thisDevice, back }: { devices: D[]; thisDevice: string | null; back: string }) {
  const { t, locale } = await getI18n();
  const when = (iso: string) => new Date(iso).toLocaleDateString(HTML_LANG[locale], { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <ul className="divide-y divide-stone border border-stone">
      {devices.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-3 p-4 text-sm">
          <div>
            <p className="font-bold">{d.label}{d.device_id === thisDevice ? ` (${t('this device')})` : ''}</p>
            <p className="text-xs text-muted">{t('First used {first} · last used {last}', { first: when(d.first_seen), last: when(d.last_seen) })}</p>
          </div>
          {d.device_id !== thisDevice && (
            <form action={removeDevice}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="back" value={back} />
              <FormButton className="inline-flex min-h-[40px] items-center border border-current px-3 text-xs font-bold uppercase">{t('Remove')}</FormButton></form>
          )}
        </li>
      ))}
      {!devices.length && <li className="p-4 text-sm text-muted">{t('No devices yet.')}</li>}
    </ul>
  );
}
