import type { TradeRequest, TradeTicket } from "./types";

/** Placeholder executor: live order routing is intentionally disabled. */
export class TradeExecutor {
  readonly liveTradingEnabled = false;

  async execute(request: TradeRequest): Promise<TradeTicket> {
    return {
      ticket: `simulated-${Date.now()}`,
      request,
      openedAt: new Date().toISOString(),
      status: "REJECTED",
      reason: "Live trading is not enabled yet in Eazy X Capital.",
    };
  }

  async close(): Promise<void> {}
}

export const tradeExecutor = new TradeExecutor();
