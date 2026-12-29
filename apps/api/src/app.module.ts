import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { CoreModule } from './core/core.module';
import { FeedModule } from './feed/feed.module';
import { GamesModule } from './games/games.module';
import { LibraryModule } from './library/library.module';
import { ListsModule } from './lists/lists.module';
import { LogsModule } from './logs/logs.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReportsModule } from './reports/reports.module';
import { SavesModule } from './saves/saves.module';
import { SteamModule } from './steam/steam.module';
import { UsersModule } from './users/users.module';

@Controller('health')
class HealthController {
  @Get()
  health() {
    return { ok: true };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    CoreModule,
    AuthModule,
    GamesModule,
    LibraryModule,
    LogsModule,
    FeedModule,
    SavesModule,
    ListsModule,
    UsersModule,
    NotificationsModule,
    ReportsModule,
    CatalogModule,
    SteamModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
