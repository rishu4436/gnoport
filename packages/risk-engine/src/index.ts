export type RiskStatus = "verified_observation" | "potential_risk" | "insufficient_data" | "unsupported" | "needs_review";

export interface RiskFinding {
  readonly code: string;
  readonly status: RiskStatus;
  readonly detail: string;
}

export interface TokenRiskInput {
  readonly sourceAvailable: boolean | null;
  readonly templateMatch: boolean | null;
  readonly mintAuthorityActive: boolean | null;
  readonly holderConcentrationBps: number | null;
  readonly liquidityBaseUnits: string | null;
  readonly priceImpactBps: number | null;
  readonly transferRestricted: boolean | null;
}

export function analyzeToken(input: TokenRiskInput): RiskFinding[] {
  const findings: RiskFinding[] = [];
  findings.push(
    input.sourceAvailable === true
      ? { code: "source", status: "verified_observation", detail: "Package source is readable on the realm browser." }
      : input.sourceAvailable === false
        ? { code: "source", status: "potential_risk", detail: "Package source was not readable." }
        : { code: "source", status: "insufficient_data", detail: "Source availability was not checked." },
  );
  if (input.templateMatch === true) {
    findings.push({ code: "template", status: "verified_observation", detail: "Source matches the GNOPORT GRC20 template hash supplied by the caller." });
  } else if (input.templateMatch === false) {
    findings.push({ code: "template", status: "needs_review", detail: "Source does not match the reviewed GNOPORT template. That is not itself evidence of fraud." });
  }
  if (input.mintAuthorityActive === true) {
    findings.push({ code: "mint", status: "potential_risk", detail: "A mint authority can increase supply. Read the cap and who holds the authority." });
  } else if (input.mintAuthorityActive === false) {
    findings.push({ code: "mint", status: "verified_observation", detail: "Minting is closed in the supplied metadata." });
  }
  if (input.holderConcentrationBps === null) {
    findings.push({ code: "holders", status: "insufficient_data", detail: "Holder concentration is not available from the current indexer." });
  } else if (input.holderConcentrationBps >= 5_000) {
    findings.push({ code: "holders", status: "potential_risk", detail: "One or a few addresses hold at least half of the known supply. Concentration is not proof of fraud." });
  }
  if (input.liquidityBaseUnits === "0") {
    findings.push({ code: "liquidity", status: "potential_risk", detail: "No liquidity was reported. A deployed token is not tradable without a pool route." });
  }
  if (input.priceImpactBps !== null && input.priceImpactBps >= 500) {
    findings.push({ code: "impact", status: "potential_risk", detail: "Price impact is at least 5 percent for this size." });
  }
  if (input.transferRestricted === null) {
    findings.push({ code: "transfer", status: "unsupported", detail: "Hidden transfer restrictions cannot be ruled out by this check." });
  }
  findings.push({
    code: "disclaimer",
    status: "needs_review",
    detail: "These checks do not mean a token is safe, and they do not mean a project is fraudulent.",
  });
  return findings;
}

export interface TradeWarning {
  readonly code: string;
  readonly detail: string;
}

export function tradeWarnings(input: {
  quoteExpired: boolean;
  priceImpactBps: number | null;
  slippageBps: number;
  tokenVerified: boolean;
  liquidityKnown: boolean;
  chainMatches: boolean;
  recipientValid: boolean;
}): TradeWarning[] {
  const warnings: TradeWarning[] = [];
  if (input.quoteExpired) warnings.push({ code: "stale_quote", detail: "The quote has expired." });
  if (input.priceImpactBps !== null && input.priceImpactBps >= 500) {
    warnings.push({ code: "price_impact", detail: "Price impact is high for this amount." });
  }
  if (!input.tokenVerified) warnings.push({ code: "token_identity", detail: "The token package identity is not verified." });
  if (!input.liquidityKnown) warnings.push({ code: "liquidity", detail: "Executable liquidity was not confirmed." });
  if (input.slippageBps > 300) warnings.push({ code: "slippage", detail: "Slippage tolerance is above 3 percent." });
  if (!input.chainMatches) warnings.push({ code: "chain", detail: "The wallet network does not match the quote." });
  if (!input.recipientValid) warnings.push({ code: "recipient", detail: "The destination address failed validation." });
  return warnings;
}
