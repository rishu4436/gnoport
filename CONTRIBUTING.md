# Contributing

Open a pull request against the default branch. Run `npm run typecheck`, `npm test`, and `npm run lint`.

Do not add guessed realm paths, token mints, or function signatures. Record the source URL, network, and the date you checked them in `docs/RESEARCH.md`.

Do not commit secrets. Use `.env.example` for new variables.

Financial amounts stay integer strings. A feature that cannot be verified on a network should fail closed and say why.
