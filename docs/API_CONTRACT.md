# Friender API contract (v1)

The React app talks to the Django REST Framework implementation in `backend/`
through `src/lib/api.ts`, a small JWT client that stores its tokens in
`localStorage` and refreshes them automatically.

- Base URL: `http://localhost:8000/api`
- All paths end with a trailing slash unless noted.
- JSON, camelCase, ISO-8601 timestamps in UTC (`2026-10-24T18:30:00Z`).
- Geo coordinates are WGS84 decimal degrees; distances are **metres**.
- Auth header: `Authorization: Bearer <access-token>`.
- Every user object also carries `avatarUrl` (`string | null`) alongside legacy
  `avatarEmoji` / `avatarColor` fields. When `avatarUrl` is null, clients show
  the plain silhouette in `public/default-avatar.svg`; preset avatar selection
  is no longer offered.
- Errors:

```json
{ "error": { "code": "plan_full", "message": "This plan is full" } }
```

## Authentication

### POST `/api/auth/register/`

```json
{
  "email": "zofia@example.com",
  "password": "a-strong-password",
  "handle": "zofia.warsaw",
  "displayName": "Zofia",
  "bio": "Looking for weekday runs.",
  "birthDate": "1998-04-12",
  "radiusM": 5000,
  "lat": 52.2297,
  "lng": 21.0122,
  "locationLabel": "Warsaw, Poland",
  "interests": ["run", "coffee"]
}
```

`handle` is optional; the server derives one from `displayName` when omitted.
`interests` is a list of category ids. Profile photos are not part of this
request — upload one afterwards with `POST /api/me/avatar/`. Returns `201`:

```json
{
  "user": {
    "id": "2f3c7e3a-7a0c-4b3f-9f0a-1b2c3d4e5f60",
    "email": "zofia@example.com",
    "handle": "zofia.warsaw",
    "displayName": "Zofia",
    "avatarUrl": null,
    "bio": "Looking for weekday runs.",
    "birthDate": "1998-04-12",
    "locationLabel": "Warsaw, Poland",
    "radiusM": 5000,
    "lat": 52.2297,
    "lng": 21.0122,
    "interests": ["run", "coffee"],
    "createdAt": "2026-10-24T18:30:00Z"
  },
  "access": "<jwt-access>",
  "refresh": "<jwt-refresh>"
}
```

### POST `/api/auth/login/`

```json
{ "identifier": "zofia@example.com", "password": "a-strong-password" }
```

`identifier` accepts either the email address or the public handle (with or
without a leading `@`). Returns the same `user`, `access` and `refresh` shape as
registration.

Failed sign-ins use formal, specific messages instead of a generic
“Invalid credentials” response:

| Code | Meaning |
| --- | --- |
| `invalid_identifier` | The identifier is not a well-formed email address. |
| `account_not_found` | No account matches the email address or handle. |
| `invalid_password` | The account exists but the password is incorrect. |
| `account_disabled` | The account exists but has been disabled. |

### POST `/api/auth/refresh/`

```json
{ "refresh": "<jwt-refresh>" }
```

Returns a rotated `{ "access": "...", "refresh": "..." }` pair. Old refresh
tokens are blacklisted after rotation.

### POST `/api/auth/logout/`

Authenticated. Body `{ "refresh": "<jwt-refresh>" }`. Returns `204`.

## Profile

### GET `/api/me/`

Returns the authenticated user object shown in the registration example.

### PATCH `/api/me/`

Partial update; any subset of:

```json
{
  "displayName": "Zofia",
  "bio": "…",
  "birthDate": "1998-04-12",
  "radiusM": 8000,
  "lat": 52.24,
  "lng": 21.03,
  "locationLabel": "Warsaw, Poland",
  "interests": ["run"]
}
```

Send `lat` and `lng` together; supplying only one is a validation error.
Preset emoji/colour avatars are no longer accepted; use the upload endpoint
below.

### POST `/api/me/avatar/`

Upload the signed-in member's own photo as `multipart/form-data`:

```http
POST /api/me/avatar/
Content-Type: multipart/form-data

avatar: <image file>
```

Accepted types are JPG, PNG, GIF and WebP, up to 5 MB. Replacing a photo deletes
the previous file. Returns `200` with the same user object as `/api/me/`, where
`avatarUrl` is the same-origin media path (for example
`/media/avatars/<user-id>.png`).

| Status | Code | When |
| --- | --- | --- |
| `400` | `validation_error` | No file, unsupported type/extension, or over 5 MB |

### DELETE `/api/me/avatar/`

Removes the uploaded photo and its file, restores the plain silhouette, and
returns `200` with the updated user object (`avatarUrl: null`).

### GET `/api/me/achievements/`

Every achievement, unlocked and locked, with live progress. Nothing is stored:
counters are derived from chat messages, completed plans, likes and profile views,
so existing accounts get their history immediately.

