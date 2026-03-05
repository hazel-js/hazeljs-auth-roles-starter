# hazeljs-auth-roles-starter

A production-ready, multi-tenant **task management API** built with HazelJS, demonstrating every layer of the `@hazeljs/auth` + `@hazeljs/typeorm` stack:

| Concern | Package / feature |
|---|---|
| JWT issuance & verification | `JwtModule`, `JwtService` |
| Route protection | `JwtAuthGuard` + `@UseGuards()` |
| Role-based access (with inheritance) | `RoleGuard('manager')` — admin auto-passes |
| Tenant isolation (HTTP layer) | `TenantGuard` — compares `user.tenantId` vs `:orgId` URL param |
| Tenant isolation (data layer) | `TenantContext` (`AsyncLocalStorage`) — every repo read/write auto-scoped |
| Authenticated user injection | `@CurrentUser()` / `@CurrentUser('sub')` |
| SQLite database | `@hazeljs/typeorm` + `better-sqlite3` |

---

## Domain

```
Organisation (tenant)
  └── Users  (role: user | manager | admin | superadmin)
       └── Tasks  (status: todo | in_progress | done, priority: low | medium | high)
```

An Organisation is the **tenant boundary**. Every user belongs to exactly one org; every task belongs to exactly one org. Guards ensure a user from Org A can never read or mutate Org B's data — even if they guess the UUID.

---

## Role hierarchy

```
superadmin
  └── admin
        └── manager
              └── user
```

`RoleGuard('manager')` passes for `manager`, `admin`, and `superadmin`. There is no need to list all parent roles — the hierarchy is resolved automatically.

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

### 1 — Register two organisations and their first admins

```bash
# Create "Acme Corp" and its first user (auto-assigned role: user)
curl -s -X POST http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Alice","email":"alice@acme.com","password":"s3cr3t","orgName":"Acme Corp"}' | jq .

# Join Acme Corp as Bob (use the slug derived from the org name)
curl -s -X POST http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Bob","email":"bob@acme.com","password":"s3cr3t","orgSlug":"acme-corp"}' | jq .

# Create a completely separate org — Globex
curl -s -X POST http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Eve","email":"eve@globex.com","password":"s3cr3t","orgName":"Globex"}' | jq .
```

Each response includes a `token`. Save Alice's token:

```bash
ALICE_TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@acme.com","password":"s3cr3t"}' | jq -r .token)
```

### 2 — Current user profile

```bash
curl -s http://localhost:3000/auth/me \
  -H "Authorization: Bearer $ALICE_TOKEN" | jq .
```

### 3 — Promote Alice to admin (you need an admin token first)

Because all registered users default to `role: user`, use SQLite directly to seed the first admin for your org in dev:

```bash
# Get Alice's org ID
ALICE_ORG=$(sqlite3 data.db "SELECT organizationId FROM users WHERE email='alice@acme.com';")
ALICE_ID=$(sqlite3 data.db "SELECT id FROM users WHERE email='alice@acme.com';")

# Promote her directly in the DB (one-time bootstrap)
sqlite3 data.db "UPDATE users SET role='admin' WHERE id='$ALICE_ID';"

# Re-login to get a fresh token with role:admin in the payload
ALICE_TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@acme.com","password":"s3cr3t"}' | jq -r .token)
```

### 4 — Promote Bob to manager (admin endpoint)

```bash
BOB_ID=$(sqlite3 data.db "SELECT id FROM users WHERE email='bob@acme.com';")

curl -s -X PATCH "http://localhost:3000/orgs/$ALICE_ORG/members/$BOB_ID/role" \
  -H "Authorization: Bearer $ALICE_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"role":"manager"}' | jq .
```

Bob now has `role: manager`. He will need to re-login to get a token reflecting this.

```bash
BOB_TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"bob@acme.com","password":"s3cr3t"}' | jq -r .token)
```

### 5 — Create tasks (manager+)

