# Test results

## December 12, 2026 · Onyx pilot

| Check | Result |
| --- | --- |
| npm run test:offline | 44 passed, including a real temporary Postgres instance, stale node rejection, partial fill rejection, widget settings and link binding |
| sh scripts/ci-gno.sh | 25 native tests passed with Gno v1.8.1, including two generated GRC20 variants |
| TypeScript, lint, API and Next.js production builds | Passed |
| npm audit | 0 reported vulnerabilities |
| npm run test:browser | Chromium on two loopback origins, saved images, launcher style and position, read-only draft pricing, SDK controls, popup handoff, stale response rejection, wallet review, transaction events, resume, fixed amount and widths from 320 to 1280 pixels passed with simulated quote, Adena and confirmation |
| npm test | 50 passed including six live RPC checks. Use NODE_USE_ENV_PROXY=1 in a proxied Node 24 workspace. |
| Railway | Public home, Widget Studio, hosted checkout, SDK and Postgres health returned 200. Signing pages disallow framing. The widget route permits framing. The earlier 503 cleared. The public Onyx status reported height 1805579 at 11:57 UTC. |

These checks leave the real Adena founder proof and wallet-signed purchase on a separate website unverified.

## Historical results from December 5, 2026

## Toolchain

| Tool | Version |
| --- | --- |
| gno, gnokey, gnodev | v1.8.1, built from tag v1.8.1 (commit `296f29ac3a70e2110bdc84c0975aa43625b31132`) with `GNOROOT=/home/rishu/gno-src` |
| Go | 1.26.11 linux/amd64 |
| Node tests | Vitest 5.1.2 |

The published linux prebuilt gno binary expects stdlibs at `/__w/gno/gno/gnovm/stdlibs`. CI checks out the source and runs `make install.gno` instead.

## Native gno test

`sh scripts/run-built-gno.sh` exited 0.

| Package | Result |
| --- | --- |
| portregistry | TestValidID, TestOwnerAndManager, TestStrangerCannotEdit, TestStrangerCannotAddManager, TestRejectsBadTokenPath, TestCallingRealmIsRecorded passed |
| vesting_math | TestCliffAndLinear, TestInvalidSchedule, TestVestingOverflow passed |
| distribution | TestDuplicateClaim passed, including a second caller, a nil allocation, and a negative amount |
| portcampaign | TestOwnerUpdatesCommitment, TestShortCommitment, TestStrangerCannotUpdate passed |
| portreceipts | TestRecordOnce, TestDuplicateReceipt, TestEmptyReceipt passed |
| sampletoken | TestMetadataAndSupply, TestUnauthorizedMint, TestInvalidTransfer, TestExcessTransfer, TestSupplyCap, TestSupplyOverflow passed |
| vpts | TestRegisteredSupply passed |

## Local gnodev

Chain id `dev`, RPC `127.0.0.1:26657`, signer `g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p`.

Deployments that were later found already present, with the included transaction records:

| Package | gnokey hash | Hex | Height | Storage | Total cost |
| --- | --- | --- | --- | --- | --- |
| `gno.land/r/g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p/portregistry` | `oTjA+0c1+dohU06tTkag43Ssq50JH4MB4TAvJlY/lNg=` | `a138c0fb4735f9da21534ead4e46a0e374acab9d091f8301e1302f26563f94d8` | 3 | 15332 bytes, 1533200ugnot | 2533200ugnot |
| `gno.land/r/g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p/portcampaign` | `ikhzNrn99ailjhd/43OeWsbzPe5I0JSryJS7CLAwGmA=` | `8a487336b9fdf5a8a58e177fe3739e5ac6f33dee48d094abc894bb08b0301a60` | 5 | 5337 bytes, 533700ugnot | 1533700ugnot |
| `gno.land/r/g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p/portreceipts` | `SMkslGG7m4w3/oXQhSluxtHV5wTBgIZh5GFCBZ26zuU=` | `48c92c9461bb9b8c37fe85d085296ec6d1d5e704c1808661e46142059dbacee5` | 7 | 4212 bytes, 421200ugnot | 1421200ugnot |
| `gno.land/p/g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p/vesting_math` | `IxcvOmXwPXAXkvAXLI9HA6z3FoSkyh+D0cInWy8WagM=` | `23172f3a65f03d701792f0172c8f4703acf71684a4ca1f83d1c2275b2f166a03` | 9 | 3729 bytes, 372900ugnot | 1372900ugnot |
| `gno.land/p/g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p/distribution` | `RkH2XkZkkaWQ0z/0og5upIJiGUIU+FBQLFGbnWXNWIo=` | `4641f65e466491a590d33ff4a20e6ea48262194214f850502c519b9d65cd588a` | 11 | 2607 bytes, 260700ugnot | 1260700ugnot |
| `gno.land/r/g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p/sampletoken` | `3NgKUYKwHEIbBow+zcV2DQR2zfUQO3YPyXIcueU51Sk=` | `dcd80a5182b01c421b068c3ecdc5760d0476cdf5103b760fc9721cb9e539d529` | 3 | 24485 bytes, 2448500ugnot | 3448500ugnot |