```json
{
  "stats": {
    "messagesSent": 42,
    "crewderJoined": 1,
    "eventsHosted": 3,
    "eventsJoined": 7,
    "likesReceived": 12,
    "profileViews": 96
  },
  "categories": [
    {
      "id": "messages",
      "label": "Messages sent",
      "description": "Every message you send, in a plan's group chat or a private chat, counts.",
      "current": 42,
      "nextTarget": 250,
      "unlockedCount": 1,
      "achievements": [
        {
          "id": "messages-5",
          "name": "Icebreaker",
          "description": "Send 5 messages in group chats or private chats.",
          "target": 5,
          "current": 42,
          "unlocked": true,
          "tier": 1
        }
      ]
    }
  ]
}
```

Categories, in order: `messages`, `crewder`, `hosted`, `joined`, `likes`,
`views` — five milestones each (targets 5/250/1,000/10,000/100,000 messages,
1/5/25/100/250 crews joined or created, 1/5/25/100/250 hosted,
1/5/25/100/250 joined, 10/50/250/1,000/5,000 likes,
100/1,000/5,000/10,000/25,000 views).

Counters only include real activity:

- `messagesSent` — messages the user posted in plan group chats **plus** private
  messages they sent in DMs. Both kinds count together. CREWDER chat messages
  never count.
- `crewderJoined` — CREWDER memberships the member created or joined. Each
  membership counts once, even after leaving.
- `eventsHosted` — plans they host that the host confirmed as `completed`.
  Cancelled plans and plans still waiting for a host check-in never count.
- `eventsJoined` — memberships with `status=joined` on those same confirmed
  `completed` plans. Hosts are not counted, and `left`, `pending`,
  `waitlisted` and `declined` memberships never count.
- `likesReceived` — unique members who liked the profile.
- `profileViews` — distinct members who opened the public profile. Repeat
  views refresh the timestamp but do not inflate the count, and viewing your
  own profile is not counted.

### GET `/api/users/{id}/`

Public profile object. Requires authentication. Each request by another member
records a distinct profile view (repeat visits only refresh the timestamp).

```json
{
  "id": "…",
  "handle": "zofia",
  "displayName": "Zofia",
  "avatarEmoji": "🦊",
  "avatarColor": "from-[#4a7a9e] to-[#3b6382]",
  "bio": "…",
  "locationLabel": "Warsaw, Poland",
  "interests": ["run"],
  "createdAt": "2026-01-04T10:00:00Z",
  "likesCount": 12,
  "viewsCount": 96,
  "likedByMe": false,
  "friendsCount": 3,
  "friendship": "friends",
  "friendRequestId": null
}
```

`friendship` is relative to the signed-in viewer and is one of `self`, `none`,
`outgoing` (they asked them), `incoming` (they were asked), or `friends`.
`friendRequestId` is the pending row between the two members, in either
direction, and is `null` when there is no pending request.

### POST `/api/users/{id}/friend-request/`

Sends a friend request. Returns `201` with `{"state":"outgoing","requestId":"…"}`.
If the target already sent you a pending request, asking back **accepts** it and
returns `200 {"state":"friends","requestId":"…"}`. Re-asking an accepted friend
is also `200 {"state":"friends",…}`. A declined request can be retried and reuses
its row. Self-requests are a `400` validation error.

### DELETE `/api/users/{id}/friend-request/`

Cancels a pending request or removes an accepted friendship. Returns `204` and
is safe to call when there is no relationship. Existing private threads stay
readable, but neither person can send in them until they are friends again.

### GET `/api/me/friend-requests/`

```json
{
  "incoming": [
    { "id": "…", "user": { "id": "…", "handle": "kuba.runs", "displayName": "Kuba", "avatarEmoji": "🥾", "avatarColor": "…" }, "createdAt": "2026-10-24T18:00:00Z" }
  ],
  "outgoing": []
}
```

### POST `/api/friend-requests/{id}/`

Only the addressee may answer a pending request:

```json
{ "action": "accept" }
```

`action` must be `accept` or `decline`. Returns
`{"decision":"accepted","requestId":"…","user":{…user-summary…}}`. A stranger
gets `403 not_request_recipient`; answering twice gets `409 request_not_pending`.

### GET `/api/me/friends/`

Accepted friends, alphabetical by display name:

```json
{
  "friends": [
    { "id": "…", "handle": "kuba.runs", "displayName": "Kuba", "avatarEmoji": "🥾", "avatarColor": "…", "friendsSince": "2026-10-24T18:05:00Z" }
  ]
}
```

### POST `/api/users/{id}/like/`

Toggles the authenticated user's like on another member's profile. Returns the
new state and the profile's total:

```json
{ "liked": true, "likes": 13 }
```

Liking your own profile is a `400` validation error.

### GET `/api/me/people/`

People the member shared a **confirmed completed** event with — the social
counterpart of the achievements counters. The host of a plan the member joined
counts, and joined members of a plan the member hosted count; the member
themselves, pending/left memberships and cancelled or unconfirmed events never
appear. Ordered by most shared events, then most recent.

```json
{
  "people": [
    {
      "id": "88888888-8888-4888-8888-888888888888",
      "handle": "kuba.runs",
      "displayName": "Kuba",
      "avatarEmoji": "🥾",
      "avatarColor": "from-[#38a169] to-[#2f855a]",
      "sharedEvents": 2,
      "lastSharedAt": "2026-10-25T06:00:00Z",
      "likedByMe": false
    }
  ]
}
```

