export type CBAccountStatus = "disconnected" | "connected" | "error";
export type CBEAStatus = "stopped" | "running" | "setup-required";
export type CBExecutionMode = "demo" | "live-disabled";

export interface CBRiskSettings {
  maxPositions: number | null;
  maxDailyLoss: number | null;
  killSwitchEnabled: boolean | null;
}

export interface CBAccountData {
  status: CBAccountStatus;
  currency: string;
  balance: number | null;
  equity: number | null;
  freeMargin: number | null;
  usedMargin: number | null;
  todayRealizedPL: number | null;
  todayUnrealizedPL: number | null;
  openPositionCount: number | null;
}

export interface CBUser {
  id: string;
  displayName: string;
  email: string;
}

export interface CBMemberSummary {
  id: string;
  displayName: string;
  email: string;
  accountStatus: CBAccountStatus;
  eaStatus: CBEAStatus;
}

export interface CBStrategySummary {
  id: string;
  name: string;
  status: string;
  updatedAt?: string | null;
}

export interface CBAdminSummary {
  members: CBMemberSummary[];
  strategies: CBStrategySummary[];
  memberCount: number | null;
  connectedAccountCount: number | null;
  strategyCount: number | null;
}

export interface CBMemberPageProps {
  user: CBUser;
  account: CBAccountData;
  eaStatus: CBEAStatus;
  executionMode: CBExecutionMode;
  risk: CBRiskSettings;
}
