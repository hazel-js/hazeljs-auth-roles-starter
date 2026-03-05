import { Module } from '@hazeljs/core';
import { TenantContext } from '@hazeljs/auth';
import { CaslModule, CaslService } from '@hazeljs/casl';
import { AppAbilityFactory } from '../casl/app-ability.factory';
import { TasksRepository } from './tasks.repository';
import { TasksService } from './tasks.service';
import { TasksController } from './tasks.controller';

@Module({
  imports: [CaslModule.forRoot({ abilityFactory: AppAbilityFactory })],
  // CaslService is registered by CaslModule but also listed here so the
  // @Ability() decorator resolver can find it when the router calls container.resolve(CaslService).
  providers: [TenantContext, AppAbilityFactory, CaslService, TasksRepository, TasksService],
  controllers: [TasksController],
})
export class TasksModule {}
