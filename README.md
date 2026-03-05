# hazeljs-auth-roles-starter

A production-ready, multi-tenant **task management API** built with HazelJS, demonstrating every authorization layer of the framework:

| Concern | Package / feature |
|---|---|
| JWT issuance & verification | `JwtModule`, `JwtService` |
| Route protection | `JwtAuthGuard` + `@UseGuards()` |
| Role-based access (with inheritance) | `RoleGuard('manager')` — admin auto-passes |
| Tenant isolation (HTTP layer) | `TenantGuard` — compares `user.tenantId` vs `:orgId` URL param |
| Tenant isolation (data layer) | `TenantContext` (`AsyncLocalStorage`) — every repo read/write auto-scoped |
| **Attribute-level (record) authorization** | **`@hazeljs/casl`** — "can _this user_ update _this specific task_?" |
| Authenticated user injection | `@CurrentUser()` |
| Database | `@hazeljs/typeorm` + PostgreSQL |

---

## Domain

```
Organisation (tenant)
  └── Users  (role: user | manager | admin | superadmin)
       └── Tasks  (status: todo | in_progress | done, priority: low | medium | high)
```

An Organisation is the **tenant boundary**. Every user belongs to exactly one org; every task belongs to exactly one org.

---

## Full authorization stack

Each task route passes through four layers, narrowing permissions at each step:

```
Request
  → 1. JwtAuthGuard    — who are you?        (verifies Bearer token, attaches req.user)
  → 2. TenantGuard     — your org?            (req.user.tenantId must match :orgId)
  → 3. RoleGuard       — minimum role?        (coarse gating — superadmin > admin > manager > user)
  → 4. CaslService     — this specific record? (ownership / status checks in TasksService)
```

### Guard × CASL matrix for tasks

| Route | RoleGuard | CASL check (record level) |
|---|---|---|
| `GET /orgs/:orgId/tasks` | `user` | `ability.can('read', 'Task')` |
| `GET /orgs/:orgId/tasks/:id` | `user` | `ability.can('read', 'Task')` |
| `POST /orgs/:orgId/tasks` | `user` | `ability.can('create', 'Task')` |
| `PATCH /orgs/:orgId/tasks/:id` | `user` | `ability.can('update', task)` |
| `DELETE /orgs/:orgId/tasks/:id` | `user` | `ability.can('delete', task)` |

### Ability rules by role

```
superadmin  → manage all
admin       → manage Task (any), manage User (any)
manager     → manage Task (any), read User
user        → read Task, create Task
              update Task  where assigneeId = user.id        (own assigned tasks only)
              delete Task  where assigneeId = user.id
                           AND   status     = 'todo'         (only unstarted tasks)
```

This is where CASL shines: `RoleGuard('user')` lets all authenticated org members hit the `PATCH` and `DELETE` endpoints, then `TasksService` fetches the actual record and calls `ability.can('update', subject('Task', task))` to enforce the ownership condition.

---

## Role hierarchy

```
superadmin
  └── admin
        └── manager
              └── user
```

`RoleGuard('manager')` passes for `manager`, `admin`, and `superadmin` automatically.

---

## Getting started

```bash
# 1 — spin up Postgres (binds to localhost:5433 to avoid conflicts with local installs)
docker-compose up -d

# 2 — install dependencies
npm install

# 3 — copy env file (already points at the Docker database)
cp .env.example .env

# 4 — run in dev mode
npm run dev
```

`DB_SYNCHRONIZE=true` in `.env.example` lets TypeORM auto-create the schema on first boot (dev only). Turn this off in production and use migrations instead.

---

## API walkthrough (curl)

### 1 — Register users

```bash
# Create "Acme Corp" and its first user (role: user by default)
curl -s -X POST http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Alice","email":"alice@acme.com","password":"s3cr3t","orgName":"Acme Corp"}' | jq .

# Bob joins Acme Corp
curl -s -X POST http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Bob","email":"bob@acme.com","password":"s3cr3t","orgSlug":"acme-corp"}' | jq .

# Eve creates a separate org — cannot touch Acme data
curl -s -X POST http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Eve","email":"eve@globex.com","password":"s3cr3t","orgName":"Globex"}' | jq .
```

### 2 — Get tokens

