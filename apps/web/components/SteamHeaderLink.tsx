'use client';

import { SteamLogo } from '@phosphor-icons/react';
import Link from 'next/link';

/**
 * Atalho "Conectar Steam" no cabeçalho, ao lado do "+", só para quem ainda não conectou.
 * Substitui o cartão grande da home. A dica aparece no hover (só com mouse); no toque o link leva
 * direto à página da Steam, que explica a importação.
 */
export function SteamHeaderLink() {
  return (
    <Link
      href="/settings/steam"
      className="btn btn-sm steam-header-link"
      aria-label="Conectar Steam: importe seus jogos e horas jogadas"
      data-tip="Conectar Steam: importe seus jogos e horas"
    >
      <SteamLogo size={18} weight="fill" />
    </Link>
  );
}