### GET `/api/categories/`

Public, no pagination. The catalogue has 14 ids: `hiking`, `run`, `sports`,
`coffee`, `food`, `gaming`, `music`, `study`, `arts`, `language`, `boardgames`,
`walk`, `cycling` and `other`.

```json
[
  { "id": "hiking", "label": "Hiking", "emoji": "🥾", "accent": "#34d399", "sortOrder": 1 }
]
```

## Plans

### GET `/api/plans/nearby/`

Query parameters:

| Name | Default | Notes |
| --- | --- | --- |
| `lat`, `lng` | viewer location | Optional; the viewer's saved location is used when omitted |
| `radius` | viewer radius | Clamped to the viewer's own `radiusM`; never larger. Ignored when `city` is set |
| `city` | all cities | Case-insensitive city name. Browses that city directly, ignoring the radius |
| `country` | all countries | Optional case-insensitive country filter; usually sent with `city` |
| `category` | all | Category id such as `hiking` |
| `sort` | `soonest` | `soonest` or `nearest` |
| `limit` | `50` | 1–50 |

`city` exists for travel: a viewer can look at plans in a city far outside their
discovery radius. `distanceM` is still measured from the viewer's own location,
so cards may show hundreds of kilometres.

```json
{
  "plans": [
    {
      "id": "a0000000-0000-4000-8000-000000000001",
      "hostId": "88888888-8888-4888-8888-888888888888",
      "title": "Sunrise walk along the Vistula",
      "description": "Easy walk along the river, out and back in about two hours.",
      "categoryId": "hiking",
      "city": "Warsaw",
      "country": "Poland",
      "placeLabel": "",
      "address": "",
      "areaLabel": "",
      "joinPolicy": "open",
      "locationLevel": "city",
      "lat": null,
      "lng": null,
      "distanceM": 1200,
      "startsAt": "2026-10-25T06:00:00Z",
      "durationMin": 180,
      "maxPeople": 8,
      "memberCount": 3,
      "pendingCount": 0,
      "spotsLeft": 5,
      "isFull": false,
      "status": "open",
      "isDemo": false,
      "joined": false,
      "hosting": false,
      "requestPending": false,
      "host": {
        "id": "88888888-8888-4888-8888-888888888888",
        "handle": "kuba.runs",
        "displayName": "Kuba",
        "avatarEmoji": "🥾",
        "avatarColor": "from-[#38a169] to-[#2f855a]"
      },
      "membersPreview": [
        {
          "id": "88888888-8888-4888-8888-888888888888",
          "handle": "kuba.runs",
          "displayName": "Kuba",
          "avatarEmoji": "🥾",
          "avatarColor": "from-[#38a169] to-[#2f855a]"
        }
      ]
    }
  ],
  "nextCursor": null
}
```

Rules enforced by the API:

1. Only `open`/`full` plans whose end time is still in the future are returned.
2. The viewer's own discovery radius is the upper bound, unless a `city` (or
   `country`) is supplied, in which case the radius is skipped.
3. `distanceM`, `spotsLeft`, `isFull`, `joined`, `hosting`, `requestPending` and
   `pendingCount` are computed for the viewer, never cached globally.
4. Location privacy is decided server-side from the viewer's relationship to the
   plan:

   | `locationLevel` | Viewer | `lat` / `lng` | `placeLabel` / `address` | `areaLabel` |
   | --- | --- | --- | --- | --- |
   | `exact` | Host | Exact point | Exact values | Exact value |
   | `approximate` | Accepted member | Stable point 140–260 m away | `""` | Neighbourhood |
   | `city` | Public viewer or pending applicant | `null` | `""` | `""` |

   `city` and `country` are always returned. `distanceM` is rounded to 100 m for
   everyone except the host so the exact pin cannot be triangulated.

### GET `/api/plans/cities/`

Cities that currently have at least one upcoming (`open`/`full`, not yet
finished) plan, busiest first. Used by the Discover city picker:

```json
{
  "cities": [
    { "city": "Warsaw", "country": "Poland", "count": 4 },
    { "city": "Kraków", "country": "Poland", "count": 1 }
  ]
}
```

`city` + `country` from this response can be passed straight to
`GET /api/plans/nearby/?city=...&country=...`.

### POST `/api/plans/`

```json
{
  "title": "Sunrise walk along the Vistula",
  "description": "Bring water; we meet by the fountains.",
  "categoryId": "hiking",
  "placeLabel": "Bulwary Wiślane",
  "city": "Warsaw",
  "country": "Poland",
  "areaLabel": "Śródmieście",
  "address": "Bulwary Wiślane, 00-001 Warsaw, Poland",
  "joinPolicy": "approval",
  "lat": 52.2297,
  "lng": 21.0122,
  "startsAt": "2026-10-25T06:00:00Z",
  "durationMin": 180,
  "maxPeople": 8
}
```

