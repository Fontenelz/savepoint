import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';

/** O NotificationsService fica no CoreModule (global): curtidas, respostas e follows criam avisos. */
@Module({ controllers: [NotificationsController] })
export class NotificationsModule {}
