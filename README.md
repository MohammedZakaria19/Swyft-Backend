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