Validation: title 3–70 characters, `startsAt` in the future,
`2 <= maxPeople <= 50`, `15 <= durationMin <= 720`, `city` and `country`
required, `joinPolicy` one of `open` or `approval`, and at most **3 open plans
per host**. Overlong location text from the geocoder is clipped to the field
limit instead of failing validation (`placeLabel` 60, `address` 160,
`areaLabel`/`city`/`country` 80). Plans whose end time has passed stop counting
against the limit: they are only waiting for the host to confirm what happened.
`placeLabel` defaults to `areaLabel`, then `city`, then `"Meeting point"`.
Returns `201` with the full plan detail object (including `members`). The host
is added as the first member automatically.

`lat`/`lng` must come from the map picker in the client; the coordinates are
stored exactly and only ever returned to the host.

### GET `/api/plans/{id}/`

Returns the plan object plus participants. The example below is what an
**accepted member** sees — `locationLevel: "approximate"`, a nearby pin and the
neighbourhood name, with the exact address blanked out:

```json
{
  "id": "a0000000-0000-4000-8000-000000000001",
  "hostId": "88888888-8888-4888-8888-888888888888",
  "title": "Sunrise walk along the Vistula",
  "description": "Easy walk along the river, out and back in about two hours.",
  "categoryId": "hiking",
  "city": "Warsaw",
  "country": "Poland",
  "placeLabel": "",
  "address": "",
  "areaLabel": "Śródmieście",
  "joinPolicy": "approval",
  "locationLevel": "approximate",
  "lat": 52.24166,
  "lng": 21.03572,
  "distanceM": 1200,
  "startsAt": "2026-10-25T06:00:00Z",
  "durationMin": 180,
  "maxPeople": 8,
  "memberCount": 3,
  "pendingCount": 0,
  "spotsLeft": 5,
  "isFull": false,
  "status": "open",
  "isDemo": false,
  "joined": true,
  "hosting": false,
  "requestPending": false,
  "needsOutcome": false,
  "hasStarted": false,
  "host": {
    "id": "88888888-8888-4888-8888-888888888888",
    "handle": "kuba.runs",
    "displayName": "Kuba",
    "avatarEmoji": "🥾",
    "avatarColor": "from-[#38a169] to-[#2f855a]"
  },
  "membersPreview": [
    {
      "id": "88888888-8888-4888-8888-888888888888",
      "handle": "kuba.runs",
      "displayName": "Kuba",
      "avatarEmoji": "🥾",
      "avatarColor": "from-[#38a169] to-[#2f855a]"
    }
  ],
  "photos": [
    {
      "id": "c0000000-0000-4000-8000-000000000001",
      "url": "/media/plans/a0000000-0000-4000-8000-000000000001/2f1c9a7e4b6d4c8e9f0a1b2c3d4e5f60.jpg?v=1793088000",
      "position": 0
    }
  ],
  "members": [
    {
      "id": "88888888-8888-4888-8888-888888888888",
      "handle": "kuba.runs",
      "displayName": "Kuba",
      "avatarEmoji": "🥾",
      "avatarColor": "from-[#38a169] to-[#2f855a]",
      "role": "host"
    }
  ],
  "joinRequests": []
}
```

For the host, the same object has `locationLevel: "exact"`, the real `lat`/`lng`,
the real `placeLabel`/`address`, and `joinRequests` populated with pending
applicants (each with `id`, `handle`, `displayName`, avatar fields, `role`,
`status: "pending"` and `joinedAt`). Everyone else always receives
`joinRequests: []` and `pendingCount: 0`.

A cancelled plan returns `404 plan_not_found`.

Two host-check-in flags are computed, never stored:

- `hasStarted` — the plan is still `open`/`full` and its meeting time has
  arrived, so the host can report an outcome. Completed and cancelled plans
  are always `false`.
- `needsOutcome` — `hasStarted` and the host has not answered yet, or the
  24-hour "still on" snooze has expired. This is what triggers the prompt.

### POST `/api/plans/{id}/photos/`

Host-only. Upload a photo of the event or place as `multipart/form-data` with
one file field named `photo`:

| Field | Value |
| --- | --- |
| `photo` | JPG, PNG or WebP image, up to **8 MB** |

Constraints:

- A plan can hold at most **5 photos**; a sixth returns `409 plan_photo_limit`.
- Only the plan's host may upload or remove photos; anyone else receives
  `403 not_plan_host`.
- Photos are **public** and appear on every plan card (`photos` array, ordered
  by `position`), so people see what they are joining before they swipe. They
  never change location privacy: the exact pin and address stay host-only.

Returns `201`:

```json
{
  "photo": {
    "id": "c0000000-0000-4000-8000-000000000001",
    "url": "/media/plans/a0000000-0000-4000-8000-000000000001/2f1c9a7e4b6d4c8e9f0a1b2c3d4e5f60.jpg?v=1793088000",
    "position": 0
  }
}
```

`url` is a same-origin media path with a version query string so replacements
show up immediately.

### DELETE `/api/plans/{id}/photos/{photo_id}/`

Host-only. Removes the photo row and deletes its stored file. Returns `204 No
Content`; an unknown photo returns `404 plan_photo_not_found`.

### POST `/api/plans/{id}/outcome/`

Host-only. Records what actually happened to a started event:

```json
{ "outcome": "completed" }
```

`outcome` must be `completed`, `cancelled` or `ongoing`. Returns:

```json
{ "id": "a0000000-0000-4000-8000-000000000001", "status": "completed", "needsOutcome": false }
```

