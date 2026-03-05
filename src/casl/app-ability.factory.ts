import { Injectable } from '@hazeljs/core';
import { AbilityFactory, MongoAbility, AbilityBuilder, createMongoAbility } from '@hazeljs/casl';

/**
 * Action × Subject matrix for this application:
 *
 * ┌─────────────┬──────────────────────────────────────────────────┐
 * │ Role        │ Task                            │ User           │
 * ├─────────────┼─────────────────────────────────┼────────────────┤
 * │ superadmin  │ manage all                      │ manage all     │
 * │ admin       │ manage (all tasks in org)       │ manage         │
 * │ manager     │ manage (all tasks in org)       │ read           │
 * │ user        │ read / create                   │ read (self)    │
 * │             │ update (own assigned tasks)     │                │
 * │             │ delete (own todo-only tasks)    │                │
 * └─────────────┴─────────────────────────────────┴────────────────┘
 *
 * The `user` row is where CASL shines: the route lets the request through
 * the `RoleGuard('user')` check, then `TasksService` calls
 * `ability.can('update', subject('Task', task))` to verify ownership
 * before touching the database.
 */

type Action = 'create' | 'read' | 'update' | 'delete' | 'manage';
type Subject = { assigneeId?: string | null; status?: string } | 'Task' | 'User' | 'all';

export type AppAbility = MongoAbility<[Action, Subject]>;

@Injectable()
export class AppAbilityFactory extends AbilityFactory<AppAbility> {
  createForUser(user: Record<string, unknown>): AppAbility {
    const { can, build } = new AbilityBuilder<AppAbility>(createMongoAbility);

    const role = user['role'] as string;
    const sub  = user['sub']  as string;

    switch (role) {
      case 'superadmin':
        can('manage', 'all');
        break;

      case 'admin':
        // Admins have full control over tasks and org members.
        can('manage', 'Task');
        can('manage', 'User');
        break;

      case 'manager':
        // Managers can manage all tasks in the org, but only read members.
        can('manage', 'Task');
        can('read',   'User');
        break;

      default:
        // Regular users: read all org tasks, create new ones, but can only
        // update or delete records assigned to themselves (ownership check).
        can('read',   'Task');
        can('create', 'Task');
        // update own assigned tasks regardless of status
        can('update', 'Task', { assigneeId: sub });
        // delete only own tasks that are still in 'todo' (before work starts)
        can('delete', 'Task', { assigneeId: sub, status: 'todo' });
        // users can read any org member
        can('read', 'User');
        break;
    }

    return build();
  }
}
