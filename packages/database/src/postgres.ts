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
`;

function nid(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString("hex")}`;
}

export class PostgresStore {
  readonly kind = "postgres" as const;

  constructor(private readonly pool: pg.Pool) {}

  static async connect(connectionString: string): Promise<PostgresStore> {
    const pool = new pg.Pool({ connectionString, max: 10 });
    const store = new PostgresStore(pool);
    await pool.query(SCHEMA);
    return store;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async listPublicProjects(): Promise<Project[]> {
    const result = await this.pool.query("SELECT * FROM velport_projects WHERE visibility = 'public' ORDER BY created_at DESC");
    return result.rows.map(rowToProject);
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
        `INSERT INTO velport_projects (id, slug, name, description, category, website, owner_address, chain_id, visibility, verification, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [project.id, project.slug, project.name, project.description, project.category, project.website, project.ownerAddress, project.chainId, project.visibility, project.verification, project.createdAt],
      );
    } catch (error) {
      if (isUnique(error)) throw new Error("That project slug is already registered.");
      throw error;
    }
    await this.pool.query("INSERT INTO velport_members (project_id, address, role) VALUES ($1,$2,'owner')", [project.id, project.ownerAddress]);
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

  async consumeQuoteForIntent(intentId: string): Promise<void> {
    await this.pool.query(
      `UPDATE velport_bound_quotes SET quote = jsonb_set(quote, '{consumed}', 'true'::jsonb) WHERE quote->>'intentId' = $1`,
      [intentId],
    );
  }

  async createLink(input: Omit<MagicLink, "id" | "code" | "visits">): Promise<MagicLink> {
    const link: MagicLink = { ...input, id: nid("lnk"), code: randomBytes(6).toString("hex"), visits: 0 };
    await this.pool.query(
      `INSERT INTO velport_links (id, code, project_id, mode, input_token, output_token, amount, referral, visits)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0)`,
      [link.id, link.code, link.projectId, link.mode, link.inputToken, link.outputToken, link.amount, link.referral],
    );
    return link;
  }

  async visitLink(code: string): Promise<MagicLink | null> {
    const result = await this.pool.query(
      `UPDATE velport_links SET visits = visits + 1 WHERE code = $1
       RETURNING id, code, project_id, mode, input_token, output_token, amount, referral, visits`,
      [code],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      projectId: row.project_id,
      mode: row.mode,
      inputToken: row.input_token,
      outputToken: row.output_token,
      amount: row.amount,
      referral: row.referral,
      visits: row.visits,
    };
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
    const result = await this.pool.query("SELECT * FROM velport_intents WHERE chain_id = $1 AND hash = $2", [chainId, hash]);
    return result.rows[0] ? rowToIntent(result.rows[0]) : null;
  }

  async hashAlreadyCounted(chainId: string, hash: string, exceptId: string): Promise<boolean> {
    const result = await this.pool.query(
      "SELECT 1 FROM velport_intents WHERE chain_id = $1 AND hash = $2 AND counted = true AND id <> $3 LIMIT 1",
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
    const current = await this.getChallenge(nonce);
    if (!current || current.used || current.expiresAt <= Date.now()) throw new Error("The sign-in challenge is expired or already used.");
    await this.pool.query("UPDATE velport_challenges SET used = true WHERE nonce = $1", [nonce]);
    current.used = true;
    return current;
  }

  async openSession(input: Omit<Session, "id">): Promise<Session> {
    const session: Session = { ...input, id: randomBytes(24).toString("hex") };
    await this.pool.query("INSERT INTO velport_sessions (id, address, chain_id, expires_at) VALUES ($1,$2,$3,$4)", [session.id, session.address, session.chainId, session.expiresAt]);
    return session;
  }

  async addWebhook(projectId: string, url: string): Promise<{ id: string; projectId: string; url: string }> {
    const row = { id: nid("wh"), projectId, url };
    await this.pool.query("INSERT INTO velport_webhooks (id, project_id, url) VALUES ($1,$2,$3)", [row.id, projectId, url]);
    return row;
  }

  async issueApiKey(projectId: string): Promise<{ id: string; secret: string }> {
    const secret = `vlp_${randomBytes(24).toString("hex")}`;
    const keyId = nid("key");
    await this.pool.query("INSERT INTO velport_api_keys (id, project_id, hash) VALUES ($1,$2,$3)", [keyId, projectId, createHash("sha256").update(secret).digest("hex")]);
    return { id: keyId, secret };
  }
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