- `completed` — sets `status = "completed"`. Every joined member (and the host)
  gains one completed event, which feeds achievements and `/api/me/people/`.
- `cancelled` — sets `status = "cancelled"`. Nobody gets credit.
- `ongoing` — leaves the plan `open`/`full` and hides the prompt for 24 hours
  (`hostPromptSnoozedUntil`). The host can still report an outcome from the
  plan card or detail page before then.

| Status | Code | When |
| --- | --- | --- |
| `400` | — | Unknown `outcome`, or `completed`/`ongoing` before the start time |
| `403` | `not_plan_host` | Viewer is not the host |
| `404` | `plan_not_found` | Missing plan |
| `409` | `plan_not_active` | Plan is already completed or cancelled |

### GET `/api/me/plans/prompt/`

Returns the next hosted event that needs a host check-in, soonest first, or
`{ "plan": null }` when there is nothing to ask:

```json
{ "plan": { "...same card shape..." } }
```

The prompt is never automatic: plans stay `open`/`full` after their meeting
time until the host answers, and nothing is credited until then.

### POST `/api/plans/{id}/join/`

No body. `open` plans join instantly; `approval` plans create a pending request.
Returns `200`:

```json
{
  "spotsLeft": 3,
  "status": "open",
  "alreadyMember": false,
  "requestPending": true,
  "joinPolicy": "approval",
  "role": "member"
}
```

| Status | Code | When |
| --- | --- | --- |
| `409` | `plan_full` | Capacity reached (row-locked, atomic) |
| `409` | `plan_finished` | Plan already ended |
| `404` | `plan_not_found` | Missing or cancelled |
| `200` | — | Host, existing member, or existing pending request is returned idempotently |

### DELETE `/api/plans/{id}/join/`

Leaves the plan, or cancels a pending join request. Host must cancel instead
(`409 host_must_cancel`). Returns `204`. Leaving keeps the membership row with
`status = "left"`; a cancelled request keeps it with `status = "left"` so the
applicant can ask again later.

### POST `/api/plans/{id}/requests/{user_id}/`

Host-only. Reviews one pending applicant:

```json
{ "action": "approve" }
```

`action` must be `approve` or `decline`. Approving promotes the request to a
joined member and returns:

```json
{
  "decision": "approved",
  "userId": "2f3c7e3a-7a0c-4b3f-9f0a-1b2c3d4e5f60",
  "member": { "id": "2f3c7e3a-7a0c-4b3f-9f0a-1b2c3d4e5f60", "role": "member", "status": "joined" },
  "memberCount": 4,
  "spotsLeft": 4,
  "pendingCount": 0
}
```

Declining returns `{ "decision": "declined", "userId": "...", "pendingCount": 0 }`.
Once approved, the applicant's next `GET /api/plans/{id}/` switches from
`locationLevel: "city"` to `"approximate"`.

| Status | Code | When |
| --- | --- | --- |
| `403` | `not_plan_host` | Viewer is not the host |
| `404` | `join_request_not_found` | No pending request for that user |
| `409` | `plan_full` | Capacity reached while approving |
| `409` | `plan_not_active` | Plan cancelled, completed or finished |
| `400` | — | `action` is not `approve`/`decline` |

### DELETE `/api/plans/{id}/`

Host-only cancellation. Sets `status = "cancelled"` and returns `204`.
`403 not_plan_host` for anyone else.

### GET `/api/me/plans/?role=going|requested|hosting`

Returns `{ "plans": [ ...same card shape... ] }`, soonest first:

- `going` — upcoming plans the viewer has joined.
- `requested` — upcoming plans where the viewer has a pending join request.
- `hosting` — every unresolved plan the viewer hosts, including past events
  that still need a host check-in. Plans with `needsOutcome: true` come first,
  then the rest by start time.

## Chat

