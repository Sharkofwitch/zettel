# Development

Back to the [docs index](README.md) · [Repository README](../README.md)

## Setup

Requirements come from `package.json`: Bun ≥ 1.4.4 (the package manager,
pinned as `bun@1.4.4`) and Node ≥ 22.12.0.

```bash
git clone https://github.com/Sharkofwitch/zettel.git
cd zettel
bun install
bun run dev
```

Supabase credentials are read from environment variables — copy
`.env.example` to a local, uncommitted `.env` and fill in your own values.
Never commit real secrets.

## Scripts

All scripts are defined in `package.json`:

| Command             | What it runs                        |
| ------------------- | ----------------------------------- |
| `bun run dev`       | Vite dev server                     |
| `bun run build`     | production build                    |
| `bun run build:dev` | development-mode build              |
| `bun run preview`   | preview the production build        |
| `bun run lint`      | `eslint .` — must stay 0/0 (below)  |
| `bun run format`    | Prettier over the repository        |
| `bun run typecheck` | `tsc --noEmit`                      |
| `bun run test`      | `bun test` (pure-logic smoke tests) |

## The CI gate

Every pull request, every push to `main` and manual runs execute
[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) with a frozen
lockfile install (`bun install --frozen-lockfile`), least-privilege
`contents: read` permissions and cancellation of superseded runs:

1. **Typecheck, lint & tests** — `bun run typecheck`, `bun run lint`,
   `bun run test` (16 smoke tests in `src/lib/core.test.ts`).
2. **Build** — production build plus a bundle-size report artifact.
3. **Dependency audit (non-blocking)** — `bun audit`, allowed to fail so a
   new advisory is visible without freezing unrelated work. Its current
   state and the accepted residual finding are documented in
   [Security and audit](security-and-audit.md); the job is not weakened or
   ignored to make it look green.

The same gate locally:

```bash
bun install --frozen-lockfile
bun run typecheck && bun run lint && bun run test && bun run build
```

## Lint-zero policy

Lint used to be a warning ratchet: legacy findings were warnings capped by
`--max-warnings 722`. That cap is gone. In December 2026 the count went
from 684 warnings to **0 errors and 0 warnings** — real types instead of
`any`, real empty-block handling, exhaustive-deps fixes, refresh-safe
module splits, and a full Prettier pass — and every rule in
`eslint.config.js`, including `prettier/prettier`, is an `error` again. The
lint script is plain `eslint .`.

Rules for keeping it there:

- No new `eslint-disable` suppressions to silence a finding; fix the code
  or, rarely, argue for a rule change in the pull request.
- Run `bun run format` before pushing; formatting is an error, not a
  warning.
- A red lint job means the change is not done, however small.

## Validation discipline

A green build is not a visual pass, and a screenshot sample is not a
finished verdict:

- Exercise every feature a change touches — typing in a long document,
  switching Write/Split/Read/Live, library, links, images, Learn starters,
  presentation, export — on desktop and at narrow portrait width.
- Product-page scenes must be clean in settled holds: no clipping, no
  covered text, one legible hero element per scene. See
  [Product and Learn](product-and-learn.md).
- State plainly what could not be exercised. Mobile rendering is only
  finally proven in a real phone browser, whose chrome shortens the
  viewport; say so instead of claiming it.
- Preserve compatibility: `zet.tel:*` storage keys, `#s=`/`#room=` links
  and the note model do not change without a migration.
- Changes land through a branch and pull request with a preview. Nothing
  merges to production without the maintainer's explicit word, and the
  live result is verified after a merge.
