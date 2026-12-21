import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText } from "ai";
import { clerkClient } from "@clerk/express";
import { Router, type IRouter, type Response } from "express";
import { z } from "zod";
import { getSignedInUserId, isCBAdmin } from "../lib/cb-auth";
import {
  blankAccount,
  executeExnessTestTrade,
  EXNESS_DNS_HOSTS,
  ExnessApiError,
  readExnessAccount,
  readExnessPositions,
  verifyExnessConnection,
  type CBExnessAccount,
  type ExnessCredentials,
} from "../lib/exness";
import {
  connectMt5Account,
  deleteMt5Account,
  MetaApiError,
  readMt5Account,
} from "../lib/metaapi";
import {
  decryptExnessCredentials,
  decryptMt5Connection,
  encryptExnessCredentials,
  encryptMt5Connection,
  type EncryptedExnessCredentials,
  type EncryptedPayload,
} from "../lib/credential-vault";

const router: IRouter = Router();
const exnessCredentialSchema = z.object({
  apiKeyId: z.string().trim().min(1).max(256),
  privateKey: z.string().trim().min(1).max(512),
  accountId: z.string().regex(/^[0-9]{1,20}$/),
  gatewayHost: z.string().url().max(512),
});

const mt5ConnectSchema = z.object({
  accountId: z.string().trim().regex(/^[0-9]{1,20}$/),
  password: z.string().min(1).max(128),
  server: z.string().trim().min(2).max(128),
});

type ClerkUserWithCBMetadata = {
  privateMetadata: Record<string, unknown> & {
    cbExnessEncrypted?: EncryptedExnessCredentials;
    cbMt5Encrypted?: EncryptedPayload;
  };
};

async function readMemberAccount(userId: string): Promise<CBExnessAccount> {
  const user = (await clerkClient.users.getUser(userId)) as unknown as ClerkUserWithCBMetadata;

  if (user.privateMetadata.cbMt5Encrypted) {
    const connection = decryptMt5Connection(userId, user.privateMetadata.cbMt5Encrypted);
    return readMt5Account(connection);
  }

  if (user.privateMetadata.cbExnessEncrypted) {
    const credentials = decryptExnessCredentials(userId, user.privateMetadata.cbExnessEncrypted);
    const account = await readExnessAccount(credentials);
    return { ...account, provider: "exness-api", server: credentials.gatewayHost };
  }

  // Allow verified admins to view workspace-level Exness secrets when no
  // per-member MT5 or Exness connection has been saved yet.
  const envApiKey = process.env.EXNESS_API_KEY?.trim();
  const envPrivateKey = process.env.EXNESS_PRIVATE_KEY?.trim();
  const envAccountId = process.env.EXNESS_ACCOUNT_ID?.trim();
  if (envApiKey && envPrivateKey && envAccountId && (await isCBAdmin(userId))) {
    const hosts = [EXNESS_DNS_HOSTS.main, EXNESS_DNS_HOSTS.alternative];
    let lastError: unknown = null;
    for (const gatewayHost of hosts) {
      try {
        const verified = await verifyExnessConnection({
          apiKeyId: envApiKey,
          privateKey: envPrivateKey,
          accountId: envAccountId,
          gatewayHost,
        });
        return {
          ...verified.account,
          provider: "exness-api",
          server: verified.credentials.gatewayHost,
        };
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError ?? new ExnessApiError("Could not reach Exness API host.");
  }

  throw new Error("No Exness account is connected.");
}

function sendExnessError(
  response: Response,
  error: unknown,
) {
  if (error instanceof MetaApiError) {
    response.status(error.status ?? 502).json({ error: error.message });
    return;
  }
  if (error instanceof ExnessApiError) {
    const status = error.status === 401 || error.status === 403 ? 422 : 502;
    response.status(status).json({
      error:
        error.status === 401 || error.status === 403
          ? "Exness rejected the key or this account is not eligible for API access."
          : error.message,
    });
    return;
  }
  response.status(502).json({ error: "CB could not verify the broker connection." });
}

async function resolveExnessCredentials(userId: string): Promise<ExnessCredentials | null> {
  const user = (await clerkClient.users.getUser(userId)) as unknown as ClerkUserWithCBMetadata;
  if (user.privateMetadata.cbExnessEncrypted) {
    return decryptExnessCredentials(userId, user.privateMetadata.cbExnessEncrypted);
  }

  const envApiKey = process.env.EXNESS_API_KEY?.trim();
  const envPrivateKey = process.env.EXNESS_PRIVATE_KEY?.trim();
  const envAccountId = process.env.EXNESS_ACCOUNT_ID?.trim();
  if (envApiKey && envPrivateKey && envAccountId && (await isCBAdmin(userId))) {
    const hosts = [EXNESS_DNS_HOSTS.main, EXNESS_DNS_HOSTS.alternative];
    for (const gatewayHost of hosts) {
      try {
        const verified = await verifyExnessConnection({
          apiKeyId: envApiKey,
          privateKey: envPrivateKey,
          accountId: envAccountId,
          gatewayHost,
        });
        return verified.credentials;
      } catch {
        // try next host
      }
    }
  }
  return null;
}

router.get("/cb/exness/positions", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to view positions." });

  try {
    const credentials = await resolveExnessCredentials(userId);
    if (!credentials) return response.json({ positions: [] });
    const positions = await readExnessPositions(credentials);
    return response.json({ positions });
  } catch (error) {
    return sendExnessError(response, error);
  }
});

router.post("/cb/exness/test-trade", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to run a test trade." });

  try {
    const credentials = await resolveExnessCredentials(userId);
    if (!credentials) {
      return response.status(404).json({ error: "Connect your Exness API account first." });
    }
    const instrument =
      request.body && typeof request.body.instrument === "string" && request.body.instrument.trim()
        ? request.body.instrument.trim()
        : "BTCUSDm";
    const result = await executeExnessTestTrade(credentials, instrument);
    return response.json(result);
  } catch (error) {
    return sendExnessError(response, error);
  }
});

