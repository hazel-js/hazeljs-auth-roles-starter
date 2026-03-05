import { Injectable } from '@hazeljs/core';
import { subject } from '@hazeljs/casl';
import { TasksRepository } from './tasks.repository';
import { Task } from './task.entity';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { AppAbility } from '../casl/app-ability.factory';

@Injectable()
export class TasksService {
  constructor(private readonly tasksRepo: TasksRepository) {}

  findAll(): Promise<Task[]> {
    return this.tasksRepo.findAll();
  }

  async findOne(id: string): Promise<Task> {
    const task = await this.tasksRepo.findById(id);
    if (!task) throw Object.assign(new Error('Task not found'), { statusCode: 404 });
    return task;
  }

  /**
   * Create a task.
   * CASL confirms `ability.can('create', 'Task')` before writing.
   * Regular users pass this check; it prevents hypothetical roles that cannot create tasks.
   */
  async create(ability: AppAbility, dto: CreateTaskDto): Promise<Task> {
    if (!ability.can('create', 'Task')) {
      throw Object.assign(new Error('You do not have permission to create tasks'), { statusCode: 403 });
    }
    return this.tasksRepo.createTask({
      title:       dto.title,
      description: dto.description ?? null,
      priority:    dto.priority ?? 'medium',
      assigneeId:  dto.assigneeId ?? null,
    });
  }

  /**
   * Update a task.
   * Record-level CASL check:
   *   - admin / manager: ability.can('update', 'Task') = true — passes unconditionally
   *   - user:            ability.can('update', task)   — passes only if assigneeId === user.sub
   */
  async update(ability: AppAbility, id: string, dto: UpdateTaskDto): Promise<Task> {
    const task = await this.tasksRepo.findById(id);
    if (!task) throw Object.assign(new Error('Task not found'), { statusCode: 404 });

    // subject() tags the plain object so CASL evaluates conditional rules correctly.
    if (!ability.can('update', subject('Task', task))) {
      throw Object.assign(
        new Error('You can only update tasks that are assigned to you'),
        { statusCode: 403 },
      );
    }

    const updated = await this.tasksRepo.updateTask(id, dto);
    if (!updated) throw Object.assign(new Error('Task not found'), { statusCode: 404 });
    return updated;
  }

  /**
   * Delete a task.
   * Record-level CASL check:
   *   - admin / manager: ability.can('delete', 'Task') = true — passes unconditionally
   *   - user:            passes only if assigneeId === user.sub AND status === 'todo'
   */
  async delete(ability: AppAbility, id: string): Promise<void> {
    const task = await this.tasksRepo.findById(id);
    if (!task) throw Object.assign(new Error('Task not found'), { statusCode: 404 });

    if (!ability.can('delete', subject('Task', task))) {
      throw Object.assign(
        new Error('You can only remove your own unstarted (todo) tasks'),
        { statusCode: 403 },
      );
    }

    return this.tasksRepo.deleteTask(id);
  }
}
