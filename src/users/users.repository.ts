import { Injectable } from '@hazeljs/core';
import { BaseRepository, TypeOrmService } from '@hazeljs/typeorm';
import { User } from './user.entity';

@Injectable()
export class UsersRepository extends BaseRepository<User> {
  constructor(typeOrm: TypeOrmService) {
    super(typeOrm, User);
  }

  findById(id: string): Promise<User | null> {
    return this.findOne({ where: { id } });
  }

  /** Includes the hashed password — only used during authentication. */
  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.repository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email })
      .getOne();
  }

  findByEmail(email: string): Promise<User | null> {
    return this.findOne({ where: { email } });
  }

  findByOrg(organizationId: string): Promise<User[]> {
    return this.find({ where: { organizationId } });
  }

  findOrgMemberById(id: string, organizationId: string): Promise<User | null> {
    return this.findOne({ where: { id, organizationId } });
  }
}
