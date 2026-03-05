import { Injectable } from '@hazeljs/core';
import { TasksRepository } from './tasks.repository';
import { Task } from './task.entity';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';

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

  create(dto: CreateTaskDto): Promise<Task> {
    return this.tasksRepo.createTask({
      title: dto.title,
      description: dto.description ?? null,
      priority: dto.priority ?? 'medium',
      assigneeId: dto.assigneeId ?? null,
    });
  }

  async update(id: string, dto: UpdateTaskDto): Promise<Task> {
    const updated = await this.tasksRepo.updateTask(id, dto);
    if (!updated) throw Object.assign(new Error('Task not found'), { statusCode: 404 });
    return updated;
  }

  delete(id: string): Promise<void> {
    return this.tasksRepo.deleteTask(id);
  }
}
