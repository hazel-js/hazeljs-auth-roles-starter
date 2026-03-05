import { Injectable } from '@hazeljs/core';
import { BaseRepository, TypeOrmService } from '@hazeljs/typeorm';
import { TenantContext } from '@hazeljs/auth';
import { Task } from './task.entity';
import { DeepPartial } from 'typeorm';

@Injectable()
export class TasksRepository extends BaseRepository<Task> {
  constructor(
    typeOrm: TypeOrmService,
    private readonly tenantCtx: TenantContext,
  ) {
    super(typeOrm, Task);
  }

  /** Every read/write is automatically scoped to the current tenant. */
  private get orgId(): string {
    return this.tenantCtx.requireId();
  }

  findAll(): Promise<Task[]> {
    return this.find({
      where: { organizationId: this.orgId },
      relations: ['assignee'],
      order: { createdAt: 'DESC' },
    });
  }

  findById(id: string): Promise<Task | null> {
    return this.findOne({ where: { id, organizationId: this.orgId }, relations: ['assignee'] });
  }

  createTask(data: DeepPartial<Task>): Promise<Task> {
    return this.create({ ...data, organizationId: this.orgId });
  }

  async updateTask(id: string, data: DeepPartial<Task>): Promise<Task | null> {
    await this.update({ id, organizationId: this.orgId }, data);
    return this.findById(id);
  }

  deleteTask(id: string): Promise<void> {
    return this.delete({ id, organizationId: this.orgId });
  }
}
