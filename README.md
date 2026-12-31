# Swyft-Backend

## Week 5: Coach Attendance Recording

All attendance endpoints use the `/api/v1` prefix. Include these headers on every request:

```text
Authorization: Bearer <JWT>
x-academy-id: <academy id>
Content-Type: application/json
```

The JWT must belong to an active user. Coaches can read and record attendance only for sessions assigned to their groups. Academy owners can read attendance. Admins can read, record, edit, and delete attendance. Attendance cannot be recorded or edited for a cancelled session.

### View a session's attendance

```http
GET /api/v1/sessions/:id/attendance
```

Returns the session, eligible swimmers for the session date, each swimmer's status and note, and a summary. A swimmer without a saved record has `status: null` and counts as `unrecorded`.

### Record or update attendance for several swimmers

```http
PUT /api/v1/sessions/:id/attendance
```

```json
{
  "records": [
    { "swimmer_id": 12, "status": "present", "note": null },
    { "swimmer_id": 18, "status": "late", "note": "Arrived 10 minutes late" }
  ]
}
```

Allowed statuses are `present`, `absent`, `late`, and `excused`. Send 1–200 records with no repeated swimmer IDs. Each swimmer must be enrolled in the session's group on the session date. This request creates or updates only the swimmers included; omitted swimmers remain unrecorded.

### Edit one saved record

```http
PATCH /api/v1/sessions/:id/attendance/:swimmerId
```

Send either or both fields:

```json
{
  "status": "excused",
  "note": "Approved absence"
}
```

Set `note` to `null` to clear it. The attendance record must already exist.

### Delete one saved record

```http
DELETE /api/v1/sessions/:id/attendance/:swimmerId
```

Only an admin can use this endpoint.

### Attendance database migration

Apply pending migrations against the development database with:

```powershell
npm run db:migrate
```

## Week 6: Coach Notes

All coach note endpoints use the `/api/v1` prefix and require:

```text
Authorization: Bearer <JWT>
x-academy-id: <academy id>
Content-Type: application/json
```

Admins, academy owners, and coaches can create notes. Coaches can update or delete their own notes; admins and academy owners can manage notes in their academy. Parents and swimmers can read notes only for profiles they are allowed to access. A note may optionally be linked to a session; that session must belong to the same academy and swimmer's group.

### List swimmer notes

```http
GET /api/v1/swimmers/:id/notes?page=1&limit=20&from=YYYY-MM-DD&to=YYYY-MM-DD
```

`from` and `to` are optional. The response includes `swimmerId`, paginated `items`, `page`, `limit`, and `total`. Each note contains its body, timestamps, optional `sessionId`, and coach identity.

### Create a note

```http
POST /api/v1/swimmers/:id/notes
```

```json
{
  "body": "Keep practicing turns.",
  "session_id": 12
}
```

`session_id` is optional. The note body must contain 1–2000 characters. Returns `201` and the created note.

### Update or delete a note

```http
PATCH /api/v1/notes/:noteId
DELETE /api/v1/notes/:noteId
```

PATCH body:

```json
{"body":"Updated coaching note."}
```

### Database migration

For local development, apply pending migrations with:

```powershell
npx prisma migrate dev
```

For production deployment, use the migration deploy command in the deployment workflow.

## Week 6: Evaluations and Timing Measurements

All performance routes are mounted under `/api/v1` and require a bearer token plus `x-academy-id`. Coaches and academy owners can record evaluations and time trials for swimmers they can access. Parents and swimmers can read only linked swimmer records. Evaluation and time-trial corrections create new immutable versions. Compare trials only when swimmer, stroke, and distance match. Supported strokes are `FREESTYLE`, `BACKSTROKE`, `BREASTSTROKE`, `BUTTERFLY`; distances are 25, 50, 100, and 200 metres.

Endpoints include evaluation question listing/creation, swimmer evaluation create/list/detail/version history/progress, and time-trial create/list/compare/version history. See `docs/FLUTTER_API_GUIDE.md` and the Postman collection for request bodies and role details.

## Week 7: Subscriptions and Payments

Academy owners create subscription plans and swimmer subscriptions, manage subscription status, record offline cash or bank-transfer payments, and void payments with a mandatory reason. The remaining balance is derived from the amount due less recorded payments. Payments are retained as audit records and cannot be deleted. Online payment processing is outside this MVP scope.

Apply the final local development migration after the Week 6 and 7 schema is complete:

```powershell
npx prisma migrate dev
```

## Week 8: Dashboard and Reports

The API provides academy dashboard, attendance, group performance, and finance reports under /api/v1. Reports use x-academy-id. See docs/FLUTTER_API_GUIDE.md and the Postman collection for the endpoints and filters.

## Week 9: Training Recommendations

Set `AI_BASE_URL` in the backend environment to the reachable FastAPI root (locally `http://127.0.0.1:8000`). The service provides F2 analysis and F4 recommendations. Configure the URL before generating recommendations. Apply migrations with `npx prisma migrate deploy` and generate the client with `npx prisma generate`. See `docs/FLUTTER_API_GUIDE.md` and the Week 9 Postman folder for the request sequence.