```bash
ALICE_TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@acme.com","password":"s3cr3t"}' | jq -r .token)

BOB_TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"bob@acme.com","password":"s3cr3t"}' | jq -r .token)

EVE_TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"eve@globex.com","password":"s3cr3t"}' | jq -r .token)
```

### 3 — Bootstrap an admin (dev only)

New users start with `role: user`. Promote Alice to `admin` directly in Postgres for the first bootstrap, then use the `PATCH /orgs/:orgId/members/:id/role` endpoint for all future promotions.

```bash
# Connect to Docker Postgres
docker exec -it $(docker ps -q --filter ancestor=postgres:16-alpine) \
  psql -U hazel -d hazeldb -c \
  "UPDATE users SET role='admin' WHERE email='alice@acme.com';"

# Re-login to get a fresh token with role:admin
ALICE_TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@acme.com","password":"s3cr3t"}' | jq -r .token)

ALICE_ORG=$(curl -s http://localhost:3000/auth/me \
  -H "Authorization: Bearer $ALICE_TOKEN" | jq -r .organizationId)
```

### 4 — Promote Bob to manager

```bash
BOB_ID=$(curl -s http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"bob@acme.com","password":"s3cr3t"}' | jq -r '.user.id // empty')

# Or from the members list:
BOB_ID=$(curl -s "http://localhost:3000/orgs/$ALICE_ORG/members" \
  -H "Authorization: Bearer $ALICE_TOKEN" | jq -r '.[] | select(.email=="bob@acme.com") | .id')

curl -s -X PATCH "http://localhost:3000/orgs/$ALICE_ORG/members/$BOB_ID/role" \
  -H "Authorization: Bearer $ALICE_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"role":"manager"}' | jq .

# Bob re-logins to pick up the new role in his JWT
BOB_TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"bob@acme.com","password":"s3cr3t"}' | jq -r .token)
```

### 5 — Create tasks

Any org member can create tasks (CASL confirms `ability.can('create', 'Task')` for `role: user`).

```bash
# Bob (manager) creates a task and assigns it to Alice
TASK_ID=$(curl -s -X POST "http://localhost:3000/orgs/$ALICE_ORG/tasks" \
  -H "Authorization: Bearer $BOB_TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"title\":\"Design new landing page\",\"priority\":\"high\",\"assigneeId\":\"$(curl -s http://localhost:3000/auth/me -H "Authorization: Bearer $ALICE_TOKEN" | jq -r .id)\"}" | jq -r .id)

# Regular users can also create tasks
ALICE_TASK_ID=$(curl -s -X POST "http://localhost:3000/orgs/$ALICE_ORG/tasks" \
  -H "Authorization: Bearer $ALICE_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"My personal todo","priority":"low"}' | jq -r .id)
```

### 6 — Tenant isolation — Eve cannot touch Acme tasks

```bash
# Eve (Globex) tries to list Acme tasks → 403
curl -s "http://localhost:3000/orgs/$ALICE_ORG/tasks" \
  -H "Authorization: Bearer $EVE_TOKEN"
# → { "statusCode": 403, "message": "Access denied: resource belongs to a different tenant" }
```

### 7 — CASL in action: ownership checks on update

```bash
# Bob (manager) can update anything
curl -s -X PATCH "http://localhost:3000/orgs/$ALICE_ORG/tasks/$TASK_ID" \
  -H "Authorization: Bearer $BOB_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"in_progress"}' | jq .

# Alice (user, assigned to the task) can update her own task
curl -s -X PATCH "http://localhost:3000/orgs/$ALICE_ORG/tasks/$TASK_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"done"}' | jq .

# Alice tries to update a task NOT assigned to her → 403 from CASL
BOBS_TASK=$(curl -s -X POST "http://localhost:3000/orgs/$ALICE_ORG/tasks" \
  -H "Authorization: Bearer $BOB_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Bobs task","priority":"medium"}' | jq -r .id)

curl -s -X PATCH "http://localhost:3000/orgs/$ALICE_ORG/tasks/$BOBS_TASK" \
  -H "Authorization: Bearer $ALICE_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"done"}'
# → { "statusCode": 403, "message": "You can only update tasks that are assigned to you" }
```

### 8 — CASL in action: delete with status guard

