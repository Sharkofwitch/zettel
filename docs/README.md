# zettel documentation

**zettel** is a calm Markdown studio in the browser: write a note like a
document, present the same note as slides, export it as print/PDF, HTML, a
slide deck or plain Markdown. Notes live on the device, there is no account,
and a share link carries the text itself.

- Live app: https://zettel.jsz1.me
- Product page: https://zettel.jsz1.me/product
- Repository overview: [../README.md](../README.md)

## Pages

- [Product and Learn](product-and-learn.md) — what the product page shows,
  how Learn Markdown works, the current state of the app controls, and the
  control-audit items that are still open.
- [Architecture](architecture.md) — routes, components, local storage,
  share links, rooms, images and rendering safety.
- [Development](development.md) — local setup, scripts, the CI gate, the
  lint-zero policy and how changes are validated.
- [Security and audit](security-and-audit.md) — the rendering-safety model,
  the dependency-audit state, and the one residual finding that is accepted
  and documented rather than ignored.

## Conventions used in these docs

- “The app” is the editor at `/`. “The product page” is `/product`. The
  product page shows and argues; trying things out belongs in the app.
- Display name is **zettel** everywhere. Storage keys (`zet.tel:*`) and the
  share/room link formats (`#s=`, `#room=`) deliberately keep their original
  spelling so existing notes and links keep working.
- Limitations are stated where they belong, not hidden. If a page says a
  check is still open, it is still open.
