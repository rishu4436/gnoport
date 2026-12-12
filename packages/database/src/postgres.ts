import type { Member, RewardReceipt, Visit, CampaignRow } from "./growth.js";
import { randomBytes, createHash } from "node:crypto";
import pg from "pg";
import type { BoundQuote, Challenge, Intent, IntentExpectation, MagicLink, Notice, Project, Role, Session, Verification, WidgetConfig } from "./memory.js";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS velport_projects (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT '',
  website text NOT NULL DEFAULT '',
  owner_address text NOT NULL,
  chain_id text NOT NULL,
  visibility text NOT NULL,
  verification text NOT NULL,
  created_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS velport_members (
  project_id text NOT NULL,
  address text NOT NULL,
  role text NOT NULL,
  PRIMARY KEY (project_id, address)
);
CREATE TABLE IF NOT EXISTS velport_widgets (
  id text PRIMARY KEY,
  project_id text NOT NULL,
  version integer NOT NULL,
  config jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS velport_links (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  project_id text NOT NULL,
  mode text NOT NULL,
  input_token text NOT NULL,
  output_token text NOT NULL,
  amount text,
  referral text NOT NULL DEFAULT '',
  visits integer NOT NULL DEFAULT 0
);
ALTER TABLE velport_links ADD COLUMN IF NOT EXISTS widget_id text;
CREATE TABLE IF NOT EXISTS velport_intents (
  id text PRIMARY KEY,
  project_id text,
  chain_id text NOT NULL,
  hash text,
  status text NOT NULL,
  kind text NOT NULL,
  environment text NOT NULL,
  referral text,
  counted boolean NOT NULL DEFAULT false,
  expectation jsonb
);
ALTER TABLE velport_intents ADD COLUMN IF NOT EXISTS expectation jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS velport_intent_hash ON velport_intents (chain_id, hash) WHERE hash IS NOT NULL;
CREATE TABLE IF NOT EXISTS velport_events (
  id text PRIMARY KEY,
  project_id text NOT NULL,
  kind text NOT NULL,
  at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS velport_challenges (
  nonce text PRIMARY KEY,
  address text NOT NULL,
  chain_id text NOT NULL,
  domain text NOT NULL,
  expires_at bigint NOT NULL,
  used boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS velport_sessions (
  id text PRIMARY KEY,
  address text NOT NULL,
  chain_id text NOT NULL,
  expires_at bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS velport_webhooks (
  id text PRIMARY KEY,
  project_id text NOT NULL,
  url text NOT NULL
);
CREATE TABLE IF NOT EXISTS velport_notifications (
  id text PRIMARY KEY,
  project_id text NOT NULL,
  kind text NOT NULL,
  body text NOT NULL,
  at timestamptz NOT NULL,
  delivered boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS velport_api_keys (
  id text PRIMARY KEY,
  project_id text NOT NULL,
  hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS velport_bound_quotes (
  id text PRIMARY KEY,
  widget_id text NOT NULL,
  quote jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS velport_quote_intent_idx ON velport_bound_quotes ((quote->>'intentId'));
CREATE INDEX IF NOT EXISTS velport_quote_project_idx ON velport_bound_quotes ((quote->>'projectId'));
CREATE TABLE IF NOT EXISTS velport_reward_members (
  address text PRIMARY KEY,
  code text UNIQUE NOT NULL,
  inviter text REFERENCES velport_reward_members(address),
  CHECK (inviter <> address)
);
CREATE TABLE IF NOT EXISTS velport_reward_receipts (
  seq bigserial PRIMARY KEY,
  hash text UNIQUE NOT NULL,
  address text NOT NULL REFERENCES velport_reward_members(address),
  at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS velport_checkout_visits (
  widget text NOT NULL,
  placement text NOT NULL,
  visit text NOT NULL,
  opened timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(widget, placement, visit)
);
`;

function nid(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString("hex")}`;
}

export class PostgresStore {
  readonly kind = "postgres" as const;

  constructor(private readonly pool: pg.Pool) {}

  static async connect(connectionString: string): Promise<PostgresStore> {
    const pool = new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 3000, query_timeout: 10_000 });
    const store = new PostgresStore(pool);
    await pool.query(SCHEMA);
    return store;
  }

  async checkDatabase() {
    await this.pool.query("SELECT 1");
  }

  async listLinks(projectId: string): Promise<MagicLink[]> {
    const result = await this.pool.query("SELECT * FROM velport_links WHERE project_id = $1 ORDER BY id", [projectId]);
    return result.rows.map(rowToLink);
  }

  async removeMember(projectId: string, address: string) {
    await this.pool.query("DELETE FROM velport_members WHERE project_id = $1 AND address = $2 AND role <> 'owner'", [projectId, address]);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async listPublicProjects({ allCheckouts = false } = {}) {
    const result = await this.pool.query(`
      SELECT p.*, w.token, w.widget_id FROM velport_projects p
      ${allCheckouts ? "INNER" : "LEFT"} JOIN (
        SELECT ${allCheckouts ? "" : "DISTINCT ON (project_id)"} project_id, id AS widget_id, config->>'outputToken' AS token
        FROM velport_widgets WHERE COALESCE(config->>'paused', 'false') <> 'true'
        ORDER BY project_id, id
      ) w ON w.project_id = p.id
      WHERE p.visibility = 'public' ORDER BY p.created_at DESC, w.widget_id`);
    return result.rows.map(row => ({
      ...rowToProject(row),
      checkout: row.widget_id ? { id: String(row.widget_id), token: String(row.token) } : null,
    }));
  }

  async findProject(idOrSlug: string): Promise<Project | null> {
    const result = await this.pool.query("SELECT * FROM velport_projects WHERE id = $1 OR slug = $1 LIMIT 1", [idOrSlug]);
    return result.rows[0] ? rowToProject(result.rows[0]) : null;
  }

  async getProject(id: string): Promise<Project | null> {
    const result = await this.pool.query("SELECT * FROM velport_projects WHERE id = $1", [id]);
    return result.rows[0] ? rowToProject(result.rows[0]) : null;
  }

  async createProject(input: Omit<Project, "id" | "createdAt" | "verification"> & { verification?: Verification }): Promise<Project> {
    const project: Project = {
      ...input,
      id: nid("prj"),
      verification: input.verification ?? "unverified",
      createdAt: new Date().toISOString(),
    };
    try {
      await this.pool.query(
        `WITH project AS (
           INSERT INTO velport_projects (id, slug, name, description, category, website, owner_address, chain_id, visibility, verification, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id, owner_address
         )
         INSERT INTO velport_members (project_id, address, role) SELECT id, owner_address, 'owner' FROM project`,
        [project.id, project.slug, project.name, project.description, project.category, project.website, project.ownerAddress, project.chainId, project.visibility, project.verification, project.createdAt],
      );
    } catch (error) {
      if (isUnique(error)) throw new Error("That project slug is already registered.");
      throw error;
    }
    return project;
  }

  async assertRole(projectId: string, address: string, allowed: readonly Role[]): Promise<Role> {
    const result = await this.pool.query("SELECT role FROM velport_members WHERE project_id = $1 AND address = $2", [projectId, address]);
    const role = result.rows[0]?.role as Role | undefined;
    if (!role || !allowed.includes(role)) throw new Error("This account cannot perform that project action.");
    return role;
  }

  async grantRole(projectId: string, address: string, role: Role): Promise<void> {
    await this.pool.query(
      `INSERT INTO velport_members (project_id, address, role) VALUES ($1,$2,$3)
       ON CONFLICT (project_id, address) DO UPDATE SET role = EXCLUDED.role`,
      [projectId, address, role],
    );
  }

  async saveWidget(input: Omit<WidgetConfig, "id" | "version" | "fee" | "wrapNative"> & { id?: string; fee?: number; wrapNative?: boolean }): Promise<WidgetConfig> {
    const existing = input.id ? await this.getWidget(input.id) : null;
    const widget: WidgetConfig = {
      ...input,
      fee: input.fee ?? existing?.fee ?? 3000,
      wrapNative: input.wrapNative ?? existing?.wrapNative ?? false,
      id: existing?.id ?? input.id ?? nid("wgt"),
      version: (existing?.version ?? 0) + 1,
    };
    await this.pool.query(
      `INSERT INTO velport_widgets (id, project_id, version, config) VALUES ($1,$2,$3,$4)
       ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version, config = EXCLUDED.config`,
      [widget.id, widget.projectId, widget.version, widget],
    );
    return widget;
  }

  async getWidget(id: string): Promise<WidgetConfig | null> {
    const result = await this.pool.query("SELECT config FROM velport_widgets WHERE id = $1", [id]);
    const widget = result.rows[0]?.config as WidgetConfig | undefined;
    if (!widget) return null;
    return { ...widget, fee: widget.fee ?? 3000, wrapNative: widget.wrapNative ?? false, origins: widget.origins ?? [] };
  }

  async saveBoundQuote(input: Omit<BoundQuote, "id" | "consumed" | "intentId">): Promise<BoundQuote> {
    const quote: BoundQuote = { ...input, id: nid("q"), consumed: false, intentId: null };
    await this.pool.query("INSERT INTO velport_bound_quotes (id, widget_id, quote) VALUES ($1,$2,$3)", [quote.id, quote.widgetId, quote]);
    return quote;
  }

  async getBoundQuote(id: string): Promise<BoundQuote | null> {
    const result = await this.pool.query("SELECT quote FROM velport_bound_quotes WHERE id = $1", [id]);
    return (result.rows[0]?.quote as BoundQuote | undefined) ?? null;
  }

  async saveBoundQuoteRow(quote: BoundQuote): Promise<void> {
    await this.pool.query("UPDATE velport_bound_quotes SET quote = $2 WHERE id = $1", [quote.id, quote]);
  }

  async bindQuoteIntent(quoteId: string, input: Omit<Intent, "id" | "counted">): Promise<Intent | null> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const row = await client.query("SELECT quote FROM velport_bound_quotes WHERE id = $1 FOR UPDATE", [quoteId]);
      const quote = row.rows[0]?.quote as BoundQuote | undefined;
      let intent: Intent | null = null;
      if (quote && !quote.consumed) {
        if (quote.intentId) {
          const existing = await client.query("SELECT * FROM velport_intents WHERE id = $1", [quote.intentId]);
          intent = existing.rows[0] ? rowToIntent(existing.rows[0]) : null;
        } else {
          intent = { ...input, id: nid("int"), counted: false };
          await client.query(
            `INSERT INTO velport_intents (id, project_id, chain_id, hash, status, kind, environment, referral, expectation)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [intent.id, intent.projectId, intent.chainId, intent.hash, intent.status, intent.kind, intent.environment, intent.referral, intent.expectation],
          );
          await client.query("UPDATE velport_bound_quotes SET quote = jsonb_set(quote, '{intentId}', to_jsonb($2::text)) WHERE id = $1", [quoteId, intent.id]);
        }
      }
      await client.query("COMMIT");
      return intent;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async consumeQuoteForIntent(intentId: string): Promise<void> {
    await this.pool.query(
      `UPDATE velport_bound_quotes SET quote = jsonb_set(quote, '{consumed}', 'true'::jsonb) WHERE quote->>'intentId' = $1`,
      [intentId],
    );
  }

  async createLink(input: Omit<MagicLink, "id" | "code" | "visits">): Promise<MagicLink> {
    const link: MagicLink = { ...input, id: nid("lnk"), code: randomBytes(6).toString("hex"), visits: 0 };
    await this.pool.query(
      `INSERT INTO velport_links (id, code, project_id, mode, input_token, output_token, amount, referral, visits, widget_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9)`,
      [link.id, link.code, link.projectId, link.mode, link.inputToken, link.outputToken, link.amount, link.referral, link.widgetId ?? null],
    );
    return link;
  }

  async visitLink(code: string): Promise<MagicLink | null> {
    const result = await this.pool.query(
      `UPDATE velport_links SET visits = visits + 1 WHERE code = $1
       RETURNING *`,
      [code],
    );
    return result.rows[0] ? rowToLink(result.rows[0]) : null;
  }

  async getLink(code: string): Promise<MagicLink | null> {
    const result = await this.pool.query("SELECT * FROM velport_links WHERE code = $1", [code]);
    return result.rows[0] ? rowToLink(result.rows[0]) : null;
  }

  async listMemberProjects(address: string, chainId: string): Promise<Project[]> {
    const result = await this.pool.query(
      "SELECT p.* FROM velport_projects p JOIN velport_members m ON p.id = m.project_id WHERE m.address = $1 AND p.chain_id = $2 ORDER BY p.created_at DESC",
      [address, chainId],
    );
    return result.rows.map(rowToProject);
  }

  async listMembers(projectId: string): Promise<{ address: string; role: Role }[]> {
    const result = await this.pool.query("SELECT address, role FROM velport_members WHERE project_id = $1 ORDER BY role, address", [projectId]);
    return result.rows as { address: string; role: Role }[];
  }

  async listProjectWidgets(projectId: string): Promise<WidgetConfig[]> {
    const result = await this.pool.query("SELECT config FROM velport_widgets WHERE project_id = $1 ORDER BY id", [projectId]);
    return result.rows.map(({ config }) => ({ ...config, fee: config.fee ?? 3000, wrapNative: config.wrapNative ?? false, origins: config.origins ?? [] }));
  }

  async listSubmittedIntents(limit: number, after = ""): Promise<Intent[]> {
    const result = await this.pool.query(
      "SELECT * FROM velport_intents WHERE status = 'submitted' AND hash IS NOT NULL AND expectation IS NOT NULL AND id > $2 ORDER BY id LIMIT $1", [limit, after],
    );
    return result.rows.map(rowToIntent);
  }

  async submitIntent(intentId: string, hash: string): Promise<Intent | null> {
    try {
      const result = await this.pool.query(
        `WITH updated AS (
           UPDATE velport_intents i SET hash = $2,
             status = CASE WHEN status IN ('confirmed', 'failed') THEN status ELSE 'submitted' END
           WHERE id = $1 AND (hash IS NULL OR lower(hash) = $2)
             AND NOT EXISTS (SELECT 1 FROM velport_intents other WHERE other.id <> i.id AND other.chain_id = i.chain_id AND lower(other.hash) = $2)
           RETURNING *
         ), consumed AS (
           UPDATE velport_bound_quotes SET quote = jsonb_set(quote, '{consumed}', 'true'::jsonb)
           WHERE quote->>'intentId' IN (SELECT id FROM updated)
         )
         SELECT * FROM updated`,
        [intentId, hash],
      );
      return result.rows[0] ? rowToIntent(result.rows[0]) : null;
    } catch (error) {
      if (isUnique(error)) return null;
      throw error;
    }
  }

  async joinRewards(address: string, code: string, invitation: string) {
    // Invites can only point to an existing account. A wallet cannot replace its inviter.
    const { rows } = await this.pool.query(
      `WITH inviter AS (SELECT address FROM velport_reward_members WHERE code = $3 AND address <> $1),
       created AS (
         INSERT INTO velport_reward_members (address, code, inviter)
         SELECT $1, $2, (SELECT address FROM inviter) WHERE $3 = '' OR EXISTS (SELECT 1 FROM inviter)
         ON CONFLICT DO NOTHING RETURNING address
       )
       SELECT CASE WHEN EXISTS (SELECT 1 FROM created) THEN 'created'
         WHEN $3 <> '' AND NOT EXISTS (SELECT 1 FROM inviter) THEN 'invalid' ELSE 'joined' END AS result`,
      [address, code, invitation],
    );
    const result = rows[0].result as "created" | "joined" | "invalid";
    if (result === "joined") {
      const existing = await this.pool.query("SELECT 1 FROM velport_reward_members WHERE address=$1", [address]);
      if (!existing.rowCount) return "retry";
    }
    return result;
  }

  async rewardSnapshot() {
    const receipts = await this.pool.query<RewardReceipt>(
      "SELECT address, hash, at FROM velport_reward_receipts ORDER BY seq");
    const members = await this.pool.query<Member>("SELECT address, code, inviter FROM velport_reward_members");
    return { members: members.rows, receipts: receipts.rows.map(r => ({ ...r, at: new Date(r.at).toISOString() })) };
  }

  async openCheckout(input: Visit) {
    await this.pool.query("INSERT INTO velport_checkout_visits (widget,placement,visit) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
      [input.widget, input.placement, input.visit]);
  }

  async campaignRows(projectId: string): Promise<CampaignRow[]> {
    const visits = await this.pool.query(
      `SELECT v.* FROM velport_checkout_visits v JOIN velport_widgets w ON w.id=v.widget WHERE w.project_id=$1`, [projectId]);
    const quotes = await this.pool.query<CampaignRow>(
      `SELECT COALESCE(l.widget_id,b.widget_id) widget, quote->>'placement' placement, quote->>'visit' visit,
       true quoted, i.id IS NOT NULL reviewed, i.hash IS NOT NULL submitted,
       CASE WHEN i.status='confirmed' AND i.counted THEN i.expectation->>'caller' END buyer,
       quote->>'inputToken' token, quote->>'amountIn' amount, (quote->>'inputDecimals')::int decimals
       FROM velport_bound_quotes b LEFT JOIN velport_intents i ON i.id=quote->>'intentId'
       LEFT JOIN velport_links l ON b.widget_id='link:'||l.code AND l.project_id=$1
       WHERE quote->>'projectId'=$1 AND quote->>'placement' IS NOT NULL AND quote->>'visit' IS NOT NULL`, [projectId]);
    return [...visits.rows.map(row => ({ ...row, opened: row.opened.toISOString() })), ...quotes.rows];
  }

  async purchaseHistory(address: string) {
    const result = await this.pool.query(
      `SELECT b.id quote, i.status, i.hash, quote->>'inputToken' input, quote->>'amountIn' amount,
       (quote->>'inputDecimals')::int decimals, quote->>'outputToken' output,
       (quote->>'outputDecimals')::int "outputDecimals"
       FROM velport_bound_quotes b JOIN velport_intents i ON i.id=quote->>'intentId'
       WHERE i.chain_id='onyx-1' AND i.hash IS NOT NULL AND i.expectation->>'caller'=$1
       ORDER BY (quote->>'expiresAt')::bigint DESC LIMIT 50`, [address]);
    return result.rows;
  }

  async settleIntent(intent: Intent, noticeBody: string | null): Promise<Notice | null> {
    const result = await this.pool.query(
      `WITH updated AS (
         UPDATE velport_intents SET status = $2, counted = $3 WHERE id = $1 AND status NOT IN ('confirmed', 'failed')
         RETURNING *
       ), rewarded AS (
         INSERT INTO velport_reward_receipts (address,hash)
         SELECT m.address, lower(i.hash) FROM updated i
         JOIN velport_reward_members m ON m.address = i.expectation->>'caller'
         WHERE i.status='confirmed' AND i.hash IS NOT NULL AND i.environment='testnet'
           AND i.chain_id='onyx-1' AND i.kind IN ('widget_purchase','link_purchase','trade')
           AND EXISTS (SELECT 1 FROM velport_bound_quotes WHERE quote->>'intentId'=i.id AND quote->>'consumed'='true')
         ON CONFLICT (hash) DO NOTHING
       )
       INSERT INTO velport_notifications (id, project_id, kind, body, at)
       SELECT $4, project_id, 'purchase_confirmed', $5, now() FROM updated WHERE project_id IS NOT NULL AND $5::text IS NOT NULL
       RETURNING *`,
      [intent.id, intent.status, intent.counted, nid("ntf"), noticeBody],
    );
    return result.rows[0] ? rowToNotice(result.rows[0]) : null;
  }

  async track(projectId: string, kind: string): Promise<void> {
    await this.pool.query("INSERT INTO velport_events (id, project_id, kind, at) VALUES ($1,$2,$3,now())", [nid("evt"), projectId, kind]);
  }

  async projectAnalytics(projectId: string): Promise<{ events: number; confirmedAttributed: number }> {
    const events = await this.pool.query("SELECT count(*)::int AS n FROM velport_events WHERE project_id = $1", [projectId]);
    const confirmed = await this.pool.query(
      "SELECT count(*)::int AS n FROM velport_intents WHERE project_id = $1 AND status = 'confirmed' AND counted = true",
      [projectId],
    );
    return { events: events.rows[0]?.n ?? 0, confirmedAttributed: confirmed.rows[0]?.n ?? 0 };
  }

  async recordIntent(input: Omit<Intent, "id" | "counted">): Promise<Intent> {
    if (input.hash) {
      const existing = await this.intentByHash(input.chainId, input.hash);
      if (existing) return existing;
    }
    const intent: Intent = { ...input, id: nid("int"), counted: false, expectation: input.expectation ?? null };
    await this.pool.query(
      `INSERT INTO velport_intents (id, project_id, chain_id, hash, status, kind, environment, referral, counted, expectation)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,false,$9)`,
      [intent.id, intent.projectId, intent.chainId, intent.hash, intent.status, intent.kind, intent.environment, intent.referral, intent.expectation ? JSON.stringify(intent.expectation) : null],
    );
    return intent;
  }

  async intentByHash(chainId: string, hash: string): Promise<Intent | null> {
    const result = await this.pool.query("SELECT * FROM velport_intents WHERE chain_id = $1 AND lower(hash) = lower($2)", [chainId, hash]);
    return result.rows[0] ? rowToIntent(result.rows[0]) : null;
  }

  async hashAlreadyCounted(chainId: string, hash: string, exceptId: string): Promise<boolean> {
    const result = await this.pool.query(
      "SELECT 1 FROM velport_intents WHERE chain_id = $1 AND lower(hash) = lower($2) AND counted = true AND id <> $3 LIMIT 1",
      [chainId, hash, exceptId],
    );
    return Boolean(result.rows[0]);
  }

  async addNotification(input: { projectId: string; kind: string; body: string }): Promise<Notice> {
    const notice: Notice = { ...input, id: nid("ntf"), at: new Date().toISOString(), delivered: false };
    await this.pool.query(
      "INSERT INTO velport_notifications (id, project_id, kind, body, at, delivered) VALUES ($1,$2,$3,$4,$5,false)",
      [notice.id, notice.projectId, notice.kind, notice.body, notice.at],
    );
    return notice;
  }

  async listNotifications(projectId?: string): Promise<Notice[]> {
    const result = projectId
      ? await this.pool.query("SELECT * FROM velport_notifications WHERE project_id = $1 ORDER BY at DESC", [projectId])
      : await this.pool.query("SELECT * FROM velport_notifications ORDER BY at DESC");
    return result.rows.map(rowToNotice);
  }

  async listWebhooks(projectId: string): Promise<{ id: string; projectId: string; url: string }[]> {
    const result = await this.pool.query("SELECT * FROM velport_webhooks WHERE project_id = $1", [projectId]);
    return result.rows.map((row) => ({ id: String(row.id), projectId: String(row.project_id), url: String(row.url) }));
  }

  async markNotificationDelivered(id: string): Promise<void> {
    await this.pool.query("UPDATE velport_notifications SET delivered = true WHERE id = $1", [id]);
  }

  async getIntent(id: string): Promise<Intent | null> {
    const result = await this.pool.query("SELECT * FROM velport_intents WHERE id = $1", [id]);
    return result.rows[0] ? rowToIntent(result.rows[0]) : null;
  }

  async saveIntent(intent: Intent): Promise<void> {
    await this.pool.query(
      `UPDATE velport_intents SET hash = $2, status = $3, counted = $4 WHERE id = $1`,
      [intent.id, intent.hash, intent.status, intent.counted],
    );
  }

  async issueChallenge(input: Omit<Challenge, "nonce" | "used">): Promise<Challenge> {
    const challenge: Challenge = { ...input, nonce: randomBytes(16).toString("hex"), used: false };
    await this.pool.query(
      "INSERT INTO velport_challenges (nonce, address, chain_id, domain, expires_at, used) VALUES ($1,$2,$3,$4,$5,false)",
      [challenge.nonce, challenge.address, challenge.chainId, challenge.domain, challenge.expiresAt],
    );
    return challenge;
  }

  async getChallenge(nonce: string): Promise<Challenge | null> {
    const result = await this.pool.query("SELECT * FROM velport_challenges WHERE nonce = $1", [nonce]);
    const row = result.rows[0];
    if (!row) return null;
    return { nonce: row.nonce, address: row.address, chainId: row.chain_id, domain: row.domain, expiresAt: Number(row.expires_at), used: row.used };
  }

  async consumeChallenge(nonce: string): Promise<Challenge> {
    const result = await this.pool.query(
      "UPDATE velport_challenges SET used = true WHERE nonce = $1 AND used = false AND expires_at > $2 RETURNING *", [nonce, Date.now()],
    );
    const row = result.rows[0];
    if (!row) throw new Error("The sign-in challenge is expired or already used.");
    return { nonce: row.nonce, address: row.address, chainId: row.chain_id, domain: row.domain, expiresAt: Number(row.expires_at), used: true };
  }

  async openSession(input: Omit<Session, "id">): Promise<Session> {
    const session: Session = { ...input, id: randomBytes(24).toString("hex") };
    await this.pool.query("INSERT INTO velport_sessions (id, address, chain_id, expires_at) VALUES ($1,$2,$3,$4)", [session.id, session.address, session.chainId, session.expiresAt]);
    return session;
  }

  async getSession(id: string): Promise<Session | null> {
    const { rows } = await this.pool.query("SELECT * FROM velport_sessions WHERE id = $1 AND expires_at > $2", [id, Date.now()]);
    const row = rows[0];
    return row ? { id: row.id, address: row.address, chainId: row.chain_id, expiresAt: Number(row.expires_at) } : null;
  }

  async deleteSession(id: string): Promise<void> {
    await this.pool.query("DELETE FROM velport_sessions WHERE id = $1", [id]);
  }

  async addWebhook(projectId: string, url: string): Promise<{ id: string; projectId: string; url: string }> {
    const row = { id: nid("wh"), projectId, url };
    await this.pool.query("INSERT INTO velport_webhooks (id, project_id, url) VALUES ($1,$2,$3)", [row.id, projectId, url]);
    return row;
  }

  async listApiKeys(projectId: string): Promise<{ id: string }[]> {
    const result = await this.pool.query("SELECT id FROM velport_api_keys WHERE project_id = $1 ORDER BY id", [projectId]);
    return result.rows as { id: string }[];
  }

  async revokeApiKey(projectId: string, id: string): Promise<void> {
    await this.pool.query("DELETE FROM velport_api_keys WHERE project_id = $1 AND id = $2", [projectId, id]);
  }

  async verifyApiKey(projectId: string, secret: string): Promise<boolean> {
    const hash = createHash("sha256").update(secret).digest("hex");
    const result = await this.pool.query("SELECT 1 FROM velport_api_keys WHERE project_id = $1 AND lower(hash) = lower($2) LIMIT 1", [projectId, hash]);
    return Boolean(result.rows.length);
  }

  async issueApiKey(projectId: string): Promise<{ id: string; secret: string }> {
    const secret = `vlp_${randomBytes(24).toString("hex")}`;
    const keyId = nid("key");
    await this.pool.query("INSERT INTO velport_api_keys (id, project_id, hash) VALUES ($1,$2,$3)", [keyId, projectId, createHash("sha256").update(secret).digest("hex")]);
    return { id: keyId, secret };
  }
}

function rowToLink(row: Record<string, string | number | null>): MagicLink {
  return {
    id: String(row.id), code: String(row.code), projectId: String(row.project_id), mode: String(row.mode),
    inputToken: String(row.input_token), outputToken: String(row.output_token), amount: row.amount === null ? null : String(row.amount),
    referral: String(row.referral), visits: Number(row.visits), widgetId: row.widget_id === null ? undefined : String(row.widget_id),
  };
}

function cell(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  return value === undefined || value === null ? "" : String(value);
}

function rowToProject(row: Record<string, unknown>): Project {
  return {
    id: cell(row, "id"),
    slug: cell(row, "slug"),
    name: cell(row, "name"),
    description: cell(row, "description"),
    category: cell(row, "category"),
    website: cell(row, "website"),
    ownerAddress: cell(row, "owner_address"),
    chainId: cell(row, "chain_id"),
    visibility: cell(row, "visibility") as Project["visibility"],
    verification: cell(row, "verification") as Verification,
    createdAt: new Date(cell(row, "created_at")).toISOString(),
  };
}

function rowToIntent(row: Record<string, unknown>): Intent {
  const raw = row.expectation;
  const expectation = raw && typeof raw === "object" ? raw as IntentExpectation : typeof raw === "string" ? JSON.parse(raw) as IntentExpectation : null;
  return {
    id: String(row.id),
    projectId: (row.project_id as string | null) ?? null,
    chainId: String(row.chain_id),
    hash: (row.hash as string | null) ?? null,
    status: row.status as Intent["status"],
    kind: String(row.kind),
    environment: row.environment as Intent["environment"],
    referral: (row.referral as string | null) ?? null,
    counted: Boolean(row.counted),
    expectation,
  };
}

function rowToNotice(row: Record<string, unknown>): Notice {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    kind: String(row.kind),
    body: String(row.body),
    at: new Date(String(row.at)).toISOString(),
    delivered: Boolean(row.delivered),
  };
}

function isUnique(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505";
}
