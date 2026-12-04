import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { checkpointSchema, commentSchema, type CommentInput } from '@savepoint/shared';
import { z } from 'zod';
import { Auth, CurrentUser, OptionalAuth, type AuthUser } from '../auth/auth.guard';
import { ZodPipe } from '../core/zod.pipe';
import { LogsService } from './logs.service';

const visibilitySchema = z.object({ isPublic: z.boolean() });

/** Checkpoints do diário, com curtidas e respostas. (Reviews ficam em /saves.) */
@Controller('logs')
export class LogsController {
  constructor(private readonly logs: LogsService) {}

  @Post()
  @Auth()
  create(@Body(new ZodPipe(checkpointSchema)) body: z.output<typeof checkpointSchema>, @CurrentUser() user: AuthUser) {
    return this.logs.create(user.id, body);
  }

  @Delete('comments/:commentId')
  @Auth()
  removeComment(@Param('commentId') commentId: string, @CurrentUser() user: AuthUser) {
    return this.logs.removeComment(user.id, commentId);
  }

  @Get(':id')
  @OptionalAuth()
  get(@Param('id') id: string, @CurrentUser() user?: AuthUser) {
    return this.logs.get(id, user?.id);
  }

  @Patch(':id')
  @Auth()
  visibility(
    @Param('id') id: string,
    @Body(new ZodPipe(visibilitySchema)) body: z.infer<typeof visibilitySchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.logs.setVisibility(user.id, id, body.isPublic);
  }

  @Post(':id/like')
  @Auth()
  like(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.logs.toggleLike(user.id, id);
  }

  @Get(':id/comments')
  @OptionalAuth()
  comments(@Param('id') id: string, @CurrentUser() user?: AuthUser) {
    return this.logs.comments(id, user?.id);
  }

  @Post(':id/comments')
  @Auth()
  addComment(@Param('id') id: string, @Body(new ZodPipe(commentSchema)) body: CommentInput, @CurrentUser() user: AuthUser) {
    return this.logs.addComment(user.id, id, body.body);
  }

  @Delete(':id')
  @Auth()
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.logs.remove(user.id, id);
  }
}
