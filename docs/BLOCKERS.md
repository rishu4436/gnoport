# Blockers

| Blocker | What is true | What resolves it |
| --- | --- | --- |
| Onyx faucet | Package paths are bound to `g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p`. That account has no testnet balance. The faucet at https://faucet.onyx.testnets.gno.land requires hCaptcha. | A person requests testnet funds for that address, then `addpkg` can be broadcast to `onyx-1`. |
| Adena extension | This environment has no Adena browser. CosmJS rejects forged proofs. A real `SignArbitrary` or `DoContract` result has not been accepted. | Open the VELPORT `/sign` page in a browser with Adena and approve or reject the review. Do not send a seed phrase. |
| External purchase | The widget locks tokens on the server and opens a VELPORT window. No second wallet has received a token. | After the faucet and Adena steps, repeat the founder and customer flow on two origins. |
| Local chain restart | Included transactions were queried successfully. Killing gnodev and starting it again returned `InvalidPkgPathError` for those packages. | Treat local execution as process-lifetime evidence. Public persistence is the Onyx deployment. |
| Onyx bridge | `hlgnot` is not on Onyx. No replacement bridge was deployed. | Keep bridge reads on gnoland-1. Do not spend mainnet funds without an explicit decision. |
| Jupiter | `lite-api.jup.ag` returned HTTP 400 `TOKEN_NOT_TRADABLE` for GNOT `8wNfCVebn4rB5WDLQNnzpnSiY9v9FrG14rLXzETMAxn3` and BUBBLE `CDrJ7eYvB5tsd82vxE3J6YnMyS3WoEtkQHeVXZyvw6a2`. | Leave the Solana swap step unavailable until a quote returns an output amount. |
| Public hosting | No Vercel, Railway, or Render token is configured for this project. | Connect an already authorized free project, or approve a host. Do not create a paid resource by default. |
| GnoSwap launchpad | `CreateProject` is administrator or governance only. | Do not call it from a founder wallet. Pool creation uses `CreatePool` and liquidity uses `position.Mint`. |
| GetDecimals | Not declared on the live wugnot or GNS realms. | Keep displaying base units for those tokens. |
