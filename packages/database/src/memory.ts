import type { Member, RewardReceipt, Visit, CampaignRow } from "./growth.js";
import { createHash, randomBytes } from "node:crypto";

export type Role = "owner" | "admin" | "editor" | "analytics" | "developer";
export type Verification = "registered" | "contract_owner_verified" | "domain_owner_verified" | "independently_reviewed" | "unverified";

export interface Project {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  website: string;
  ownerAddress: string;
  chainId: string;
  visibility: "public" | "unlisted";
  verification: Verification;
  createdAt: string;
}

export interface WidgetConfig {
  autoRoute?: boolean;
  showBridge?: boolean;
  id: string;
  projectId: string;
  version: number;
  name: string;
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  theme: "dark" | "light";
  radius: number;
  inputToken: string;
  outputToken: string;
  slippageBps: number;
  origins: string[];
  mode: string;
  paused?: boolean;
  logo?: string;
  banner?: string;
  launcher?: "pill" | "outline" | "icon";
  placement?: "right" | "left";
  inputDecimals?: number;
  outputDecimals?: number;
  fee: number;
  wrapNative: boolean;
}

export interface BoundQuote {
  placement?: string;
  visit?: string;
  routing?: import("@velport/transaction-engine").SwapQuote["routing"];
  id: string;
  widgetId: string;
  projectId: string | null;
  chainId: string;
  inputToken: string;
  outputToken: string;
  fee: number;
  amountIn: string;
  expectedOutput: string;
  minimumOutput: string;
  route: string;
  slippageBps: number;
  expiresAt: number;
  parentOrigin: string;
  wrapNative: boolean;
  consumed: boolean;
  intentId: string | null;
  inputDecimals?: number;
  outputDecimals?: number;
  routerFee?: string;
  priceImpactBps?: number | null;
  widgetVersion?: number;
  referral?: string;
}

export interface MagicLink {
  id: string;
  code: string;
  projectId: string;
  mode: string;
  inputToken: string;
  outputToken: string;
  amount: string | null;
  referral: string;
  visits: number;
  widgetId?: string;
}

export interface IntentCall {
  pkgPath: string;
  func: string;
  args: string[];
  send: string;
}

export interface IntentExpectation {
  caller: string;
  calls: IntentCall[];
  deadlineUnix?: number;
  memo?: string;
}

export interface Notice {
  id: string;
  projectId: string;
  kind: string;
  body: string;
  at: string;
  delivered: boolean;
}

export interface Intent {
  id: string;
  projectId: string | null;
  chainId: string;
  hash: string | null;
  status: "prepared" | "awaiting_signature" | "submitted" | "included" | "confirmed" | "failed" | "unknown";
  kind: string;
  environment: "local" | "demo" | "testnet" | "mainnet";
  referral: string | null;
  counted: boolean;
  expectation: IntentExpectation | null;
}

export interface Session {
  id: string;
  address: string;
  chainId: string;
  expiresAt: number;
}

export interface Challenge {
  nonce: string;
  address: string;
  chainId: string;
  domain: string;
  expiresAt: number;
  used: boolean;
}

