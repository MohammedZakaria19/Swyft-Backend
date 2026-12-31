# Flutter data contract

The Flutter adapter is available under `/api/flutter`. Existing `/api` and `/api/v1` routes remain available. Set the Flutter base URL to `https://swyft-backend-dun.vercel.app/api/flutter` after these changes are deployed. For local development use `http://localhost:3000/api/flutter`.

## Requests

| Method | Path | Notes |
|---|---|---|
| POST | /auth/login | User ID is a string. The role remains the database role. |
| GET | /coach/home | Today's recorded attendance and evaluations, next scheduled session, current groups and recorded PBs. |
| GET | /groups | Optional `category` and `q`. Search includes group names, swimmer names and assigned lane numbers. |
| GET | /groups/:id | Optional `sort=lane`. |
| GET | /attendance?date=YYYY-MM-DD | Sessions on the selected Cairo date. Missing records are pending. |
| POST | /attendance | Accepts the contract's date and sessions; repeated saves update the same records. |
| GET | /swimmers/:id | Profile, recorded trial progression and latest note. |
| POST | /swimmers/:id/notes | `note` and optional string `sessionId`. |
| GET | /evaluations/context?swimmerId=1&type=morning | Latest matching trial and its latest evaluation. Untyped trials can be returned with type null. |
| POST | /evaluations | String swimmerId and trialId, type, unique metrics with integer scores 1–5, optional note. |
| POST | /ai/summary | String swimmerId and trialId. Uses configured F2 service. |
| POST | /ai/drills | Same input. Uses F2/F4, with a recorded skill level and training goals required. |
| GET | /coach/profile | Coach and academy profile. |
| PATCH | /coach/profile | Optional name, preferences and profile metadata. |
| PATCH | /groups/:id | Optional name, category, division and levelLabel. |
| PATCH | /groups/:id/swimmers/:swimmerId | `{"lane": 3, "status": "on_deck"}` for the current group membership. Either field may be null. |
| PATCH | /swimmers/:id | Optional levelNumber, specialty, imageUrl and profileDetails. |

Requests after login use the existing bearer token. If the coach belongs to more than one active academy, pass `x-academy-id`. IDs are database integers serialized as numeric strings such as `"1"`, not generated values such as `"w1"`. Responses are unwrapped for this adapter. Errors contain string `message` and `code`.

## Data availability

Group category, division, levelLabel, swimmer levelNumber, specialty, imageUrl and lane assignments are optional until populated. Use the metadata PATCH routes to fill them. Set swimmer `profileDetails` to an object containing optional `levelProgress`, `strokeRate` and `cadenceLabel`. Level progress contains title, nextLevel, progress (0–1), currentStandard and targetGoal. Coach profile metadata includes roleTitle, season, facility, imageUrl, experiences and certifications. The academy name and address come from the academy record. Preferences default to false, false and en.

Parent phone comes from the linked user's optional phone field. Notifications have no stored source, so hasNotification is false. Trial dates currently have day precision, so achievedAt is null. Note verification is not stored and returns null. Heat recording is not implemented, so activeHeatsCount is 0. Deck status is null until assigned and is independent of attendance. No synthetic data is generated for missing values.

Evaluation ratings are 5 Excellent, 4 Optimal, 3 Good, 2 Fair, 1 Needs improvement. Unscored metrics return null. F2 accepts only the supported technical skill keys. Other metrics are retained but excluded from F2 input. AI endpoints require a reachable `AI_BASE_URL`; drills also require a recorded overall level and training goals. Existing time trials may be created with optional `trial_type` through the v1 time-trial endpoint.

The contract's future group creation, heats and image upload are outside this adapter. Confirm metric keys, level mapping and AI output expectations with Flutter and AI teams before production use.