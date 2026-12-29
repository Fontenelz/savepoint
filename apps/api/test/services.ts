import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../src/auth/auth.service';
import type { GoogleAuthService } from '../src/auth/google.service';
import { JourneyService } from '../src/core/journey.service';
import { StatsService } from '../src/core/stats.service';
import { RateLimitService } from '../src/core/rate-limit.service';
import { BlocksService } from '../src/core/blocks.service';
import { FeedService } from '../src/feed/feed.service';
import { NotificationsService } from '../src/core/notifications.service';
import { UsersService } from '../src/users/users.service';
import { LogsService } from '../src/logs/logs.service';
import { LibraryService } from '../src/library/library.service';
import { ListsService } from '../src/lists/lists.service';
import { SavesService } from '../src/saves/saves.service';
import { ReportsService } from '../src/reports/reports.service';
import { prisma } from './db';

/** Os serviços montados à mão (sem o container do Nest), todos sobre o banco de testes. */
const stats = new StatsService(prisma);
const journey = new JourneyService(prisma);
export const notifications = new NotificationsService(prisma);
export const limits = new RateLimitService(prisma);
export const blocks = new BlocksService(prisma);

export const library = new LibraryService(prisma, stats, journey);
export const saves = new SavesService(prisma, stats, journey, notifications, limits, blocks);
export const logs = new LogsService(prisma, stats, journey, notifications, limits, blocks);
export const users = new UsersService(prisma, notifications, limits, blocks);
export const feed = new FeedService(prisma, blocks);
export const lists = new ListsService(prisma);
export const auth = new AuthService(prisma, new JwtService({ secret: 'test-secret' }), {} as GoogleAuthService);
export const reports = new ReportsService(prisma, limits);