Every plan has exactly one group room shared by its host and all joined members.
The host is a normal participant with an indicator in the UI; use
`authorId === plan.hostId` to mark their messages. Every chat operation requires
an authenticated user who has joined the plan. Private one-to-one messages are a
separate feature documented under [Private messages](#private-messages).

### GET `/api/plans/{id}/messages/`

Returns the latest 50 messages, oldest first:

```json
{
  "messages": [
    {
      "id": "b0000000-0000-4000-8000-000000000001",
      "planId": "a0000000-0000-4000-8000-000000000001",
      "authorId": "2f3c7e3a-7a0c-4b3f-9f0a-1b2c3d4e5f60",
      "author": {
        "id": "2f3c7e3a-7a0c-4b3f-9f0a-1b2c3d4e5f60",
        "handle": "zofia.warsaw",
        "displayName": "Zofia",
        "avatarEmoji": "🦊",
        "avatarColor": "from-[#4a7a9e] to-[#3b6382]"
      },
      "body": "I’ll be at the meeting spot five minutes early.",
      "createdAt": "2026-10-24T18:31:00Z"
    }
  ]
}
```

### POST `/api/plans/{id}/messages/`

Fallback HTTP send. Body `{ "body": "..." }` (1–1000 characters). Saves the
message and broadcasts it over the channel layer. Returns `201` with the message.

### WebSocket `/ws/plans/{id}/?token=<access-token>`

Connect with the same access token. The server closes with:

| Code | Reason |
| --- | --- |
| `4401` | Missing/invalid token |
| `4403` | Viewer is not a joined member |
| `4404` | Plan missing or cancelled |

Server frames:

```json
{ "type": "connected", "planId": "a0000000-0000-4000-8000-000000000001" }
```

```json
{
  "type": "message",
  "message": {
    "id": "b0000000-0000-4000-8000-000000000001",
    "planId": "a0000000-0000-4000-8000-000000000001",
    "authorId": "2f3c7e3a-7a0c-4b3f-9f0a-1b2c3d4e5f60",
    "body": "See you there!",
    "createdAt": "2026-10-24T18:31:00Z",
    "author": {
      "id": "2f3c7e3a-7a0c-4b3f-9f0a-1b2c3d4e5f60",
      "handle": "zofia.warsaw",
      "displayName": "Zofia",
      "avatarEmoji": "🦊",
      "avatarColor": "from-[#4a7a9e] to-[#3b6382]"
    }
  }
}
```

Client send frame:

```json
{ "body": "See you there!" }
```

## Private messages

Direct messages are strictly 1:1 and only available to accepted friends. Each
pair has at most one thread, keyed by the two user ids in UUID order, so both
people always land in the same room. The thread stays readable if the friendship
is removed, but sending is blocked until they are friends again (`canMessage`
becomes `false`).

### GET `/api/me/conversations/`

Threads, most recently active first:

```json
{
  "conversations": [
    {
      "id": "c0000000-0000-4000-8000-000000000001",
      "other": {
        "id": "88888888-8888-4888-8888-888888888888",
        "handle": "kuba.runs",
        "displayName": "Kuba",
        "avatarEmoji": "🥾",
        "avatarColor": "from-[#38a169] to-[#2f855a]"
      },
      "lastMessage": {
        "id": "d0000000-0000-4000-8000-000000000001",
        "conversationId": "c0000000-0000-4000-8000-000000000001",
        "authorId": "2f3c7e3a-7a0c-4b3f-9f0a-1b2c3d4e5f60",
        "author": { "…user summary…" },
        "body": "See you tomorrow!",
        "kind": "text",
        "plan": null,
        "createdAt": "2026-10-24T18:31:00Z"
      },
      "lastMessageAt": "2026-10-24T18:31:00Z",
      "unreadCount": 2,
      "canMessage": true
    }
  ]
}
```

`kind` is `text`, `invite` (plan) or `crewder`. `unreadCount` counts messages from the other
person newer than this viewer's `last_read_at`.

### POST `/api/me/conversations/`

Opens (or returns) the thread with a friend:

```json
{ "userId": "88888888-8888-4888-8888-888888888888" }
```

Returns `201` when created, `200` when the thread already existed, with
`{"conversation":{…}}`. A stranger gets `403 not_friends`, an unknown id `404
user_not_found`, and your own id a `400`.

### GET `/api/conversations/{id}/messages/`

Returns the latest 50 messages, oldest first, and **marks the thread read** for
the viewer. Non-participants get `404 conversation_not_found`.

### POST `/api/conversations/{id}/messages/`

Fallback HTTP send. Body:

```json
{ "body": "Want to join my coffee?", "planId": "a0000000-0000-4000-8000-000000000001" }
```

`planId` is optional; when present the message becomes a plan-invite embed.
`crewderId` is also optional and owner-only: it sends a CREWDER invite embed and
creates a pending invitation for the recipient. Without either, `body` must be
1–2000 characters. Invite notes are limited to 500 characters and `body` may be
empty.

An invite embed carries a viewer-safe snapshot of the plan — no `lat`, `lng`,
`address` or `placeLabel`:

```json
{
  "id": "d0000000-0000-4000-8000-000000000002",
  "conversationId": "c0000000-0000-4000-8000-000000000001",
  "authorId": "2f3c7e3a-7a0c-4b3f-9f0a-1b2c3d4e5f60",
  "author": { "…user summary…" },
  "body": "Want to join my coffee?",
  "kind": "invite",
  "plan": {
    "id": "a0000000-0000-4000-8000-000000000001",
    "title": "Sunday coffee",
    "categoryId": "coffee",
    "city": "Warsaw",
    "country": "Poland",
    "startsAt": "2026-10-25T10:00:00Z",
    "durationMin": 90,
    "status": "open",
    "memberCount": 2,
    "maxPeople": 6,
    "host": { "…user summary…" }
  },
  "createdAt": "2026-10-24T18:32:00Z"
}
```

| Status | Code | When |
| --- | --- | --- |
| `400` | `empty_message` / `message_too_long` | Empty text or over the character limit |
| `403` | `not_friends` | Sender and recipient are not accepted friends |
| `403` | `not_plan_member` | Inviting to a plan you neither host nor joined |
| `404` | `plan_not_found` | Invited plan no longer exists |
| `409` | `plan_not_active` | Invited plan is completed or cancelled |

### POST `/api/conversations/{id}/read/`

Marks the thread read without loading history. Returns `{"unreadCount":0}`.

### WebSocket `/ws/dm/{conversationId}/?token=<access-token>`

Only the two participants may connect (`4401` bad token, `4404` missing thread
or not a participant). Server frames:

```json
{ "type": "connected", "conversationId": "c0000000-0000-4000-8000-000000000001" }
```

```json
{ "type": "message", "message": { "…direct message…" } }
```

```json
{ "type": "error", "code": "empty_message", "message": "Message cannot be empty." }
```

Client send frame — same fields as the REST fallback:

```json
{ "body": "See you there!", "planId": "a0000000-0000-4000-8000-000000000001" }
```

### WebSocket `/ws/inbox/?token=<access-token>`

One socket per account, for every thread at once. It powers the navigation
badge and never carries history. Frames:

```json
{ "type": "connected" }
```

```json
{ "type": "dm.message", "message": { "…direct message…" } }
```

The client increments unread only when `message.authorId` is not the signed-in
user, then clears it when the thread is opened and read.

## CREWDER

A CREWDER is a group of **4–12 members** with one owner. A member may belong to
**several** CREWDERs at the same time and may own more than one. Its visibility
is `open` or `invite`, it has an optional
description (up to 160 characters) and an optional badge (`leaf`, `flame`,
`star`, `moon`, `bolt`, `wave`, `peak`, `coffee`, `compass`, `spark`, `shield`,
`crown`). Only the owner can rename it, resize it (never below the current
member count), change visibility or badge, invite members, kick members or
delete it. **Creating** a CREWDER is spaced by a **1-hour cool-down**:
creating again within an hour returns `409 crewder_cooldown`. Joining and
leaving are immediate and never rate-limited.

Joining a crew you are already in returns `409 already_member`. Inviting a
member who is already in that same crew returns `400` on `userId`. The UI
requires the owner to type the CREWDER name exactly, case sensitively, before
deletion is allowed.

### GET `/api/crewders/?visibility=all|open|invite&scope=all|mine|invites`

Returns `{ "crewders": [...] }` sorted by name. Each row has
`id`, `name`, `description`, `maxMembers`, `visibility`, `badge`, `owner`,
`memberCount`, `isFull`, `isMember`, `canManage`, `canJoin` and `hasInvite`.

### POST `/api/crewders/`

```json
{
  "name": "Sunday Walkers",
  "description": "Casual walks, good company.",
  "maxMembers": 8,
  "visibility": "open",
  "badge": "leaf"
}
```

`maxMembers` must be 4–12. The creator becomes the owner and first member.
Returns `201` with the detail object (including `members` and `invites`).

### GET/PATCH/DELETE `/api/crewders/{id}/`

`GET` returns the detail object. `PATCH` is owner-only and accepts any subset of
the create fields; `DELETE` removes the CREWDER. Shrinking below the current
member count is `409 crewder_size_too_small`.

### POST/DELETE `/api/crewders/{id}/join/`

Joins an `open` CREWDER, or one you were invited to. `DELETE` leaves immediately
(owner cannot leave). Neither action is rate-limited.

| Status | Code | When |
| --- | --- | --- |
| `409` | `already_member` | You are already in this CREWDER |
| `409` | `crewder_full` | The CREWDER is full |
| `403` | `crewder_invite_only` | Not invited to an invite-only CREWDER |

### POST `/api/crewders/{id}/invite/`

Owner-only. Body `{ "userId": "…" }`. Returns the pending invite. Invitations
expire after **7 days** (`expiresAt`).

| Status | Code | When |
| --- | --- | --- |
| `400` | — | Target is already a member of this CREWDER |
| `409` | `crewder_full` | The CREWDER is full |

### POST/DELETE `/api/crewders/{id}/invites/{invite_id}/`

The invitee posts `{ "action": "accept" }` or `"decline"`. Accepting adds them
as a member (`409 already_member` if they already are one). Either the invitee or
the CREWDER owner can cancel with `DELETE`.

### DELETE `/api/crewders/{id}/members/{user_id}/`

Owner-only removal of a non-owner member.

### GET/POST `/api/crewders/{id}/messages/`

Member-only CREWDER group chat; latest 50 messages, oldest first. `POST` body
`{ "body": "…" }` (1–1000 characters). **These messages are deliberately not
counted in `messagesSent`.**

### WebSocket `/ws/crewder/{id}/?token=<access-token>`

Member-only real-time chat. Server frames:

```json
{ "type": "connected", "crewderId": "…" }
```

```json
{ "type": "message", "message": { "…crewder message…" } }
```

```json
{ "type": "error", "code": "empty_message", "message": "Message cannot be empty." }
```

Client send frame: `{ "body": "Hello crew" }`. Non-members are rejected with
`4403`.

### GET `/api/me/crewder-invites/`

Pending, unexpired invitations for the signed-in member.

### GET `/api/me/crewder-notifications/`

Counts shown on the CREWDER nav badge:

```json
{ "invites": 2, "unreadMessages": 3, "total": 5 }
```

The inbox socket also emits `{"type":"crewder.notification","payload":{...}}`
when an invitation arrives or someone posts in the member's CREWDER chat.
Reading a CREWDER's chat history clears its unread message count.


### GET `/api/crewder-suggestions/`

On every **fifth** completed event a participant is offered up to three recent
completed events to form or join a CREWDER for. The response also includes
`completionCount`. “No thanks” sets the next prompt to five completions later.

```json
{
  "suggestions": [
    { "planId": "…", "title": "Sunday walk", "city": "Warsaw", "startsAt": "2026-11-29T09:00:00Z", "categoryId": "hiking" }
  ],
  "completionCount": 5
}
```

### POST `/api/crewder-suggestions/{plan_id}/dismiss/`

“No thanks”. The dismissal stores the member's completed-event count at that
moment, so no CREWDER prompt appears for the next four completions and the next
one appears on the fifth.

Envelope notes:

- Every REST path is prefixed with `/api/`.
- The Vite dev server proxies `/api` and `/ws` to `http://localhost:8000`.
- `src/lib/api.ts` is the real client: it stores the access/refresh pair in
  `localStorage`, retries one expired request after refreshing, and clears the
  session if the refresh token is rejected.

## Backend implementation map

| Contract route | Django view / consumer |
| --- | --- |
| `POST /api/auth/register/` | `apps.accounts.views.RegisterView` |
| `POST /api/auth/login/` | `apps.accounts.views.LoginView` |
| `GET/PATCH /api/me/` | `apps.accounts.views.MeView` |
| `POST/DELETE /api/me/avatar/` | `apps.accounts.views.AvatarUploadView` |
| `GET /api/me/achievements/` | `apps.accounts.views.AchievementsView` |
| `GET /api/users/{id}/` | `apps.accounts.views.UserDetailView` |
| `POST /api/users/{id}/friend-request/` | `apps.accounts.views.FriendRequestView` |
| `DELETE /api/users/{id}/friend-request/` | `apps.accounts.views.FriendRequestView` |
| `GET /api/me/friend-requests/` | `apps.accounts.views.FriendRequestListView` |
| `POST /api/friend-requests/{id}/` | `apps.accounts.views.FriendRequestDecisionView` |
| `GET /api/me/friends/` | `apps.accounts.views.FriendListView` |
| `POST /api/users/{id}/like/` | `apps.accounts.views.UserLikeView` |
| `GET /api/me/people/` | `apps.accounts.views.PeopleMetView` |
| `GET /api/categories/` | `apps.catalog.views.CategoryListView` |
| `GET /api/plans/nearby/` | `apps.plans.views.NearbyPlansView` |
| `GET /api/plans/cities/` | `apps.plans.views.PlanCitiesView` |
| `POST /api/plans/` | `apps.plans.views.PlanListCreateView` |
| `GET/DELETE /api/plans/{id}/` | `apps.plans.views.PlanDetailView` |
| `POST /api/plans/{id}/photos/` | `apps.plans.views.PlanPhotoView` |
| `DELETE /api/plans/{id}/photos/{photo_id}/` | `apps.plans.views.PlanPhotoDetailView` |
| `POST/DELETE /api/plans/{id}/join/` | `apps.plans.views.PlanJoinView` |
| `POST /api/plans/{id}/requests/{user_id}/` | `apps.plans.views.PlanRequestDecisionView` |
| `POST /api/plans/{id}/outcome/` | `apps.plans.views.PlanOutcomeView` |
| `GET /api/me/plans/prompt/` | `apps.plans.views.PlanPromptView` |
| `GET /api/me/plans/` | `apps.plans.views.MyPlansView` |
| `GET/POST /api/plans/{id}/messages/` | `apps.chat.views.PlanMessagesView` |
| `WS /ws/plans/{id}/` | `apps.chat.consumers.PlanChatConsumer` |
| `GET/POST /api/me/conversations/` | `apps.chat.views.ConversationListView` |
| `GET/POST /api/conversations/{id}/messages/` | `apps.chat.views.ConversationMessagesView` |
| `POST /api/conversations/{id}/read/` | `apps.chat.views.ConversationReadView` |
| `WS /ws/dm/{id}/` | `apps.chat.consumers.DirectChatConsumer` |
| `WS /ws/inbox/` | `apps.chat.consumers.InboxConsumer` |
| `GET/POST /api/crewders/` | `apps.crewder.views.CrewderListView` |
| `GET/PATCH/DELETE /api/crewders/{id}/` | `apps.crewder.views.CrewderDetailView` |
| `POST/DELETE /api/crewders/{id}/join/` | `apps.crewder.views.CrewderJoinView` |
| `POST /api/crewders/{id}/invite/` | `apps.crewder.views.CrewderInviteView` |
| `POST/DELETE /api/crewders/{id}/invites/{id}/` | `apps.crewder.views.CrewderInviteDecisionView` |
| `DELETE /api/crewders/{id}/members/{user_id}/` | `apps.crewder.views.CrewderKickView` |
| `GET/POST /api/crewders/{id}/messages/` | `apps.crewder.views.CrewderMessagesView` |
| `WS /ws/crewder/{id}/` | `apps.chat.consumers.CrewderChatConsumer` |
| `GET /api/crewder-suggestions/` | `apps.crewder.views.CrewderSuggestionView` |
| `POST /api/crewder-suggestions/{plan_id}/dismiss/` | `apps.crewder.views.CrewderSuggestionDismissView` |
