'use client';

import { useEffect, useState } from 'react';

/** Shown on the free trial page to someone who arrived through a member's Refer a friend link. */
export function InvitedNote() {
  const [invited, setInvited] = useState(false);
  useEffect(() => { setInvited(new URLSearchParams(window.location.search).has('invited')); }, []);
  if (!invited) return null;
  return (
    <div role="status" className="border-b border-white bg-white px-4 py-3 text-center text-sm font-bold text-black" data-invited>
      A friend has invited you to The BAYSE Club. Your 7 days free are ready when you are.
    </div>
  );
}
