import { Connections } from '@/components/Connections';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const [{ username }, { page = '1' }] = await Promise.all([params, searchParams]);
  return <Connections username={username} kind="following" page={page} />;
}
