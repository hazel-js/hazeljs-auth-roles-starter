import { Module } from '@hazeljs/core';
import { TenantContext } from '@hazeljs/auth';
import { UsersModule } from '../users/users.module';
import { MembersService } from './members.service';
import { MembersController } from './members.controller';

@Module({
  imports: [UsersModule],
  providers: [TenantContext, MembersService],
  controllers: [MembersController],
})
export class MembersModule {}
