-- Initial schema. Financial amounts use numeric, not floating point.
CREATE TABLE IF NOT EXISTS projects (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  owner_address text NOT NULL,
  chain_id text NOT NULL,
  visibility text NOT NULL,
  verification text NOT NULL
);
CREATE TABLE IF NOT EXISTS transaction_intents (
  id text PRIMARY KEY,
  chain_id text NOT NULL,
  hash text,
  status text NOT NULL,
  amount numeric
);
CREATE UNIQUE INDEX IF NOT EXISTS tx_chain_hash ON transaction_intents (chain_id, hash) WHERE hash IS NOT NULL;
