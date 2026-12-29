import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/** Limites por pessoa. Generosos para uso normal; param scripts e cliques em rajada. */
export const LIMITS = {
  like: { max: 120, windowMs: 10 * 60 * 1000 },
  comment: { max: 20, windowMs: 10 * 60 * 1000 },
  follow: { max: 60, windowMs: 10 * 60 * 1000 },
  report: { max: 10, windowMs: 10 * 60 * 1000 },
} as const;

export type LimitedAction = keyof typeof LIMITS;

/**
 * Limite de frequência das ações sociais. Um único INSERT … ON CONFLICT conta e, se a janela venceu,
 * recomeça a contagem — atômico, então cliques simultâneos não escapam do limite.
 */
@Injectable()
export class RateLimitService {
  constructor(private readonly prisma: PrismaService) {}

  async hit(action: LimitedAction, userId: string) {
    const { max, windowMs } = LIMITS[action];
    const key = `${action}:${userId}`;
    const [row] = await this.prisma.$queryRaw<{ count: number; windowStart: Date }[]>`
      INSERT INTO "RateLimit" ("key", "count", "windowStart") VALUES (${key}, 1, now() AT TIME ZONE 'UTC')
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimit"."windowStart" < (now() AT TIME ZONE 'UTC') - make_interval(secs => ${windowMs / 1000})
                       THEN 1 ELSE "RateLimit"."count" + 1 END,
        "windowStart" = CASE WHEN "RateLimit"."windowStart" < (now() AT TIME ZONE 'UTC') - make_interval(secs => ${windowMs / 1000})
                             THEN now() AT TIME ZONE 'UTC' ELSE "RateLimit"."windowStart" END
      RETURNING "count", "windowStart"`;
    if (row.count <= max) return;
    const minutes = Math.max(1, Math.ceil((row.windowStart.getTime() + windowMs - Date.now()) / 60000));
    throw new HttpException(
      `Muitas ações seguidas. Tente de novo em ${minutes} minuto${minutes > 1 ? 's' : ''}.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
