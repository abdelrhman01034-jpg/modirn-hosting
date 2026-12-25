# BODI HOSTING — Brand & Logo Assets

All logo versions live in this folder and are served from `/brand/...`.

| File | Purpose |
| --- | --- |
| `logo-mark.svg` | Primary app/icon mark (rounded tile, metallic "B", cloud, server rack, red LEDs) |
| `logo-mark-transparent.svg` | Mark without the tile background, for placing on custom surfaces |
| `logo-mark-mono-white.svg` | Single-colour white mark for favicons, watermarks and print |
| `logo-full-dark-bg.svg` | Horizontal lockup for dark backgrounds (website, login, dashboard) |
| `logo-full.svg` | Alias of the dark-background lockup |
| `logo-full-light-bg.svg` | Horizontal lockup for light backgrounds |
| `favicon.svg` | Favicon copy of the mark |

`/favicon.svg` and `/logo.svg` at the site root are kept as aliases for browsers,
crawlers and tools that expect those conventional paths.

The animated in-app logo is rendered by `src/components/Logo.tsx` (`LogoMark`,
`Logo`, `LogoLoader`) using the same geometry and gradients as these files.
