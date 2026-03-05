import { Controller, Get, Patch, Param, Body, UseGuards } from '@hazeljs/core';
import { JwtAuthGuard, RoleGuard, TenantGuard } from '@hazeljs/auth';
import { MembersService } from './members.service';
import { UserRole } from '../users/user.entity';

@UseGuards(JwtAuthGuard, TenantGuard({ source: 'param', key: 'orgId', bypassRoles: ['superadmin'] }))
@Controller('/orgs/:orgId/members')
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  /**
   * GET /orgs/:orgId/members
   * Managers and above can see who is in the organisation.
   */
  @UseGuards(RoleGuard('manager'))
  @Get('/')
  listMembers() {
    return this.membersService.listMembers();
  }

  /**
   * PATCH /orgs/:orgId/members/:id/role
   * Body: { role: 'user' | 'manager' | 'admin' }
   * Only admins and above can promote/demote members.
   */
  @UseGuards(RoleGuard('admin'))
  @Patch('/:id/role')
  changeRole(@Param('id') id: string, @Body() body: { role: UserRole }) {
    return this.membersService.changeRole(id, body.role);
  }
}
