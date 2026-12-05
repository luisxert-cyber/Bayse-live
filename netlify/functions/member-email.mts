export const config = { schedule: '*/5 * * * *' };

export default async function memberEmail() {
  const secret = process.env.BAYSE_MEMBER_EMAIL_JOB_SECRET;
  if (process.env.BAYSE_MEMBER_EMAILS !== 'true' || !secret) return new Response(null, { status: 204 });
  return fetch('https://www.thebayseclub.com/api/jobs/member-email', {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}` },
    redirect: 'error',
  });
}
