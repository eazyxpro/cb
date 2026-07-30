import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

async function guardAdmin(request: Request) {
  const auth = await authenticate(request);
  await requireAdmin(auth);
  return auth;
}

import { runAi } from "@/lib/ai-providers.server";

async function extractTextFromFile(
  fileBuffer: ArrayBuffer,
  mime: string,
  filename: string,
): Promise<string> {
  const b64 = Buffer.from(fileBuffer).toString("base64");
  const dataUrl = `data:${mime};base64,${b64}`;

  const isImage = mime.startsWith("image/");
  const isPdf = mime === "application/pdf" || filename.toLowerCase().endsWith(".pdf");

  const prompt = isImage
    ? "Transcribe every visible text, annotation, arrow label, level label, chart marking, and rule from this trading strategy image. Be exhaustive. Preserve numbers, names, and structure. Return only the transcribed content."
    : "Extract the complete, exhaustive text content of this trading strategy document. Preserve rules, definitions, entry/exit criteria, examples, and any structured lists. Return only the extracted text, no commentary.";

  const contentParts: Array<Record<string, unknown>> = [{ type: "text", text: prompt }];
  if (isImage) {
    contentParts.push({ type: "image", image: dataUrl });
  } else if (isPdf) {
    contentParts.push({
      type: "file",
      data: dataUrl,
      mediaType: "application/pdf",
    });
  } else {
    // plain text/notes: decode
    return new TextDecoder().decode(fileBuffer);
  }

  const { text } = await runAi({
    purpose: "document_extraction",
    task: "document",
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    messages: [{ role: "user", content: contentParts as any }],
  });

  return text;
}

type ExtractedStrategy = {
  name: string;
  category: string;
  description: string;
  indicators: string[];
  entries: string[];
  exits: string[];
  confirmations: string[];
  riskManagement: string[];
  marketStructure: string[];
  psychology: string[];
  timeframes: string[];
};

function parseStrategyExtraction(value: string): ExtractedStrategy {
  const match = value.match(/\{[\s\S]*\}/);
  const fallback: ExtractedStrategy = {
    name: "Untitled Strategy",
    category: "",
    description: "",
    indicators: [],
    entries: [],
    exits: [],
    confirmations: [],
    riskManagement: [],
    marketStructure: [],
    psychology: [],
    timeframes: [],
  };
  if (!match) return fallback;
  try {
    const parsed = JSON.parse(match[0]) as Partial<ExtractedStrategy>;
    const list = (item: unknown) =>
      Array.isArray(item) ? item.filter((entry): entry is string => typeof entry === "string") : [];
    return {
      name:
        typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : fallback.name,
      category: typeof parsed.category === "string" ? parsed.category.trim() : "",
      description: typeof parsed.description === "string" ? parsed.description.trim() : "",
      indicators: list(parsed.indicators),
      entries: list(parsed.entries),
      exits: list(parsed.exits),
      confirmations: list(parsed.confirmations),
      riskManagement: list(parsed.riskManagement),
      marketStructure: list(parsed.marketStructure),
      psychology: list(parsed.psychology),
      timeframes: list(parsed.timeframes),
    };
  } catch {
    return fallback;
  }
}

async function extractStrategyForReview(
  file: File,
): Promise<{ text: string; extraction: ExtractedStrategy }> {
  const dataUrl = `data:${file.type || "application/pdf"};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`;
  const prompt =
    "Read this entire trading strategy PDF. Preserve every useful rule, definition, example, condition, and instruction in an exhaustive TRANSCRIPT section. Then provide a JSON object with exactly these keys: name, category, description, indicators, entries, exits, confirmations, riskManagement, marketStructure, psychology, timeframes. Each array contains concise strings. Do not invent rules. Return TRANSCRIPT followed by JSON.";
  const { text } = await runAi({
    purpose: "strategy_intake",
    task: "reasoning",


    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "file", data: dataUrl, mediaType: file.type || "application/pdf" },
        ] as any,
      },
    ],
  });
  return { text, extraction: parseStrategyExtraction(text) };
}

