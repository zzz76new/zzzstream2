import { currentAccount } from '@/lib/account';

export const runtime = 'nodejs';

export async function GET() {
  const account = await currentAccount();
  return Response.json(
    account ? { authenticated: true, account } : { authenticated: false },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
