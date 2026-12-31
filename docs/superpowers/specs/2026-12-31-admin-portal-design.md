# Admin portal and storage limits

Status: waiting for the owner's approval. Items marked **(call)** were chosen by
the writer, not the owner.

## Why

Lilt is public with sign-ups open. The owner wants to see how much it is used,
to be able to stop new sign-ups without a deploy, and to know that bots cannot
run up the storage bill. An attack is not expected, so the limits should be
simple and no real writer should ever meet one.

## Goals

- One page, for one admin: traffic, number of users, usage per user.
- A switch on that page that opens and closes sign-ups.
- Limits on what one account, and the whole site, can store and write.

## Not goals

- Reading, or even listing the titles of, anyone's documents. No admin route
  returns a title, text, scratchpad, description or tag.
- An email allow-list, several admins, or a way to appoint one in the app.
- Changing, suspending or deleting users from the page **(call)**.
- Page-by-page analytics, referrers, countries, or an outside service.

It has failed if it stores IP addresses or a trail of what someone did, if a
writer loses text to a limit, or if the header gets another button.

## Approaches to traffic

1. **Daily totals in Lilt's database. Chosen by the owner.** Small and private;
   new questions about past days cannot be answered.
2. A row per visit. Flexible, but grows without end and is a trail per person.
3. An outside analytics service. Little work, but blocked by some browsers, on
   another site, and usage per user would still have to be built.

## What storage can cost

The disk is a fixed 1 GB (about 900 MB usable). A flood cannot raise its price;
it would fill it, and then nobody could save. The backup bucket can grow: it
keeps 7 days of every change, so saving a big document over and over costs more
than having many. Today documents per account, saves per second and accounts per
day have no limit. So the limits cover both what is stored and what is written.

## The admin

- `LILT_ADMIN_EMAIL`, empty by default, which means no admin. In production it
  is a fly secret, never in `fly.toml`: the repo is public. The owner sets it.
- A user is the admin when their email is confirmed and equals it, compared as
  `NormalizeEmail` stores it. It is checked on each request. After changing the
  account's email, the setting must be changed too.
- `/api/me` gains `admin: boolean`.
- `/api/admin/*` answers 404 to everyone else, signed in or not, the same as an
  unknown route. `/admin` shows the usual not-found page to them.
- The palette has "Admin", for the admin only. No button in the bar or corner.

## The page, `/admin`

Its own lazy chunk, in the look of Documents and Settings, wide like Settings.

```
Admin

New sign-ups   [on]    3 of 100 today
Storage        12 MB of 700 MB       Written today   4 MB

Users 42 (+6)    Active in 7 days 17    Visitors today 31     last 30 days

Visitors per day    ▂▃▂▅▆▃▄▇▅▆
Visits per day      ▃▄▃▆▇▄▅█▆▇
Sign-ups per day    ▁▁▂▁▁▃▁▁▂▁

User            Joined  Last active  Days active  Docs  Words  Stored
a@example.com   2 Jan   Today        14           23    4,120  38 KB
b@example.com   9 Jan   3 days ago   2            1     85     1 KB
  not confirmed
```

- The charts cover 30 days and are plain SVG bars, no chart library **(call)**.
  Pointing at or focusing a bar gives its day and number. The numbers are also
  there as a table for screen readers.
- Users are sorted by last active; a click on a column heading sorts by it.
  Days active counts the last 30 days.
- Days are UTC, and the page says so **(call)**.
- Visits and active days start on the day this ships. Until 30 days have
  passed, earlier days show as empty, not as zero.
- The numbers load when the page opens and when it gets the focus again.

## Counting

**Visits.** After the app loads, and when a tab left open is looked at again on
a new day, it sends POST `/api/visit` with `{first: boolean}`. `first` is true if
this browser has not been counted that UTC day; the browser remembers the day in
`localStorage` under `lilt:visit`. Bots that do not run scripts are not counted.
No address or identifier is stored or sent. A visitor is therefore a browser per
day, and a visitor who clears storage counts again: a close estimate. The route
has the per-visitor rate limit and always answers 204. A failure is ignored and
never shown. The admin's own visits are not counted **(call)**.

