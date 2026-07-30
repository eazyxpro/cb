/**
 * AWS Bedrock live calls (emergency provider).
 *
 * Signed with SigV4 using Web Crypto only, so it runs on Cloudflare Workers,
 * Render (Node) and Lovable without the AWS SDK.
 */
import type { ModelMessage } from "ai";

const encoder = new TextEncoder();

async function hmac(key: ArrayBuffer | Uint8Array, data: string) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(data));
}

function hex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Hex(value: string) {
  return hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

interface BedrockContentBlock {
  text?: string;
  image?: { format: string; source: { bytes: string } };
}

const IMAGE_FORMATS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpeg",
  "image/jpg": "jpeg",
  "image/gif": "gif",
  "image/webp": "webp",
};

function splitDataUrl(value: string) {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(value);
  if (!match) return { mediaType: "image/png", base64: value };
  return { mediaType: match[1], base64: match[2] };
}

/** Converts AI SDK messages into the Bedrock Converse message shape. */
export function toConverseMessages(messages: ModelMessage[]) {
  const converse: { role: "user" | "assistant"; content: BedrockContentBlock[] }[] = [];
  for (const message of messages) {
    if (message.role === "system") continue;
    const role = message.role === "assistant" ? "assistant" : "user";
    const raw = (message as { content?: unknown }).content;
    const blocks: BedrockContentBlock[] = [];

    if (typeof raw === "string") {
      if (raw.trim()) blocks.push({ text: raw });
    } else if (Array.isArray(raw)) {
      for (const part of raw) {
        if (!part || typeof part !== "object") continue;
        const value = part as Record<string, unknown>;
        if (value.type === "text" && typeof value.text === "string") {
          if (value.text.trim()) blocks.push({ text: value.text });
          continue;
        }
        const imageSource =
          value.type === "image"
            ? value.image
            : value.type === "file" && String(value.mediaType ?? "").startsWith("image/")
              ? value.data
              : null;
        if (typeof imageSource === "string") {
          const { mediaType, base64 } = splitDataUrl(imageSource);
          const declared = String(value.mediaType ?? mediaType);
          blocks.push({
            image: {
              format: IMAGE_FORMATS[declared] ?? IMAGE_FORMATS[mediaType] ?? "png",
              source: { bytes: base64 },
            },
          });
        }
      }
    }

    if (blocks.length) converse.push({ role, content: blocks });
  }
  return converse;
}

export interface BedrockCallOptions {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  region: string;
  modelId: string;
  system?: string;
  messages: ModelMessage[];
  temperature?: number;
  maxOutputTokens?: number;
}

export interface BedrockCallResult {
  text: string;
  usage: { inputTokens: number; outputTokens: number };
}

export async function callBedrockConverse(
  options: BedrockCallOptions,
): Promise<BedrockCallResult> {
  const host = `bedrock-runtime.${options.region}.amazonaws.com`;
  const path = `/model/${encodeURIComponent(options.modelId)}/converse`;
  const body = JSON.stringify({
    messages: toConverseMessages(options.messages),
    ...(options.system ? { system: [{ text: options.system }] } : {}),
    inferenceConfig: {
      ...(options.maxOutputTokens ? { maxTokens: options.maxOutputTokens } : { maxTokens: 4096 }),
      ...(typeof options.temperature === "number" ? { temperature: options.temperature } : {}),
    },
  });

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = await sha256Hex(body);

  const headers: Record<string, string> = {
    "content-type": "application/json",
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    ...(options.sessionToken ? { "x-amz-security-token": options.sessionToken } : {}),
  };
  const signedHeaderNames = Object.keys(headers).sort();
  const canonicalHeaders = signedHeaderNames.map((name) => `${name}:${headers[name]}\n`).join("");
  const signedHeaders = signedHeaderNames.join(";");

  const canonicalRequest = [
    "POST",
    path,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${options.region}/bedrock/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = await hmac(encoder.encode(`AWS4${options.secretAccessKey}`), dateStamp);
  const kRegion = await hmac(kDate, options.region);
  const kService = await hmac(kRegion, "bedrock");
  const kSigning = await hmac(kService, "aws4_request");
  const signature = hex(await hmac(kSigning, stringToSign));

  const authorization = `AWS4-HMAC-SHA256 Credential=${options.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(`https://${host}${path}`, {
    method: "POST",
    headers: { ...headers, authorization },
    body,
  });

  const raw = await response.text();
  if (!response.ok) {
    const error = new Error(
      `Bedrock ${response.status}: ${raw.slice(0, 400) || response.statusText}`,
    ) as Error & { statusCode?: number };
    error.statusCode = response.status;
    throw error;
  }

  const json = JSON.parse(raw) as {
    output?: { message?: { content?: { text?: string }[] } };
    usage?: { inputTokens?: number; outputTokens?: number };
  };
  const text = (json.output?.message?.content ?? [])
    .map((block) => block.text ?? "")
    .join("")
    .trim();
  if (!text) {
    const error = new Error("Bedrock returned an empty response.") as Error & {
      statusCode?: number;
    };
    error.statusCode = 502;
    throw error;
  }
  return {
    text,
    usage: {
      inputTokens: json.usage?.inputTokens ?? 0,
      outputTokens: json.usage?.outputTokens ?? 0,
    },
  };
}