export const Route = createFileRoute("/api/documents")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await guardAdmin(request);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const url = new URL(request.url);
        const intakes = url.searchParams.get("intakes") === "1";
        if (intakes) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const db = supabaseAdmin as any;
          const { data, error } = await db
            .from("strategy_intakes")
            .select("*")
            .order("created_at", { ascending: false });
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ intakes: data ?? [] });
        }
        const strategyId = url.searchParams.get("strategyId");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        let q = supabaseAdmin
          .from("strategy_documents")
          .select("id, strategy_id, kind, title, mime, storage_path, created_at, extracted_text")
          .order("created_at", { ascending: false });
        if (strategyId) q = q.eq("strategy_id", strategyId);
        const { data, error } = await q;
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ documents: data });
      },
      POST: async ({ request }) => {
        try {
          await guardAdmin(request);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const form = await request.formData();
        if (form.get("intake") === "true") {
          const file = form.get("file");
          if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".pdf"))
            return new Response("A PDF strategy document is required", { status: 400 });
          if (file.size > 20 * 1024 * 1024)
            return new Response("Strategy PDFs must be 20 MB or smaller", { status: 413 });
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const db = supabaseAdmin as any;
          const storagePath = `intakes/${crypto.randomUUID()}.pdf`;
          const upload = await supabaseAdmin.storage
            .from("strategy-docs")
            .upload(storagePath, await file.arrayBuffer(), {
              contentType: file.type || "application/pdf",
              upsert: false,
            });
          if (upload.error) return new Response(upload.error.message, { status: 500 });
          try {
            const result = await extractStrategyForReview(file);
            const { data, error } = await db
              .from("strategy_intakes")
              .insert({
                title: result.extraction.name,
                filename: file.name,
                mime: file.type || "application/pdf",
                storage_path: storagePath,
                extracted_text: result.text,
                extraction_json: result.extraction,
              })
              .select()
              .single();
            if (error) throw error;
            return Response.json({ intake: data }, { status: 201 });
          } catch (error) {
            await supabaseAdmin.storage.from("strategy-docs").remove([storagePath]);
            return new Response(`Strategy extraction failed: ${(error as Error).message}`, {
              status: 502,
            });
          }
        }
        const strategyId = form.get("strategyId") as string;
        const kind = (form.get("kind") as string) || "pdf";
        const title = (form.get("title") as string) || "Untitled";
        const noteText = form.get("noteText") as string | null;
        const file = form.get("file") as File | null;
        if (!strategyId) return new Response("strategyId required", { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        let storagePath: string | null = null;
        let mime: string | null = null;
        let extracted = "";

        if (kind === "note" && noteText) {
          extracted = noteText;
          mime = "text/plain";
        } else if (file) {
          const buf = await file.arrayBuffer();
          mime = file.type || "application/octet-stream";
          const ext = file.name.split(".").pop() ?? "bin";
          storagePath = `${strategyId}/${crypto.randomUUID()}.${ext}`;
          const up = await supabaseAdmin.storage
            .from("strategy-docs")
            .upload(storagePath, buf, { contentType: mime, upsert: false });
          if (up.error) return new Response(up.error.message, { status: 500 });
          try {
            extracted = await extractTextFromFile(buf, mime, file.name);
          } catch (e) {
            console.error("extract failed", e);
            extracted = "";
          }
        } else {
          return new Response("file or noteText required", { status: 400 });
        }

        const { data, error } = await supabaseAdmin
          .from("strategy_documents")
          .insert({
            strategy_id: strategyId,
            kind,
            title,
            mime,
            storage_path: storagePath,
            extracted_text: extracted,
          })
          .select()
          .single();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ document: data });
      },
      PATCH: async ({ request }) => {
        // Re-analyze an existing document — re-download from storage and re-extract text.
        let auth;
        try {
          auth = await guardAdmin(request);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = (await request.json()) as {
          id: string;
          action?: string;
          name?: string;
          category?: string;
          description?: string;
          weight?: number;
        };
        if (body.action === "approve_intake") {
          if (!body.id || !body.name?.trim())
            return new Response("Strategy name is required", { status: 400 });
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const db = supabaseAdmin as any;
          const { data: intake, error: intakeError } = await db
            .from("strategy_intakes")
            .select("*")
            .eq("id", body.id)
            .eq("status", "pending")
            .maybeSingle();
          if (intakeError) return new Response(intakeError.message, { status: 500 });
          if (!intake) return new Response("Pending strategy intake not found", { status: 404 });
          const { data: strategy, error: strategyError } = await db
            .from("strategies")
            .insert({
              name: body.name.trim(),
              category: body.category?.trim() || null,
              description: body.description?.trim() || null,
              weight: Math.max(1, Math.min(10, Math.floor(Number(body.weight) || 1))),
              enabled: true,
            })
            .select()
            .single();
          if (strategyError) return new Response(strategyError.message, { status: 500 });
          const { error: documentError } = await db.from("strategy_documents").insert({
            strategy_id: strategy.id,
            kind: "pdf",
            title: intake.filename,
            mime: intake.mime,
            storage_path: intake.storage_path,
            extracted_text: intake.extracted_text,
          });
          if (documentError) {
            await db.from("strategies").delete().eq("id", strategy.id);
            return new Response(documentError.message, { status: 500 });
          }
          const { error: reviewError } = await db
            .from("strategy_intakes")
            .update({
              status: "approved",
              title: body.name.trim(),
              reviewed_at: new Date().toISOString(),
              reviewed_by: auth.userId,
            })
            .eq("id", intake.id);
          if (reviewError) return new Response(reviewError.message, { status: 500 });
          return Response.json({ strategy });
        }
        const { id } = body;
        if (!id) return new Response("id required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: doc, error: docErr } = await supabaseAdmin
          .from("strategy_documents")
          .select("id, title, kind, mime, storage_path")
          .eq("id", id)
          .single();
        if (docErr || !doc)
          return new Response(docErr?.message || "Document not found", { status: 404 });
        if (!doc.storage_path)
          return new Response("This document has no stored file to re-analyze (text note).", {
            status: 400,
          });
        const dl = await supabaseAdmin.storage.from("strategy-docs").download(doc.storage_path);
        if (dl.error || !dl.data)
          return new Response(dl.error?.message || "Download failed", { status: 500 });
        const buf = await dl.data.arrayBuffer();
        let extracted = "";
        try {
          extracted = await extractTextFromFile(
            buf,
            doc.mime ?? "application/octet-stream",
            doc.title,
          );
        } catch (e) {
          console.error("re-extract failed", e);
          return new Response("AI extraction failed. Try again shortly.", { status: 502 });
        }
        const { data: updated, error: upErr } = await supabaseAdmin
          .from("strategy_documents")
          .update({ extracted_text: extracted })
          .eq("id", id)
          .select()
          .single();
        if (upErr) return new Response(upErr.message, { status: 500 });
        return Response.json({ document: updated });
      },
      DELETE: async ({ request }) => {
        try {
          await guardAdmin(request);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = (await request.json()) as { id: string; action?: string };
        if (body.action === "reject_intake") {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const db = supabaseAdmin as any;
          const { data: intake, error: intakeError } = await db
            .from("strategy_intakes")
            .select("storage_path")
            .eq("id", body.id)
            .eq("status", "pending")
            .maybeSingle();
          if (intakeError) return new Response(intakeError.message, { status: 500 });
          if (!intake) return new Response("Pending strategy intake not found", { status: 404 });
          await supabaseAdmin.storage.from("strategy-docs").remove([intake.storage_path]);
          const { error } = await db.from("strategy_intakes").delete().eq("id", body.id);
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ ok: true });
        }
        const { id } = body;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: doc } = await supabaseAdmin
          .from("strategy_documents")
          .select("storage_path")
          .eq("id", id)
          .single();
        if (doc?.storage_path) {
          await supabaseAdmin.storage.from("strategy-docs").remove([doc.storage_path]);
        }
        const { error } = await supabaseAdmin.from("strategy_documents").delete().eq("id", id);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
