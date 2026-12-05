# Test results

Recorded 2026-12-05 after the VELPORT pass.

| Command | Result |
| --- | --- |
| `npm test` | 23 passed, 5 files. Live Onyx quote, mainnet bridge fee read, forged sign-in rejection, and production store refusal. |
| `npm run typecheck` | Passed. |
| `npm run lint` | Passed with `typescript-eslint` recommended rules, `eqeqeq`, and a ban on `eval`. |
| `npm audit` | 0 vulnerabilities. |
| `npm run build:web` | Passed on Next.js 16.5.0 with `next build --webpack`. |

Gno filetests were not executed. `go` and `gno` are not installed.

No Adena extension and no browser click-through were used.

No Onyx package deployment and no signed swap were performed.
