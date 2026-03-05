import { Injectable } from '@hazeljs/core';
import { TenantContext } from '@hazeljs/auth';
import { UsersRepository } from '../users/users.repository';
import { User, UserRole } from '../users/user.entity';

const VALID_ROLES: UserRole[] = ['user', 'manager', 'admin'];

@Injectable()
export class MembersService {
  constructor(
    private readonly usersRepo: UsersRepository,
    private readonly tenantCtx: TenantContext,
  ) {}

  listMembers(): Promise<User[]> {
    return this.usersRepo.findByOrg(this.tenantCtx.requireId());
  }

  async changeRole(memberId: string, role: UserRole): Promise<User> {
    if (!VALID_ROLES.includes(role)) {
      throw Object.assign(new Error(`Invalid role. Allowed: ${VALID_ROLES.join(', ')}`), { statusCode: 400 });
    }

    const orgId = this.tenantCtx.requireId();
    const member = await this.usersRepo.findOrgMemberById(memberId, orgId);
    if (!member) {
      throw Object.assign(new Error('Member not found in this organisation'), { statusCode: 404 });
    }

    await this.usersRepo.update({ id: memberId, organizationId: orgId }, { role });
    return { ...member, role };
  }
}