```bash
# Alice (user) can delete her own task while it is still 'todo'
curl -s -X DELETE "http://localhost:3000/orgs/$ALICE_ORG/tasks/$ALICE_TASK_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN"
# → 200

# But once a task is in_progress, a regular user can no longer delete it
IN_PROGRESS_TASK=$(curl -s -X POST "http://localhost:3000/orgs/$ALICE_ORG/tasks" \
  -H "Authorization: Bearer $ALICE_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Already started","priority":"low"}' | jq -r .id)

# Bob (manager) moves it to in_progress
curl -s -X PATCH "http://localhost:3000/orgs/$ALICE_ORG/tasks/$IN_PROGRESS_TASK" \
  -H "Authorization: Bearer $BOB_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"in_progress"}' | jq -r .status

# Alice now cannot delete it — CASL blocks her
curl -s -X DELETE "http://localhost:3000/orgs/$ALICE_ORG/tasks/$IN_PROGRESS_TASK" \
  -H "Authorization: Bearer $ALICE_TOKEN"
# → { "statusCode": 403, "message": "You can only remove your own unstarted (todo) tasks" }

# Bob (manager) can always delete
curl -s -X DELETE "http://localhost:3000/orgs/$ALICE_ORG/tasks/$IN_PROGRESS_TASK" \
  -H "Authorization: Bearer $BOB_TOKEN"
# → 200
```

### 9 — Members endpoint

```bash
# List org members (manager+)
curl -s "http://localhost:3000/orgs/$ALICE_ORG/members" \
  -H "Authorization: Bearer $BOB_TOKEN" | jq .

# Change a member's role (admin+)
curl -s -X PATCH "http://localhost:3000/orgs/$ALICE_ORG/members/$BOB_ID/role" \
  -H "Authorization: Bearer $ALICE_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"role":"user"}' | jq .
```

---

## How the authorization layers work together

```
Request: PATCH /orgs/abc-123/tasks/task-99
Bearer: <Alice's token>  (role: user, tenantId: abc-123, sub: alice-id)

1. JwtAuthGuard        → verifies token, sets req.user = { sub: 'alice-id', role: 'user', tenantId: 'abc-123' }
2. TenantGuard         → 'abc-123' === :orgId ✓  — calls TenantContext.enterWith('abc-123')
3. RoleGuard('user')   → 'user' satisfies 'user' ✓
4. TasksService.update →
     task = repo.findById('task-99')              ← WHERE organizationId = 'abc-123' (TenantContext)
     ability = casl.createForUser(req.user)       ← builds AppAbility for role:'user'
     ability.can('update', subject('Task', task)) ← checks { assigneeId: 'alice-id' }
       ✓ if task.assigneeId === 'alice-id'  → update proceeds
       ✗ if task.assigneeId !== 'alice-id'  → 403 "You can only update tasks assigned to you"
```

Three independent defences:
- `TenantGuard` blocks cross-org HTTP requests
- `TenantContext` prevents any DB query from leaking cross-tenant rows
- CASL verifies the user can act on the specific record before any write

---

## Project structure

```
src/
├── auth/
│   ├── dto/                   login.dto.ts, register.dto.ts
│   ├── auth.controller.ts     POST /auth/register, /auth/login, GET /auth/me
│   ├── auth.service.ts        bcrypt + JwtService
│   ├── oauth-callback.handler.ts   OAuthCallbackHandler for social login
│   └── auth.module.ts
├── casl/
│   └── app-ability.factory.ts ← AppAbilityFactory: defines Task + User rules per role
├── organizations/
│   ├── organization.entity.ts
│   ├── organizations.repository.ts
│   └── organizations.module.ts
├── users/
│   ├── user.entity.ts
│   ├── users.repository.ts
│   └── users.module.ts
├── tasks/
│   ├── dto/                   create-task.dto.ts, update-task.dto.ts
│   ├── task.entity.ts
│   ├── tasks.repository.ts    ← auto-scoped via TenantContext
│   ├── tasks.service.ts       ← CASL record-level checks here
│   ├── tasks.controller.ts    ← JwtAuthGuard + TenantGuard + RoleGuard('user')
│   └── tasks.module.ts
├── members/
│   ├── members.service.ts
│   ├── members.controller.ts
│   └── members.module.ts
├── app.module.ts
└── main.ts
```

---

## Running in production

1. Set `DB_SYNCHRONIZE=false` and run TypeORM migrations.
2. Set `JWT_SECRET` to a long random string.
3. Point `DATABASE_URL` at your managed Postgres instance.
4. Build: `npm run build && node dist/main.js`
