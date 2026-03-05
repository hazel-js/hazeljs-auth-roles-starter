import { Module } from '@hazeljs/core';
import { OrganizationsRepository } from './organizations.repository';

@Module({
  providers: [OrganizationsRepository],
  exports: [OrganizationsRepository],
})
export class OrganizationsModule {}
