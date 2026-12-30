'use client';

import { Avatar } from './bits';
import { AvatarTarget, usePendingUser } from './CoverMorph';
import { Skel } from './Skeleton';

/** Avatar no esqueleto do perfil: o da pessoa clicada; sem clique num avatar, um círculo cinza. */
export function PendingAvatar({ size }: { size: number }) {
  const user = usePendingUser();
  if (!user) return <Skel w={size} h={size} r="50%" />;
  return (
    <AvatarTarget username={user.username}>
      <Avatar user={user} size={size} />
    </AvatarTarget>
  );
}
