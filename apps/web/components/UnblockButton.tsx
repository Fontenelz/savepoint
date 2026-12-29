"use client";

import { useTransition } from "react";
import { blockAction } from "@/app/actions";

export function UnblockButton({ username }: { username: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn btn-sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await blockAction(username, false);
        })
      }
    >
      {pending ? "Desbloqueando…" : "Desbloquear"}
    </button>
  );
}
