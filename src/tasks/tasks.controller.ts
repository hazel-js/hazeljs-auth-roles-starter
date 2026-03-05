import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@hazeljs/core';
import { JwtAuthGuard, RoleGuard, TenantGuard, CurrentUser } from '@hazeljs/auth';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';

/**
 * Guards applied at controller level:
 *   1. JwtAuthGuard   — verifies the Bearer token and attaches req.user
 *   2. TenantGuard    — compares user.tenantId with the :orgId URL param;
 *                       also seeds TenantContext so every repo call is
 *                       automatically scoped to this tenant.
 *
 * Route-level RoleGuard adds additional role checks per endpoint.
 */
@UseGuards(JwtAuthGuard, TenantGuard({ source: 'param', key: 'orgId', bypassRoles: ['superadmin'] }))
@Controller('/orgs/:orgId/tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  /**
   * GET /orgs/:orgId/tasks
   * All authenticated members of this org can list tasks.
   */
  @UseGuards(RoleGuard('user'))
  @Get('/')
  findAll(@CurrentUser('sub') _userId: string) {
    return this.tasksService.findAll();
  }

  /**
   * GET /orgs/:orgId/tasks/:id
   * Any org member can read a single task.
   */
  @UseGuards(RoleGuard('user'))
  @Get('/:id')
  findOne(@Param('id') id: string) {
    return this.tasksService.findOne(id);
  }

  /**
   * POST /orgs/:orgId/tasks
   * Managers and above can create tasks.
   */
  @UseGuards(RoleGuard('manager'))
  @Post('/')
  create(@Body() body: CreateTaskDto) {
    return this.tasksService.create(body);
  }

  /**
   * PATCH /orgs/:orgId/tasks/:id
   * Managers and above can update any task in the org.
   */
  @UseGuards(RoleGuard('manager'))
  @Patch('/:id')
  update(@Param('id') id: string, @Body() body: UpdateTaskDto) {
    return this.tasksService.update(id, body);
  }

  /**
   * DELETE /orgs/:orgId/tasks/:id
   * Only admins (and superadmins via hierarchy) can delete tasks.
   */
  @UseGuards(RoleGuard('admin'))
  @Delete('/:id')
  remove(@Param('id') id: string) {
    return this.tasksService.delete(id);
  }
}
