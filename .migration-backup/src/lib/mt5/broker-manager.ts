import type { BrokerAccount } from "./types";

/** Registry of broker accounts available for future MT5 automation. */
export class BrokerManager {
  private accounts = new Map<string, BrokerAccount>();

  register(account: BrokerAccount) {
    this.accounts.set(account.id, account);
    return account;
  }

  remove(id: string) {
    this.accounts.delete(id);
  }

  get(id: string) {
    return this.accounts.get(id) ?? null;
  }

  list(): BrokerAccount[] {
    return [...this.accounts.values()];
  }
}

export const brokerManager = new BrokerManager();
