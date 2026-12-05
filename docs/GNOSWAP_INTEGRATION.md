# GnoSwap integration

Adapter: `packages/gnoswap-adapter`.

Quote source for a single hop:

1. Order the token keys lexicographically to get the pool id.
2. Call `gno.land/r/gnoswap/pool.DrySwap` through `vm/qeval`.
3. Read the negative delta as gross output.
4. Subtract 15 bps with integer division.
5. Apply slippage, capped at 1000 bps, to produce `amountOutMin`.
6. If the simulation returns an error or a zero output, `executable` is false.

The prepared call is `/vm.m_call` to `gno.land/r/gnoswap/router.ExactInSingleSwapRoute` with the minimum output from that quote. Native ugnot is wrapped with `wugnot.Deposit` only when the user is swapping wrapped GNOT and has not already done so. The router itself is not asked to accept ugnot.

`CreatePool` and `position.Mint` stay separate. Launchpad project creation is admin or governance.

Fee tier 3000 for WUGNOT/GNS was observed on Onyx. Fee tier 500 for that pair was not. Other tiers are not assumed.