**Active days.** A user is active on a day when signed in and either visiting or
saving.

**Tables.** Both follow the conventions in SPEC 9.2.

- `site_days`: `day` text (`2026-12-31`) unique; `visits`, `visitors`,
  `signups` integers. Kept for good. `signups` does not go down when an account
  is deleted.
- `user_days`: `user_id` fk, `day` text, unique together; `saves` and `bytes`
  integers. The daily purge removes rows older than 400 days. They go with the
  account.
- `settings`: `name` text unique; `value` text. Holds the sign-up switch.

## The sign-up switch

`LILT_SIGNUPS_OPEN` stays as the outer lock. When it is false, sign-ups are
closed and the page shows the switch as off and unavailable, with the reason.
When it is true, the switch decides, and starts as on. It takes effect at once,
survives restarts, and affects `/api/features` and every way to make an account.
Existing users can always sign in. The sign-up check happens on the server, so a
page opened earlier gets the existing "new accounts are closed for now".

## Limits

All numbers are **(call)** and are constants in one Go file.

| Limit | Confirmed email | Not confirmed |
|---|---|---|
| Documents | 1,000 | 20 |
| Stored text | 10 MB, about 5,000 songs | 1 MB |
| Written per UTC day | 300 MB | 30 MB |
| Tags | 200 | 200 |

| Limit | Everyone |
|---|---|
| Changes to documents and tags, per user | 2 per second, burst of 30 |
| New accounts, whole site | 100 per UTC day |
| Database size, whole site | 700 MB |

- Stored text is the UTF-8 bytes of title, text, scratchpad and description.
  Written bytes are the same, counted for each create, save, patch and
  duplicate. Without mail set up, everyone counts as confirmed.
- Checks run in the transaction that writes, so parallel requests cannot pass
  them together.
- Someone at or over a limit can always open, shorten and delete. Only a change
  that makes the stored text larger is refused for size.
- When the database reaches 700 MB, new accounts, new documents and saves that
  add text are refused; the rest of the disk is room for SQLite and Litestream
  to work. Size means pages in use, so deleting frees room.

| Reached | Answer | Message |
|---|---|---|
| Documents or stored text | 422 | "You have reached 1,000 documents. Delete some to add more." and the like |
| The same, not confirmed | 422 | As above, ending "or confirm your email for more room." |
| Written today, or per second | 429 | "You have saved a lot today. Saving goes on tomorrow." / the existing "too many" text |
| Accounts today | 403 | The existing "new accounts are closed for now" |
| Site full | 503 | "Lilt is out of room for now. Your text is kept in this browser." |

**In the editor.** Nothing is lost: a refused save already leaves the text held
in the browser (SPEC 9.4). 422 is shown with its reason and waits for a change,
as today. 429 and 503 are retried, as today, but the bar must show the server's
message for them and not "Offline". Making a document from the browser draft
leaves the draft in place when refused, and says why. Documents shows the reason
when New or Duplicate is refused.

## Routes

| Route | Body | Answer |
|---|---|---|
| POST `/api/visit` | `{first}` | 204 |
| GET `/api/admin/stats` | | Totals, 30 days of `site_days`, storage, sign-up switch state |
| GET `/api/admin/users` | | One row per user, as in the table above |
| PUT `/api/admin/signups` | `{open}` | 200 with the switch state |

## Tests that matter

- No admin route answers a signed-out user, another user, or an account with the
  admin's email that has not confirmed it.
- The JSON of the admin routes has no document title or text in it.
- Each limit: just under passes, over is refused, shrinking and deleting pass,
  and parallel creates cannot exceed it.
- Closing sign-ups stops them at once and still holds after a restart.
- A save refused with 422, 429 and 503 keeps the text through a reload, and it is
  saved once there is room.
- The load test (250 saves per second) is run again, spread over enough users to
  stay under the limits, because each save now also writes `user_days`.

## Left to the builder

File layout, exact JSON names, SQL, how the per-user totals are computed so that
saving stays fast, and chart details. SPEC.md is updated in the same work.

## Afterwards

What stays possible: many confirmed accounts made over many days. The page shows
it (sign-ups, storage, written today), the switch stops it, and the owner can
then ask for a clean-up.
