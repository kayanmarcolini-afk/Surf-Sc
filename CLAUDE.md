# Treino — surf S&C training app

Personal training app for Kayan. Self-hosted PWA, installed on his iPhone home
screen, used in the gym. Offline-first.

**Live:** https://treino.srv1926132.hstgr.cloud

---

## What it is

A single self-contained `index.html` — all CSS and JS inline, no framework, no
build step, no npm dependencies at runtime. Open the file, it works.

That is a deliberate constraint, not laziness. It must keep working offline in a
gym basement, deploy by copying one file, and stay readable by someone who is
learning to code. **Do not introduce a bundler, a framework, or a build step
without asking first.**

## Stack and hosting

- Static files served by an `nginx:alpine` container on a Hostinger KVM 1 VPS
- Behind Traefik (same reverse proxy as the user's n8n), TLS via Let's Encrypt,
  wired through container labels in `/docker/treino/docker-compose.yml`
- Files live at `/docker/treino/site/` on the VPS
- Wildcard DNS on `*.srv1926132.hstgr.cloud`, so new subdomains need no DNS work

## Files

```
index.html          the whole app — CSS + JS inline
sw.js               service worker; offline cache
manifest.json       PWA manifest
icons/              192 / 512 / maskable / apple-touch
opc-library.json    exercise library, archive copy
opc-sessions.json   50 parsed coach sessions, archive copy
```

`opc-*.json` are cached by the service worker but **not currently read by the
app** — the library is embedded in `index.html` as `const OPC`. They exist for
future features and as the source of truth.

## Deploy

```bash
scp index.html sw.js root@srv1926132.hstgr.cloud:/docker/treino/site/
ssh root@srv1926132.hstgr.cloud 'cd /docker/treino && docker compose restart treino'
```

**Bump `const CACHE` in `sw.js` on every deploy that changes `index.html`.**
Without it, installed phones keep serving the cached old version. Currently
`treino-v8`.

## Data — all in localStorage, nothing server-side

| Key | Holds |
|---|---|
| `kayan-log-v3` | session log — `{id, day, label, date}` per completed session |
| `kayan-sets-v1` | per-exercise loads — `{d, day, ex, s:[[kg,reps],…]}` |
| `kayan-block-v1` | training block state — `{n, start}` |

Storage is the source of truth and must stay offline-capable. If sync is ever
added, localStorage stays primary and sync is best-effort on top.

Backup is manual: History tab → "Guardar cópia" exports JSON via the iOS share
sheet, "Restaurar cópia" merges it back. **Restore merges, never overwrites** —
importing an old backup must not delete newer sessions. Preserve that.

## Structure

Six tabs: `Push` `Pull` `Lower` `OPC` `Overview` `Histórico`
(panel ids `panel-a` `panel-b` `panel-c` `panel-d` `panel-info` `panel-history`).

Exercises are static HTML inside each day panel. JavaScript walks the DOM on
load and injects the interactive parts:

- `injectLogButtons()` — one "registar sessão" button per day
- `injectLoggers()` — per-exercise load logging, skipping warm-up blocks
- `renderBlockBars()` — block/week bar at the top of each day panel
- `renderOPC()` — the coach library, from the embedded `OPC` array

## Training logic

Programming is modelled on the user's real coach (Kerry, OPC — ASCA Elite
Level 3). Pattern extracted from 50 of his sessions:

- **Blocks of ~6 weeks.** Session templates repeat weekly, unchanged, then the
  whole block swaps out.
- **Sets and reps are fixed within a block.** Load is the progression variable.
- Exercises run in **A/B/C/D supersets**, each pair = one primary lift + one
  prehab accessory (hip, cuff, adductor, core). The app's gym days borrow the
  *pairing idea* and the exercise vocabulary, not the prescriptions: rep ranges
  are raised (10–15) because the gym's job is hypertrophy, not the coach's
  strength-and-protection brief.
- Rep schemes are narrow: `3×8`, `4×8`, `3×10`, `4×8,8,6,6`.

The engine in `index.html` implements this:

- `blockWeek()` counts by date, so a missed week still advances
- `targetFor(ex, presc)` — all sets at top of range → add load (5 kg on
  squat/deadlift, 2.5 kg elsewhere); mid-range → hold load, chase reps; below
  minimum → repeat
- `stallCount(ex)` — same top load 3 sessions running flags a stall
- `blockReview()` — per-lift start → end load and % gain for the current block

## Conventions

- **UI text in Portuguese. Code, comments and commit messages in English.**
- Design tokens are CSS custom properties on `:root`. Background `#131313`,
  text `#F0F0F0`, DM Sans + DM Mono. Day colours: Push `#E07B54`,
  Pull `#5B9BD5`, Lower `#4DB87A`, OPC `#B069C9`. Use the tokens, not literals.
- Touch targets ≥ 44px; inputs ≥ 16px font so iOS does not zoom on focus.
- Everything must survive `env(safe-area-inset-*)` in standalone mode.
- Escape anything rendered from data with `esc()` — exercise names come from
  parsed email content.

## Testing

No test runner is set up. Tests so far have been written ad hoc with `jsdom`:
load `index.html` with `runScripts: 'dangerously'`, then assert against the DOM
and call the exported functions.

Note: `const` declarations at script top level are **not** on `window`. Function
declarations are. Test through the DOM or through exported functions.

Setting up a proper test script is a welcome early task.

## Known state and open work

- The app is **not in git yet.** That is the first thing to fix.
- `opc-sessions.json` (50 sessions, Sep 2025 – Nov 2026) is deployed but unused.
  A "what did we do on this date" view is a natural feature.
- Block 2 has not been authored. When the current block ends the app has nothing
  to rotate into.
- **The gym days complement OPC rather than mirror it** (rewritten Nov 2026).
  The coach runs full-body twice a week, which gives roughly 6 sets per movement
  pattern per week — maintenance, not growth — and zero conditioning. The gym
  days therefore target: pulling volume for paddling (16 sets on Pull day),
  hypertrophy for recomposition, and Ski Erg intervals. Heavy bilateral barbell
  work and plyometrics are deliberately absent because the coach already
  programmes them.
- **Hip prehab is deliberately NOT in the gym days.** The user gets ~12 sets a
  week of it at OPC, in a facility set up for it. Club Lime is a conventional
  gym where floor-based prehab between stations costs the session's time budget.
  **If the user stops attending OPC, hip prehab must come back into the gym days
  and all three days need reworking.** This is the single most important pending
  condition in the programme.
- Session constraints that shape every day: **60 minutes, mornings before work,
  maximum 5 stations, supersets only within one station.**
- Weekly structure: 2× OPC, 2–3× gym, 1 day rest or surf. No fixed weekdays.

## Working style

The user is a marketing manager, not a developer, and is using this project to
learn. Explain what a change does and why before making it. Prefer small,
reviewable diffs over large rewrites. He prefers direct, honest assessment over
encouragement — if an idea is wrong, say so.
