import { Controller, Get, Query } from '@nestjs/common';
import type { FeedTab } from '@savepoint/shared';
import { z } from 'zod';
import { CurrentUser, OptionalAuth, type AuthUser } from '../auth/auth.guard';
import { ZodPipe } from '../core/zod.pipe';
import { FeedService } from './feed.service';

const feedQuery = z.object({
  tab: z.enum(['for-you', 'following']).default('for-you'),
  cursor: z.string().max(200).optional(),
});

@Controller('feed')
export class FeedController {
  constructor(private readonly feed: FeedService) {}

  /** GET /feed?tab=for-you|following&cursor=... — "Para você" funciona sem login; "Seguindo" exige. */
  @Get()
  @OptionalAuth()
  page(@Query(new ZodPipe(feedQuery)) query: { tab: FeedTab; cursor?: string }, @CurrentUser() user?: AuthUser) {
    return this.feed.page(query.tab, user?.id, query.cursor);
  }
}