```bash
TASK=$(curl -s -X POST "http://localhost:3000/orgs/$ALICE_ORG/tasks" \
  -H "Authorization: Bearer $BOB_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{
    "title": "Design new landing page",
    "description": "Revamp the marketing site",
    "priority": "high",
    "assigneeId": null
  }' | jq .)
echo $TASK | jq .

TASK_ID=$(echo $TASK | jq -r .id)
```

### 6 — List tasks (all members)

```bash
# Eve (Globex user) cannot list Acme tasks — 403
EVE_TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"eve@globex.com","password":"s3cr3t"}' | jq -r .token)

curl -s "http://localhost:3000/orgs/$ALICE_ORG/tasks" \
  -H "Authorization: Bearer $EVE_TOKEN"
# → 403 Access denied: resource belongs to a different tenant

# Alice (same tenant) can list them
curl -s "http://localhost:3000/orgs/$ALICE_ORG/tasks" \
  -H "Authorization: Bearer $ALICE_TOKEN" | jq .
```

### 7 — Update a task

```bash
curl -s -X PATCH "http://localhost:3000/orgs/$ALICE_ORG/tasks/$TASK_ID" \
  -H "Authorization: Bearer $BOB_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"in_progress","priority":"medium"}' | jq .
```

### 8 — Delete a task (admin only)

```bash
# Bob (manager) cannot delete — 403
curl -s -X DELETE "http://localhost:3000/orgs/$ALICE_ORG/tasks/$TASK_ID" \
  -H "Authorization: Bearer $BOB_TOKEN"
# → 403 Requires one of the following roles: admin

# Alice (admin) can delete
curl -s -X DELETE "http://localhost:3000/orgs/$ALICE_ORG/tasks/$TASK_ID" \
  -H "Authorization: Bearer $ALICE_TOKEN"
# → 200 (empty body)
```

### 9 — List members (manager+)

```bash
curl -s "http://localhost:3000/orgs/$ALICE_ORG/members" \
  -H "Authorization: Bearer $BOB_TOKEN" | jq .
```

---

## How tenant isolation works end-to-end

```
Request: GET /orgs/abc-123/tasks
Bearer: eyJhbGci... (tenantId: abc-123, role: manager)

1. JwtAuthGuard        → verifies token, sets req.user = { sub, role, tenantId, ... }
2. TenantGuard         → compares req.user.tenantId ("abc-123") with :orgId ("abc-123") ✓
                          calls TenantContext.enterWith("abc-123")
3. RoleGuard('user')   → req.user.role = "manager"; hierarchy: manager ≥ user ✓
4. TasksController     → calls tasksService.findAll()
5. TasksRepository     → calls tenantCtx.requireId() → "abc-123"
                          SELECT * FROM tasks WHERE organizationId = 'abc-123'
```

Even if a bug in the controller forgot to pass `orgId`, the repository **cannot** return data from another tenant because `TenantContext` is scoped to the current async call chain via `AsyncLocalStorage`.

---

## Project structure

```
src/
├── auth/
│   ├── dto/              login.dto.ts, register.dto.ts
│   ├── auth.controller.ts   POST /auth/register, POST /auth/login, GET /auth/me
│   ├── auth.service.ts      bcrypt + JwtService
│   └── auth.module.ts
├── organizations/
│   ├── organization.entity.ts
│   ├── organizations.repository.ts
│   └── organizations.module.ts
├── users/
│   ├── user.entity.ts
│   ├── users.repository.ts
│   └── users.module.ts
├── tasks/
│   ├── dto/              create-task.dto.ts, update-task.dto.ts
│   ├── task.entity.ts
│   ├── tasks.repository.ts   ← scoped via TenantContext
│   ├── tasks.service.ts
│   ├── tasks.controller.ts   ← JwtAuthGuard + TenantGuard + RoleGuard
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
2. Change `JWT_SECRET` to a long random string.
3. Point `DATABASE_URL` at your managed Postgres instance.
4. Build: `npm run build && node dist/main.js`
