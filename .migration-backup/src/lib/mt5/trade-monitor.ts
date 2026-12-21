import type { TradeTicket } from "./types";

type Listener = (ticket: TradeTicket) => void;

/** Subscription surface for future live position tracking. */
export class TradeMonitor {
  private listeners = new Set<Listener>();

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(ticket: TradeTicket) {
    this.listeners.forEach((listener) => listener(ticket));
  }

  async openTickets(): Promise<TradeTicket[]> {
    return [];
  }
}

export const tradeMonitor = new TradeMonitor();