function id(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString("hex")}`;
}

export class MemoryStore {
  readonly projects = new Map<string, Project>();
  readonly members = new Map<string, Map<string, Role>>();
  readonly widgets = new Map<string, WidgetConfig>();
  readonly boundQuotes = new Map<string, BoundQuote>();
  readonly links = new Map<string, MagicLink>();
  readonly intents = new Map<string, Intent>();
  readonly sessions = new Map<string, Session>();
  readonly challenges = new Map<string, Challenge>();
  readonly events: { id: string; projectId: string; kind: string; at: string }[] = [];
  readonly apiKeys = new Map<string, { projectId: string; hash: string }>();
  readonly webhooks: { id: string; projectId: string; url: string }[] = [];
  private readonly participants = new Map<string, Member>();
  private readonly receipts = new Map<string, RewardReceipt>();
  private readonly visits = new Map<string, Visit & { opened: string }>();
  readonly notices: Notice[] = [];

  createProject(input: Omit<Project, "id" | "createdAt" | "verification"> & { verification?: Verification }): Project {
    if ([...this.projects.values()].some((project) => project.slug === input.slug)) {
      throw new Error("That project slug is already registered.");
    }
    const project: Project = {
      ...input,
      id: id("prj"),
      verification: input.verification ?? "unverified",
      createdAt: new Date().toISOString(),
    };
    this.projects.set(project.id, project);
    this.members.set(project.id, new Map([[input.ownerAddress, "owner"]]));
    return project;
  }

  role(projectId: string, address: string): Role | null {
    return this.members.get(projectId)?.get(address) ?? null;
  }

  assertRole(projectId: string, address: string, allowed: readonly Role[]): Role {
    const role = this.role(projectId, address);
    if (!role || !allowed.includes(role)) throw new Error("This account cannot perform that project action.");
    return role;
  }

  saveWidget(input: Omit<WidgetConfig, "id" | "version" | "fee" | "wrapNative"> & { id?: string; fee?: number; wrapNative?: boolean }): WidgetConfig {
    const existing = input.id ? this.widgets.get(input.id) : undefined;
    const widget: WidgetConfig = {
      ...input,
      fee: input.fee ?? existing?.fee ?? 3000,
      wrapNative: input.wrapNative ?? existing?.wrapNative ?? false,
      id: existing?.id ?? input.id ?? id("wgt"),
      version: (existing?.version ?? 0) + 1,
    };
    this.widgets.set(widget.id, widget);
    return widget;
  }

  saveBoundQuote(input: Omit<BoundQuote, "id" | "consumed" | "intentId">): BoundQuote {
    const quote: BoundQuote = { ...input, id: id("q"), consumed: false, intentId: null };
    this.boundQuotes.set(quote.id, quote);
    return quote;
  }

  getBoundQuote(id: string): BoundQuote | null {
    return this.boundQuotes.get(id) ?? null;
  }

  saveBoundQuoteRow(quote: BoundQuote): void {
    this.boundQuotes.set(quote.id, quote);
  }

  bindQuoteIntent(quoteId: string, input: Omit<Intent, "id" | "counted">): Intent | null {
    const quote = this.boundQuotes.get(quoteId);
    if (!quote || quote.consumed) return null;
    if (quote.intentId) return this.getIntent(quote.intentId);
    const intent = this.recordIntent(input);
    quote.intentId = intent.id;
    return intent;
  }

  consumeQuoteForIntent(intentId: string): void {
    for (const quote of this.boundQuotes.values()) {
      if (quote.intentId === intentId) quote.consumed = true;
    }
  }

  createLink(input: Omit<MagicLink, "id" | "code" | "visits">): MagicLink {
    const link: MagicLink = { ...input, id: id("lnk"), code: randomBytes(6).toString("hex"), visits: 0 };
    this.links.set(link.code, link);
    return link;
  }

  recordIntent(input: Omit<Intent, "id" | "counted">): Intent {
    if (input.hash) {
      const duplicate = this.intentByHash(input.chainId, input.hash);
      if (duplicate) return duplicate;
    }
    const intent: Intent = { ...input, id: id("int"), counted: false, expectation: input.expectation ?? null };
    this.intents.set(intent.id, intent);
    return intent;
  }

  intentByHash(chainId: string, hash: string): Intent | null {
    return [...this.intents.values()].find((item) => item.chainId === chainId && item.hash?.toLowerCase() === hash.toLowerCase()) ?? null;
  }

  hashAlreadyCounted(chainId: string, hash: string, exceptId: string): boolean {
    return [...this.intents.values()].some((item) => item.id !== exceptId && item.chainId === chainId && item.hash?.toLowerCase() === hash.toLowerCase() && item.counted);
  }

  addNotification(input: { projectId: string; kind: string; body: string }): Notice {
    const notice: Notice = { ...input, id: id("ntf"), at: new Date().toISOString(), delivered: false };
    this.notices.push(notice);
    return notice;
  }

  listNotifications(projectId?: string): Notice[] {
    return this.notices.filter((notice) => !projectId || notice.projectId === projectId);
  }

  listWebhooks(projectId: string): { id: string; projectId: string; url: string }[] {
    return this.webhooks.filter((hook) => hook.projectId === projectId);
  }

  markNotificationDelivered(id: string): void {
    const notice = this.notices.find((item) => item.id === id);
    if (notice) notice.delivered = true;
  }

  issueChallenge(input: Omit<Challenge, "nonce" | "used">): Challenge {
    const challenge: Challenge = { ...input, nonce: randomBytes(16).toString("hex"), used: false };
    this.challenges.set(challenge.nonce, challenge);
    return challenge;
  }

  consumeChallenge(nonce: string): Challenge {
    const challenge = this.challenges.get(nonce);
    if (!challenge || challenge.used || challenge.expiresAt <= Date.now()) {
      throw new Error("The sign-in challenge is expired or already used.");
    }
    challenge.used = true;
    return challenge;
  }

  openSession(input: Omit<Session, "id">): Session {
    const session: Session = { ...input, id: randomBytes(24).toString("hex") };
    this.sessions.set(session.id, session);
    return session;
  }

  getSession(sessionId: string): Session | null {
    const session = this.sessions.get(sessionId);
    return session && session.expiresAt > Date.now() ? session : null;
  }

  deleteSession(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  issueApiKey(projectId: string): { id: string; secret: string } {
    const secret = `vlp_${randomBytes(24).toString("hex")}`;
    const row = { projectId, hash: createHash("sha256").update(secret).digest("hex") };
    const keyId = id("key");
    this.apiKeys.set(keyId, row);
    return { id: keyId, secret };
  }

  listApiKeys(projectId: string): { id: string }[] {
    return [...this.apiKeys].filter(([, row]) => row.projectId === projectId).map(([id]) => ({ id }));
  }

  revokeApiKey(projectId: string, id: string): void {
    if (this.apiKeys.get(id)?.projectId === projectId) this.apiKeys.delete(id);
  }

  verifyApiKey(projectId: string, secret: string): boolean {
    const hash = createHash("sha256").update(secret).digest("hex");
    return [...this.apiKeys.values()].some((key) => key.projectId === projectId && key.hash === hash);
  }

  track(projectId: string, kind: string): void {
    this.events.push({ id: id("evt"), projectId, kind, at: new Date().toISOString() });
  }

  listPublicProjects({ allCheckouts = false } = {}) {
    return [...this.projects.values()].filter(project => project.visibility === "public").flatMap(project => {
      const active = this.listProjectWidgets(project.id).filter(item => !item.paused);
      const widgets = allCheckouts ? active : [active[0]];
      return widgets.map(widget => ({
        ...project, checkout: widget ? { id: widget.id, token: widget.outputToken } : null,
      }));
    });
  }

  listMemberProjects(address: string, chainId: string): Project[] {
    return [...this.projects.values()].filter((project) => project.chainId === chainId && this.role(project.id, address));
  }

  listMembers(projectId: string): { address: string; role: Role }[] {
    return [...(this.members.get(projectId) ?? [])].map(([address, role]) => ({ address, role }));
  }

  listProjectWidgets(projectId: string): WidgetConfig[] {
    return [...this.widgets.values()].filter((widget) => widget.projectId === projectId);
  }

  getLink(code: string): MagicLink | null {
    return this.links.get(code) ?? null;
  }

  listSubmittedIntents(limit: number): Intent[] {
    return [...this.intents.values()].filter((intent) => intent.status === "submitted" && intent.hash && intent.expectation).slice(0, limit);
  }

  submitIntent(intentId: string, hash: string): Intent | null {
    const intent = this.getIntent(intentId);
    if (!intent || (intent.hash && intent.hash.toLowerCase() !== hash)) return null;
    const existing = this.intentByHash(intent.chainId, hash);
    if (existing && existing.id !== intentId) return null;
    intent.hash = hash;
    if (intent.status !== "confirmed" && intent.status !== "failed") intent.status = "submitted";
    this.consumeQuoteForIntent(intentId);
    return intent;
  }

  joinRewards(address: string, code: string, invitation: string) {
    if (this.participants.has(address)) return "joined";
    if ([...this.participants.values()].some(m => m.code === code)) return "retry";
    const inviter = [...this.participants.values()].find(item => item.code === invitation)?.address;
    if (invitation && (!inviter || inviter === address)) return "invalid";
    this.participants.set(address, { address, code, inviter: inviter ?? null });
    return "created";
  }

  rewardSnapshot() {
    return { members: [...this.participants.values()], receipts: [...this.receipts.values()] };
  }

  openCheckout(input: Visit) {
    const id = JSON.stringify([input.widget, input.placement, input.visit]);
    if (!this.visits.has(id)) this.visits.set(id, { ...input, opened: new Date().toISOString() });
  }

  campaignRows(projectId: string): CampaignRow[] {
    const rows: CampaignRow[] = [...this.visits.values()].filter(v => this.getWidget(v.widget)?.projectId === projectId);
    for (const q of this.boundQuotes.values()) {
      if (q.projectId !== projectId || !q.placement || !q.visit) continue;
      const i = q.intentId && this.getIntent(q.intentId);
      const widget = q.widgetId.startsWith("link:") ? this.getLink(q.widgetId.slice(5))?.widgetId : q.widgetId;
      if (!widget) continue;
      rows.push({ widget, placement: q.placement, visit: q.visit, quoted: true, reviewed: !!i, submitted: !!(i && i.hash),
        buyer: i && i.status === "confirmed" && i.counted ? i.expectation?.caller : undefined,
        token: q.inputToken, amount: q.amountIn, decimals: q.inputDecimals });
    }
    return rows;
  }

  purchaseHistory(address: string) {
    return [...this.boundQuotes.values()].reverse().flatMap(q => {
      const i = q.intentId ? this.getIntent(q.intentId) : null;
      return i?.hash && i.chainId === "onyx-1" && i.expectation?.caller === address
        ? [{ quote: q.id, status: i.status, hash: i.hash, input: q.inputToken, amount: q.amountIn, decimals: q.inputDecimals, outputDecimals: q.outputDecimals, output: q.outputToken }] : [];
    }).slice(0, 50);
  }

  settleIntent(intent: Intent, noticeBody: string | null): Notice | null {
    const current = this.getIntent(intent.id);
    if (!current || current.status === "confirmed" || current.status === "failed") return null;
    this.saveIntent(intent);
    const caller = intent.expectation?.caller;
    const hash = intent.hash?.toLowerCase();
    if (caller && hash && this.participants.has(caller) && intent.status === "confirmed" &&
        intent.chainId === "onyx-1" && intent.environment === "testnet" &&
        ["trade", "link_purchase", "widget_purchase"].includes(intent.kind) &&
        !this.receipts.has(hash) && [...this.boundQuotes.values()].some(q => q.intentId === intent.id && q.consumed)) {
      this.receipts.set(hash, { address: caller, hash, at: new Date().toISOString() });
    }
    return noticeBody && intent.projectId
      ? this.addNotification({ projectId: intent.projectId, kind: "purchase_confirmed", body: noticeBody })
      : null;
  }

  findProject(idOrSlug: string): Project | null {
    return [...this.projects.values()].find((project) => project.id === idOrSlug || project.slug === idOrSlug) ?? null;
  }

  getProject(id: string): Project | null {
    return this.projects.get(id) ?? null;
  }

  getWidget(id: string): WidgetConfig | null {
    return this.widgets.get(id) ?? null;
  }

  listLinks(projectId: string): MagicLink[] {
    return [...this.links.values()].filter((link) => link.projectId === projectId);
  }

  removeMember(projectId: string, address: string) {
    this.members.get(projectId)?.delete(address);
  }

  visitLink(code: string): MagicLink | null {
    const link = this.links.get(code);
    if (!link) return null;
    link.visits += 1;
    return link;
  }

  projectAnalytics(projectId: string): { events: number; confirmedAttributed: number } {
    return {
      events: this.events.filter((event) => event.projectId === projectId).length,
      confirmedAttributed: [...this.intents.values()].filter((intent) => intent.projectId === projectId && intent.status === "confirmed" && intent.counted).length,
    };
  }

  getIntent(id: string): Intent | null {
    return this.intents.get(id) ?? null;
  }

  saveIntent(intent: Intent): void {
    this.intents.set(intent.id, intent);
  }

  getChallenge(nonce: string): Challenge | null {
    return this.challenges.get(nonce) ?? null;
  }

  addWebhook(projectId: string, url: string): { id: string; projectId: string; url: string } {
    const row = { id: `wh_${this.webhooks.length + 1}`, projectId, url };
    this.webhooks.push(row);
    return row;
  }

  grantRole(projectId: string, address: string, role: Role): void {
    const members = this.members.get(projectId);
    if (!members) throw new Error("Project not found.");
    members.set(address, role);
  }
}

export const store = new MemoryStore();
