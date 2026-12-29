import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../src/auth/auth.service';
import type { GoogleAuthService } from '../src/auth/google.service';
import { JourneyService } from '../src/core/journey.service';
import { StatsService } from '../src/core/stats.service';
import { RateLimitService } from '../src/core/rate-limit.service';
import { NotificationsService } from '../src/core/notifications.service';
import { UsersService } from '../src/users/users.service';
import { LogsService } from '../src/logs/logs.service';
import { LibraryService } from '../src/library/library.service';
import { ListsService } from '../src/lists/lists.service';
import { SavesService } from '../src/saves/saves.service';
import { prisma } from './db';

/** Os serviços montados à mão (sem o container do Nest), todos sobre o banco de testes. */
const stats = new StatsService(prisma);
const journey = new JourneyService(prisma);
export const notifications = new NotificationsService(prisma);
export const limits = new RateLimitService(prisma);

export const library = new LibraryService(prisma, stats, journey);
export const saves = new SavesService(prisma, stats, journey, notifications, limits);
export const logs = new LogsService(prisma, stats, journey, notifications, limits);
export const users = new UsersService(prisma, notifications, limits);
export const lists = new ListsService(prisma);
export const auth = new AuthService(prisma, new JwtService({ secret: 'test-secret' }), {} as GoogleAuthService);
