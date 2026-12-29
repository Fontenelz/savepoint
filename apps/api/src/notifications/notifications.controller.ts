import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Auth, CurrentUser, type AuthUser } from '../auth/auth.guard';
import { NotificationsService } from '../core/notifications.service';

@Controller('notifications')
@Auth()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.notifications.list(user.id);
  }

  @Get('unread-count')
  async unread(@CurrentUser() user: AuthUser) {
    return { unread: await this.notifications.unreadCount(user.id) };
  }

  @Post('read')
  @HttpCode(200)
  read(@CurrentUser() user: AuthUser) {
    return this.notifications.markAllRead(user.id);
  }
}
