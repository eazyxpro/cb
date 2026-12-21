import type { BrokerAccount } from "./types";

/**
 * Transport contract for an MT5 bridge (REST/WebSocket gateway).
 * Implementations are added when live trading is enabled.
 */
export interface Mt5Connector {
  connect(account: BrokerAccount): Promise<boolean>;
  disconnect(accountId: string): Promise<void>;
  isConnected(accountId: string): boolean;
}

export class NoopMt5Connector implements Mt5Connector {
  async connect(): Promise<boolean> {
    return false;
  }
  async disconnect(): Promise<void> {}
  isConnected(): boolean {
    return false;
  }
}

export const mt5Connector: Mt5Connector = new NoopMt5Connector();
