# Test results

Recorded 2026-12-05 after the commands below.

| Command | Result |
| --- | --- |
| `npm test` | 21 passed, 4 files, after the Adena proof check was added. Includes live Onyx status, a WUGNOT to GNS DrySwap quote, a mainnet bridge fee read, and rejection of a forged sign-in proof. The API file takes about half a minute because it loads `@adena-wallet/sdk`. |
| `npm run typecheck` | Passed. |
| `npm run lint` | Passed. The ESLint config parses TypeScript and does not add extra rules yet. |
| `npm run build:web` | Passed. Next.js 15.5.29 production build. |

`npm install` reported 6 audit findings (2 moderate, 2 high, 2 critical). They were not auto-fixed. `esbuild` postinstall was blocked by the install-script policy. Vitest still ran.

Gno filetests were not executed. `go` and `gno` are not installed.

No browser session and no Adena extension were used. Page checks, if recorded later in this session, are HTTP responses only.

No Onyx package deployment and no signed swap were performed.
