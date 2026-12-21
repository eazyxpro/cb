export type OrderSide = "BUY" | "SELL";
export type OrderType = "MARKET" | "LIMIT" | "STOP";

export interface BrokerAccount {
  id: string;
  label: string;
  login: string;
  server: string;
  currency: string;
  leverage?: number;
  connected: boolean;
}

export interface TradeRequest {
  symbol: string;
  side: OrderSide;
  type: OrderType;
  volume: number;
  price?: number;
  stopLoss?: number;
  takeProfit?: number;
  comment?: string;
}

export interface TradeTicket {
  ticket: string;
  request: TradeRequest;
  openedAt: string;
  status: "PENDING" | "OPEN" | "CLOSED" | "REJECTED";
  profit?: number;
  reason?: string;
}
