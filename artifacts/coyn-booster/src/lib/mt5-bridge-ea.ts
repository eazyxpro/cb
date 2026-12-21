export function buildMt5BridgeMq5(params: {
  bridgeUrl: string;
  bridgeToken: string;
  activeSymbol: "XAUUSDm" | "BTCUSDm";
}): string {
  const safeUrl = params.bridgeUrl.replace(/"/g, "");
  const safeToken = params.bridgeToken.replace(/"/g, "");

  return `//+------------------------------------------------------------------+
//|                                                CB_MT5_Bridge.mq5 |
//|                     CB Free MT5 Bridge EA ($0/mo, no MetaApi)    |
//+------------------------------------------------------------------+
#property strict
#property description "Streams live MT5 account, positions, and history to CB over HTTPS and obeys Start/Stop Bot + Demo Test Trade."
#include <Trade\\Trade.mqh>

input string BridgeUrl    = "${safeUrl}";
input string BridgeToken  = "${safeToken}";
input int    SyncSeconds  = 3;
input string DefaultPair  = "${params.activeSymbol}";

CTrade g_trade;
bool   g_botRunning   = false;
string g_lastAck      = "";
string g_lastCmdRes   = "";

string EscapeJson(string s)
{
   StringReplace(s, "\\\\", "\\\\\\\\");
   StringReplace(s, "\\"", "\\\\\\"");
   return s;
}

string FormatIsoTime(datetime t)
{
   return TimeToString(t, TIME_DATE | TIME_SECONDS);
}

string BuildPositionsJson()
{
   string out = "[";
   int total = PositionsTotal();
   bool first = true;
   for(int i = 0; i < total; i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0) continue;
      if(!PositionSelectByTicket(ticket)) continue;

      string sym = PositionGetString(POSITION_SYMBOL);
      long ptype = PositionGetInteger(POSITION_TYPE);
      string side = (ptype == POSITION_TYPE_BUY) ? "BUY" : "SELL";
      double vol = PositionGetDouble(POSITION_VOLUME);
      double openP = PositionGetDouble(POSITION_PRICE_OPEN);
      double curP = PositionGetDouble(POSITION_PRICE_CURRENT);
      double sl = PositionGetDouble(POSITION_SL);
      double tp = PositionGetDouble(POSITION_TP);
      double profit = PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
      datetime openT = (datetime)PositionGetInteger(POSITION_TIME);

      if(!first) out += ",";
      first = false;
      out += "{";
      out += "\\"ticket\\":\\"" + IntegerToString((long)ticket) + "\\",";
      out += "\\"symbol\\":\\"" + EscapeJson(sym) + "\\",";
      out += "\\"type\\":\\"" + side + "\\",";
      out += "\\"volume\\":" + DoubleToString(vol, 2) + ",";
      out += "\\"openPrice\\":" + DoubleToString(openP, 5) + ",";
      out += "\\"currentPrice\\":" + DoubleToString(curP, 5) + ",";
      out += "\\"sl\\":" + (sl > 0 ? DoubleToString(sl, 5) : "null") + ",";
      out += "\\"tp\\":" + (tp > 0 ? DoubleToString(tp, 5) : "null") + ",";
      out += "\\"profit\\":" + DoubleToString(profit, 2) + ",";
      out += "\\"openTime\\":\\"" + FormatIsoTime(openT) + "\\"";
      out += "}";
   }
   out += "]";
   return out;
}

void BuildHistoryAndStats(string &historyJson, int &wins, int &losses, double &netClosed)
{
   wins = 0;
   losses = 0;
   netClosed = 0.0;
   historyJson = "[";

   if(!HistorySelect(0, TimeCurrent()))
   {
      historyJson = "[]";
      return;
   }

   int total = HistoryDealsTotal();
   int collected = 0;
   bool first = true;

   for(int i = total - 1; i >= 0; i--)
   {
      ulong dealTicket = HistoryDealGetTicket(i);
      if(dealTicket == 0) continue;

      long entry = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
      if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_OUT_BY) continue;

      long dealType = HistoryDealGetInteger(dealTicket, DEAL_TYPE);
      if(dealType != DEAL_TYPE_BUY && dealType != DEAL_TYPE_SELL) continue;

      double profit = HistoryDealGetDouble(dealTicket, DEAL_PROFIT)
                    + HistoryDealGetDouble(dealTicket, DEAL_SWAP)
                    + HistoryDealGetDouble(dealTicket, DEAL_COMMISSION);

      netClosed += profit;
      if(profit >= 0.0) wins++;
      else losses++;

      if(collected < 40)
      {
         string sym = HistoryDealGetString(dealTicket, DEAL_SYMBOL);
         double vol = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
         datetime closeT = (datetime)HistoryDealGetInteger(dealTicket, DEAL_TIME);
         // A closing SELL deal closed a BUY position, and vice versa
         string side = (dealType == DEAL_TYPE_SELL) ? "BUY" : "SELL";

         if(!first) historyJson += ",";
         first = false;
         historyJson += "{";
         historyJson += "\\"ticket\\":\\"" + IntegerToString((long)dealTicket) + "\\",";
         historyJson += "\\"symbol\\":\\"" + EscapeJson(sym) + "\\",";
         historyJson += "\\"type\\":\\"" + side + "\\",";
         historyJson += "\\"volume\\":" + DoubleToString(vol, 2) + ",";
         historyJson += "\\"profit\\":" + DoubleToString(profit, 2) + ",";
         historyJson += "\\"closeTime\\":\\"" + FormatIsoTime(closeT) + "\\"";
         historyJson += "}";
         collected++;
      }
   }
   historyJson += "]";
}

void ExecuteDemoTestTrade(string cmd, string sym)
{
   g_lastAck = cmd;
   if(AccountInfoInteger(ACCOUNT_TRADE_MODE) != ACCOUNT_TRADE_MODE_DEMO)
   {
      g_lastCmdRes = "Blocked: test trades are only allowed on MT5 Demo accounts.";
      return;
   }
   if(!SymbolSelect(sym, true))
   {
      g_lastCmdRes = "Symbol " + sym + " not found in Market Watch.";
      return;
   }

   double vol = SymbolInfoDouble(sym, SYMBOL_VOLUME_MIN);
   if(vol <= 0.0) vol = 0.01;

   g_trade.SetExpertMagicNumber(202612);
   g_trade.SetDeviationInPoints(50);

   if(!g_trade.Buy(vol, sym, 0.0, 0.0, 0.0, "CB Demo Test"))
   {
      g_lastCmdRes = "Open failed on " + sym + ": " + g_trade.ResultRetcodeDescription();
      return;
   }

   ulong orderTicket = g_trade.ResultOrder();
   Sleep(2000);

   bool closed = false;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong posTicket = PositionGetTicket(i);
      if(posTicket == 0 || !PositionSelectByTicket(posTicket)) continue;
      if(PositionGetString(POSITION_SYMBOL) == sym && PositionGetInteger(POSITION_MAGIC) == 202612)
      {
         closed = g_trade.PositionClose(posTicket);
         break;
      }
   }

   if(closed)
      g_lastCmdRes = "Demo test complete: opened & closed " + DoubleToString(vol, 2) + " " + sym + " (order #" + IntegerToString((long)orderTicket) + ").";
   else
      g_lastCmdRes = "Opened " + DoubleToString(vol, 2) + " " + sym + " (order #" + IntegerToString((long)orderTicket) + "), close retcode: " + g_trade.ResultRetcodeDescription();
}

void SendHeartbeat()
{
   string historyJson = "[]";
   int wins = 0;
   int losses = 0;
   double netClosed = 0.0;
   BuildHistoryAndStats(historyJson, wins, losses, netClosed);

   bool isDemo = (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO);
   string payload = "{";
   payload += "\\"accountNumber\\":\\"" + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)) + "\\",";
   payload += "\\"server\\":\\"" + EscapeJson(AccountInfoString(ACCOUNT_SERVER)) + "\\",";
   payload += "\\"isDemo\\":" + (isDemo ? "true" : "false") + ",";
   payload += "\\"currency\\":\\"" + EscapeJson(AccountInfoString(ACCOUNT_CURRENCY)) + "\\",";
   payload += "\\"balance\\":" + DoubleToString(AccountInfoDouble(ACCOUNT_BALANCE), 2) + ",";
   payload += "\\"equity\\":" + DoubleToString(AccountInfoDouble(ACCOUNT_EQUITY), 2) + ",";
   payload += "\\"freeMargin\\":" + DoubleToString(AccountInfoDouble(ACCOUNT_MARGIN_FREE), 2) + ",";
   payload += "\\"usedMargin\\":" + DoubleToString(AccountInfoDouble(ACCOUNT_MARGIN), 2) + ",";
   payload += "\\"floatingProfit\\":" + DoubleToString(AccountInfoDouble(ACCOUNT_PROFIT), 2) + ",";
   payload += "\\"positions\\":" + BuildPositionsJson() + ",";
   payload += "\\"history\\":" + historyJson + ",";
   payload += "\\"wins\\":" + IntegerToString(wins) + ",";
   payload += "\\"losses\\":" + IntegerToString(losses) + ",";
   payload += "\\"netClosedProfit\\":" + DoubleToString(netClosed, 2);
   if(StringLen(g_lastAck) > 0)
   {
      payload += ",\\"commandAck\\":\\"" + EscapeJson(g_lastAck) + "\\"";
      payload += ",\\"commandResult\\":\\"" + EscapeJson(g_lastCmdRes) + "\\"";
   }
   payload += "}";

   char postData[];
   int len = StringToCharArray(payload, postData, 0, WHOLE_ARRAY, CP_UTF8);
   if(len > 0) ArrayResize(postData, len - 1);

   char result[];
   string resultHeaders;
   string headers = "Content-Type: application/json\\r\\nX-CB-Bridge-Token: " + BridgeToken + "\\r\\n";

   ResetLastError();
   int status = WebRequest("POST", BridgeUrl, headers, 5000, postData, result, resultHeaders);
   if(status == 200)
   {
      g_lastAck = "";
      g_lastCmdRes = "";
      string resp = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);
      g_botRunning = (StringFind(resp, "\\"botRunning\\":true") >= 0);

      if(StringFind(resp, "\\"pendingCommand\\":\\"TEST_TRADE_BTCUSDM\\"") >= 0)
      {
         ExecuteDemoTestTrade("TEST_TRADE_BTCUSDM", "BTCUSDm");
      }
      else if(StringFind(resp, "\\"pendingCommand\\":\\"TEST_TRADE_XAUUSDM\\"") >= 0)
      {
         ExecuteDemoTestTrade("TEST_TRADE_XAUUSDM", "XAUUSDm");
      }

      Comment("CB Free MT5 Bridge: CONNECTED\\nBot Status: " + (g_botRunning ? "RUNNING" : "STOPPED") +
              "\\nAccount: " + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)) +
              " (" + AccountInfoString(ACCOUNT_SERVER) + ")");
   }
   else
   {
      int err = GetLastError();
      Comment("CB Free MT5 Bridge: WAITING (HTTP " + IntegerToString(status) + ", Err " + IntegerToString(err) + ")\\n" +
              "Add your CB URL in Tools -> Options -> Expert Advisors -> Allow WebRequest.");
   }
}

int OnInit()
{
   EventSetTimer(MathMax(2, SyncSeconds));
   SendHeartbeat();
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   Comment("");
}

void OnTimer()
{
   SendHeartbeat();
}
//+------------------------------------------------------------------+
`;
}