router.get("/cb/exness/account", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to view this account." });

  try {
    return response.json(await readMemberAccount(userId));
  } catch (error) {
    if (error instanceof Error && error.message === "No Exness account is connected.") {
      return response.json(blankAccount());
    }
    return sendExnessError(response, error);
  }
});

router.post("/cb/mt5/connect", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in before connecting your MT5 account." });

  const input = mt5ConnectSchema.safeParse(request.body);
  if (!input.success) {
    return response.status(400).json({
      error: "Check your MT5 Account ID (digits only), password, and broker server name.",
    });
  }

  try {
    const user = (await clerkClient.users.getUser(userId)) as unknown as ClerkUserWithCBMetadata;
    const previousEncrypted = user.privateMetadata.cbMt5Encrypted;
    const { connection, account } = await connectMt5Account(input.data);
    const encrypted = encryptMt5Connection(userId, connection);

    await clerkClient.users.updateUserMetadata(userId, {
      privateMetadata: {
        ...user.privateMetadata,
        cbMt5Encrypted: encrypted,
      },
    });

    // Clean up any previous MetaApi cloud account for this member.
    if (previousEncrypted) {
      try {
        const previous = decryptMt5Connection(userId, previousEncrypted);
        if (previous.metaApiAccountId !== connection.metaApiAccountId) {
          await deleteMt5Account(previous.metaApiAccountId);
        }
      } catch {
        // Ignore cleanup errors for an already-removed account.
      }
    }

    return response.json(account);
  } catch (error) {
    return sendExnessError(response, error);
  }
});

router.post("/cb/exness/connect", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in before connecting Exness." });

  const input = exnessCredentialSchema.safeParse(request.body);
  if (!input.success) {
    return response.status(400).json({ error: "Check the Exness API key, account ID, and Gateway host." });
  }

  try {
    const { credentials, account } = await verifyExnessConnection(input.data);
    const user = (await clerkClient.users.getUser(userId)) as unknown as ClerkUserWithCBMetadata;
    const encrypted = encryptExnessCredentials(userId, credentials);
    await clerkClient.users.updateUserMetadata(userId, {
      privateMetadata: {
        ...user.privateMetadata,
        cbExnessEncrypted: encrypted,
      },
    });
    return response.json({ ...account, provider: "exness-api", server: credentials.gatewayHost });
  } catch (error) {
    return sendExnessError(response, error);
  }
});

router.delete("/cb/exness/disconnect", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to disconnect this account." });

  try {
    const user = (await clerkClient.users.getUser(userId)) as unknown as ClerkUserWithCBMetadata;
    if (user.privateMetadata.cbMt5Encrypted) {
      try {
        const existing = decryptMt5Connection(userId, user.privateMetadata.cbMt5Encrypted);
        await deleteMt5Account(existing.metaApiAccountId);
      } catch {
        // Proceed with removing stored metadata even if MetaApi account was already deleted.
      }
    }
    await clerkClient.users.updateUserMetadata(userId, {
      privateMetadata: { cbExnessEncrypted: null, cbMt5Encrypted: null },
    });
    return response.json({ connected: false });
  } catch {
    return response.status(500).json({ error: "CB could not remove the stored connection." });
  }
});

router.post("/cb/insight", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to request an account summary." });

  const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  if (!baseURL || !apiKey) {
    return response.status(503).json({ error: "CB account summaries are not configured." });
  }

  try {
    const account = await readMemberAccount(userId);
    const client = createOpenAICompatible({
      name: "replit-openai",
      baseURL,
      apiKey,
    });
    const result = await generateText({
      model: client("gpt-6.1-sol"),
      system:
        "You are CB, a clear account-status assistant. Explain only the supplied account facts in plain language. Do not give financial advice, predict returns, recommend trades, name strategies, or tell the user to buy or sell. State when a value is unavailable. Keep the answer under 100 words.",
      prompt: JSON.stringify({
        environment: account.isDemo === null ? "unknown" : account.isDemo ? "demo" : "live",
        accountType: account.accountType,
        currency: account.currency,
        balance: account.balance,
        equity: account.equity,
        usedMargin: account.usedMargin,
        openPositionCount: account.openPositionCount,
        snapshotAvailable: account.snapshotAvailable,
      }),
      maxOutputTokens: 250,
    });
    return response.json({ summary: result.text.trim() });
  } catch {
    return response.status(502).json({ error: "CB could not prepare the account summary." });
  }
});

router.get("/cb/admin", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to open the admin portal." });

  try {
    if (!(await isCBAdmin(userId))) {
      return response.status(403).json({ error: "This account does not have admin access." });
    }
    return response.json({
      members: [],
      strategies: [],
      memberCount: null,
      connectedAccountCount: null,
      strategyCount: null,
    });
  } catch {
    return response.status(503).json({ error: "Admin access could not be verified." });
  }
});

export default router;
