import { Body, Controller, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { REPORT_STATUSES, reportSchema, reportStatusSchema, type ReportInput, type ReportStatus } from '@savepoint/shared';
import { z } from 'zod';
import { Auth, CurrentUser, type AuthUser } from '../auth/auth.guard';
import { ZodPipe } from '../core/zod.pipe';
import { isAdmin, ReportsService } from './reports.service';

const listQuery = z.object({ status: z.enum(REPORT_STATUSES).default('OPEN') });

@Controller()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post('reports')
  @Auth()
  create(@Body(new ZodPipe(reportSchema)) body: ReportInput, @CurrentUser() user: AuthUser) {
    return this.reports.create(user.id, body);
  }

  // Moderação: quem não modera recebe 404, como se a rota não existisse.
  @Get('admin/reports')
  @Auth()
  list(@Query(new ZodPipe(listQuery)) query: { status: ReportStatus }, @CurrentUser() user: AuthUser) {
    if (!isAdmin(user.username)) throw new NotFoundException();
    return this.reports.list(query.status);
  }

  @Patch('admin/reports/:id')
  @Auth()
  setStatus(
    @Param('id') id: string,
    @Body(new ZodPipe(reportStatusSchema)) body: { status: ReportStatus },
    @CurrentUser() user: AuthUser,
  ) {
    if (!isAdmin(user.username)) throw new NotFoundException();
    return this.reports.setStatus(id, body.status);
  }
}
