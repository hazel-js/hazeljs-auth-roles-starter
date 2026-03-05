import { Injectable } from '@hazeljs/core';
import { BaseRepository } from '@hazeljs/typeorm';
import { TypeOrmService } from '@hazeljs/typeorm';
import { Organization } from './organization.entity';

@Injectable()
export class OrganizationsRepository extends BaseRepository<Organization> {
  constructor(typeOrm: TypeOrmService) {
    super(typeOrm, Organization);
  }

  findBySlug(slug: string): Promise<Organization | null> {
    return this.findOne({ where: { slug } });
  }

  findById(id: string): Promise<Organization | null> {
    return this.findOne({ where: { id } });
  }
}
