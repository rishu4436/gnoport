# Gnome Tavern deployment checklist

The December 11, 2026 organizer notice requires deployment on Gno.land mainnet for judging and prizes. The [event page](https://dorahacks.io/hackathon/gnome-tavern/detail) and organizer announcements take precedence.

| Deadline in UTC | India time | Milestone |
| --- | --- | --- |
| December 16 at 01:00 | December 16 at 06:30 | Pass GPAS and initial screening to qualify for the last GNOT distribution |
| December 16 at 13:00 | December 16 at 18:30 | Final batch expected by this time |
| December 18 at 01:00 | December 18 at 06:30 | Mainnet deployment and DoraHacks details saved |

## Identify the submitted build

Check My BUIDLs for the actual Onyx link and submitted version. Match its deploy transaction in [the deployment record](DEPLOYMENT.md). The original founder signer is `g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54`. The separate swap customer cannot replace the original deployer. Payments are per deployment address.

The proposed starting point for the project registry is [contracts/gno/registry](../contracts/gno/registry), with module `gno.land/r/g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54/portregistry`. Confirm that this is the submitted build before selecting a permanent package path. The registry handles public project commitments and permissions. VPTS is a demonstration token. Publishing the token alone does not establish the widget or a liquid pool.

## Verify without a private key

```sh
npm run check:mainnet -- registry
npm run check:mainnet -- vpts
```

The script reads the selected module, prints source fingerprints, checks both RPCs and compares each public implementation file. It accepts registry, vpts, campaign, receipts, distribution, vesting or sampletoken. A nonzero exit means verification is incomplete. An unavailable node is inconclusive. Account coins do not establish the origin of a payment. Check incoming transactions and the organizer's status. [Mainnet account query](https://rpc.gno.land/abci_query?path=%22auth/accounts/g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54%22) · [Onyx registry GPAS](https://gpas.onyx.testnets.gno.land/?path=gno.land/r/g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54/portregistry) · [Mainnet GPAS](https://gpas.gno.land/)

If the address received no first-batch payment, verify the testnet package and GPAS, improve the build and check whether a new submission is appropriate. Only the newest submission is judged. The organizer says later qualifiers must source their own GNOT after the final batch.

## Prepare and publish with the original wallet

1. Select the matching package directory and confirm the permanent module path, package name, public methods and dependencies. Review every file. Keep keys and recovery words in the original wallet.
2. Run native tests with Gno v1.8.1, its checkout in GNO_ROOT and the matching gno binary on PATH. After npm ci run `sh scripts/ci-gno.sh`. Verify dependencies on mainnet and simulate the exact package deployment to estimate gas and storage. A locked storage deposit is additional to the gas fee.
3. Follow the [official package deployment guide](https://docs.gno.land/builders/deploy-packages). Use chain `gnoland-1`, RPC `https://rpc.gno.land/` and the original signer. Review the transaction, permanent path and estimated cost before signing. The web pilot's /deploy screen targets Onyx.
4. Verify the successful transaction, signer and source, open the resulting page at [gnoweb](https://gno.land) and re-run the read-only check. Verify the submitted functionality there. Independent service deployment, GnoSwap liquidity, live wallet testing and bridge availability are separate checks.
5. In My BUIDLs → Gnome Tavern → Edit → Details, prepend the two lines below with verified values. Save and reopen before the deadline. The check prints candidate values only after a synchronized mainnet node returns matching implementation source.

```text
Mainnet deployment link: [gnoweb URL]
Mainnet realm or package path: [gno.land/r/yourname/project]
```

For clarification, use the organizer's #gnome-tavern-hackathon channel on [Discord](https://discord.gg/gnoland).
