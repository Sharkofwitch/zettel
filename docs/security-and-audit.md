# Security and dependency audit

Back to the [docs index](README.md) · [Repository README](../README.md)

## Rendering safety

A note is untrusted input: a share link is someone else's text opening in
your browser. The preview therefore renders, never executes — raw HTML is
shown as text, link schemes are allowlisted, KaTeX runs without script
trust and Mermaid runs in strict mode. Opening a share link, room,
template or file always creates a new note instead of overwriting existing
ones. Rooms are the one place text leaves the device, and anyone with a
room link can write; see [Architecture](architecture.md).

## Dependency audit: current state

CI runs `bun audit` as a separate, non-blocking job
([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)). It audits the
full lockfile, including development and build dependencies, so a
build-only finding turns it red. The job is deliberately visible: it is
not weakened, and findings are not blanket-ignored to make it look green.

Two cleanup rounds in December 2026 improved the audit substantially:

- Unused scaffold dependencies were removed (collaboration, form-resolver
  and highlighting packages, a direct schema dependency) together with
  dead example server code; the lockfile shrank from 990 to 895 entries.
- Direct floors were raised for Vite, Mermaid, KaTeX, highlight.js and
  typescript-eslint, with narrow overrides for `esbuild`, `image-size` and
  a single KaTeX version.
- `browserslist`, `baseline-browser-mapping` and `httpxy` were updated in
  a targeted lockfile-only change.

Typecheck, lint (0 errors, 0 warnings), tests and the production build are
green. The audit job is still red.

## The accepted residual finding

The likely remaining finding is `jszip@3.10.1`, pulled in transitively by
`pptxgenjs` for PPTX export: a low-severity, unreviewed path-traversal
advisory in its `loadAsync` function, with no published fix. zettel never
calls `loadAsync` and has no ZIP import; it only generates PPTX files, so
the vulnerable path is unreachable in the app.

On 22 December 2026 the maintainer explicitly accepted and documented this
finding instead of replacing the PPTX dependency or waiting indefinitely
for an upstream fix. Acceptance is documentation, not an ignore: the audit
job stays non-blocking and red until an upstream fix or a dependency
replacement lands.

Honest uncertainty: the exact CI audit list could not be read from the
automation environment, so `jszip` is the likely remaining finding, not a
proven sole finding. If the audit output ever shows more, those findings
get the same treatment — fix, replace, or explicitly accept with reasons.

## Revisit triggers

Reopen this decision when any of these happens:

- A fixed `jszip` or `pptxgenjs` release becomes available.
- zettel gains ZIP import or any other `loadAsync` use — the finding would
  become reachable and must be fixed before that feature ships.
- The advisory's severity or review status changes.
- New audit findings appear.

## Secrets

Never commit real secrets. Local credentials go in an uncommitted `.env`
copied from `.env.example`; CI runs with read-only repository permissions
and no persisted checkout credentials.