Calls queried after inclusion:

| Call | gnokey hash | Hex | Height | Result |
| --- | --- | --- | --- | --- |
| registry `Create("harbor","meta-v1")` | `Brpj89y/liQ2Br7zveXIshm3jq6Y2NdDYvHEcJVllnk=` | `06ba63f3dcbf96243606bef3bde5c8b219b78eae98d8d74362f1c47095659679` | 15 | `ProjectOwner` returned the signer |
| campaign `Create` | `tOvrHn70/BinaxVnwyPYrzERJolVIfM0S+Gg7ILhomA=` | `b4ebeb1e7ef4fc18a76b1567c323d8af311126895521f3344be1a0ec82e1a260` | 17 | Render showed the commitment |
| receipts `Record` | `1kZnorEuY54CFfZ+iLGb8ogcTBqahvtpGNajzpiP1LI=` | `d64667a2b12e639e0215f67e88b19bf2881c4c1a9a86fb6918d6a3ce988fd4b2` | 19 | Render showed signer, kind, and hash |
| sampletoken `Mint` of 25 | `DeOjKOH/HgiHtXb4SA2koWGR74rr7xpqftzh1GdN5X4=` | `0de3a328e1ff1e0887b576f8480da4a16191ef8aebef1a6a7edce1d4674de57e` | 21 | `TotalSupply` and `BalanceOf` were 1025. Symbol `VPTS` |

Init mint was 1000 and the later mint added 25. Account sequence after these calls was 10. Coins remaining were `99978704000ugnot`. The height column is the `HEIGHT` value gnokey printed for that successful broadcast. The queries above were made after the calls, on the same running node.

Restarting gnodev and querying the same paths returned `InvalidPkgPathError`. Local package state did not survive that restart.

These hashes are local chain `dev` hashes. They are not Onyx transactions and they have no public explorer page.

## PostgreSQL

`tests/postgres.integration.test.ts` passed on embedded PostgreSQL 17.5, port 54329. A second `PostgresStore.connect` after `close` still saw the first owner's project, widget version, link visit, and analytics event. A second owner could not take the owner role. An unlisted project stayed out of the public list. A duplicate slug was rejected.

Docker Desktop was not running. This was a new connection to the same cluster, not a production API process restart.

## Application tests

| Command | Result |
| --- | --- |
| `npm test` | 42 passed, 10 files |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed. The earlier GitHub run 47504064810 failed on an unused `mintMore` in the deploy page. That function is removed. |
| `npm audit` | 0 vulnerabilities |
| `npm run build:api` | Passed |
| `npm run build:web` | Passed. `/sign`, `/connect`, `/deploy`, and `/discover` are in the build |
| `sh scripts/ci-gno.sh` | Passed for registry, vesting, distribution, campaign, receipts, sampletoken, and vpts |

Live reads in that test run: Onyx chain id `onyx-1`, a WUGNOT/GNS 3000 router quote, mainnet bridge fee `5000000`, Onyx bridge package absent, a two-hop router simulation with a non-executable same-token result, and `GetDecimals` undeclared on wugnot and GNS.

Jupiter `https://lite-api.jup.ag/swap/v1/quote` returned HTTP 400 `TOKEN_NOT_TRADABLE` for USDC and SOL against both verified mints, in both directions.

## Onyx evidence re-read with these tests

The customer account at height 1639415 held 12000000 ugnot. After the gnokey swap at height 1639426 it held 10051700 ugnot. The indexed swap result is 200000 in and 196211 out. `GET /v1/markets/onyx-1/candles` returns that one candle and no fiat price.

No Adena `SignArbitrary` proof was submitted. No browser completed the embed purchase. The CLI swap is not that test.
