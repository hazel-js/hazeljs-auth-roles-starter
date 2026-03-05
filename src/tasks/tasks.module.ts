import { Module } from '@hazeljs/core';
import { TenantContext } from '@hazeljs/auth';
import { TasksRepository } from './tasks.repository';
import { TasksService } from './tasks.service';
import { TasksController } from './tasks.controller';

@Module({
  providers: [TenantContext, TasksRepository, TasksService],
  controllers: [TasksController],
})
export class TasksModule {}
