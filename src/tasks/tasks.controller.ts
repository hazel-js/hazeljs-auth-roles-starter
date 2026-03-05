import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@hazeljs/core';
import { JwtAuthGuard, RoleGuard, TenantGuard } from '@hazeljs/auth';
import { Ability } from '@hazeljs/casl';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { AppAbility } from '../casl/app-ability.factory';

/**
 * Guard stack applied to every route:
 *
 *   1. JwtAuthGuard  — verifies Bearer token, attaches req.user
 *   2. TenantGuard   — confirms user.tenantId matches :orgId, seeds TenantContext
 *
 * Each route then sets a minimum RoleGuard level.
 * Fine-grained record-level ownership checks are handled by TasksService using
 * the AppAbility injected via @Ability() — which is built once per request from
 * req.user by CaslService and injected directly into the parameter.
 *
 * Guard × CASL matrix:
 *
 *   Route            │ RoleGuard  │ CASL check in service
 *   ─────────────────┼────────────┼────────────────────────────────────────────
 *   GET  /           │ user       │ (none — list is always tenant-scoped)
 *   GET  /:id        │ user       │ (none — read is always tenant-scoped)
 *   POST /           │ user       │ ability.can('create', 'Task')
 *   PATCH /:id       │ user       │ ability.can('update', task)  user: own only
 *   DELETE /:id      │ user       │ ability.can('delete', task)  user: own + todo
 */
@UseGuards(JwtAuthGuard, TenantGuard({ source: 'param', key: 'orgId', bypassRoles: ['superadmin'] }))
@Controller('/orgs/:orgId/tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @UseGuards(RoleGuard('user'))
  @Get('/')
  findAll() {
    return this.tasksService.findAll();
  }

  @UseGuards(RoleGuard('user'))
  @Get('/:id')
  findOne(@Param('id') id: string) {
    return this.tasksService.findOne(id);
  }

  /**
   * POST /orgs/:orgId/tasks
   * @Ability() resolves CaslService.createForUser(req.user) and injects the
   * pre-built AppAbility.  TasksService checks ability.can('create', 'Task').
   */
  @UseGuards(RoleGuard('user'))
  @Post('/')
  create(
    @Ability() ability: AppAbility,
    @Body() body: CreateTaskDto,
  ) {
    return this.tasksService.create(ability, body);
  }

  /**
   * PATCH /orgs/:orgId/tasks/:id
   * Users can update only tasks assigned to themselves; managers+ can update any.
   */
  @UseGuards(RoleGuard('user'))
  @Patch('/:id')
  update(
    @Ability() ability: AppAbility,
    @Param('id') id: string,
    @Body() body: UpdateTaskDto,
  ) {
    return this.tasksService.update(ability, id, body);
  }

  /**
   * DELETE /orgs/:orgId/tasks/:id
   * Users can delete only their own unstarted tasks; managers+ can delete any.
   */
  @UseGuards(RoleGuard('user'))
  @Delete('/:id')
  remove(
    @Ability() ability: AppAbility,
    @Param('id') id: string,
  ) {
    return this.tasksService.delete(ability, id);
  }
}
