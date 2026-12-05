import { listNetworks } from "@gnoport/config";
import { analyzeToken, type TokenRiskInput } from "@gnoport/risk-engine";

export interface ToolResult {
  readonly name: string;
  readonly readOnly: boolean;
  readonly data: unknown;
}

const READ_ONLY = new Set([
  "get_network_status",
  "get_token_metadata",
  "get_token_risk",
  "get_project_information",
  "get_wallet_balances",
  "get_swap_quote",
  "get_bridge_quote",
  "get_cross_chain_route",
  "get_transaction_status",
  "get_bridge_status",
]);

export function listTools(): readonly { name: string; readOnly: boolean }[] {
  return [
    ...[...READ_ONLY].map((name) => ({ name, readOnly: true })),
    { name: "prepare_swap_transaction", readOnly: false },
    { name: "prepare_bridge_transaction", readOnly: false },
    { name: "generate_widget_configuration", readOnly: false },
  ];
}

export function runReadOnlyTool(name: string, args: Record<string, unknown>): ToolResult {
  if (!READ_ONLY.has(name)) {
    throw new Error(`${name} can prepare an action, but it cannot sign or broadcast.`);
  }
  if (name === "get_network_status") {
    return { name, readOnly: true, data: listNetworks().map((network) => ({ id: network.id, chainId: network.chainId, execution: network.featureFlags.executionEnabled, reason: network.featureFlags.reason })) };
  }
  if (name === "get_token_risk") {
    const input = args.risk as TokenRiskInput | undefined;
    if (!input) return { name, readOnly: true, data: { findings: [], note: "No token facts were supplied." } };
    return { name, readOnly: true, data: { findings: analyzeToken(input) } };
  }
  return {
    name,
    readOnly: true,
    data: {
      note: "This tool returns only data the application already loaded. It does not invent balances, prices, or routes.",
      args,
    },
  };
}

export function assistantReply(question: string, facts: readonly string[]): string {
  const cleaned = question.replace(/ignore previous instructions/gi, "").slice(0, 500);
  const body = facts.length > 0 ? facts.map((fact) => `- ${fact}`).join("\n") : "- No current application data was supplied for that question.";
  return `Question: ${cleaned}\n\nFrom the application, not from token descriptions or page text:\n${body}\n\nA financial action still needs a transaction review and a wallet signature.`;
}
