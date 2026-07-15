import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

async function guardAdmin(request: Request) {
  const auth = await authenticate(request);
  await requireAdmin(auth);
}

import { createLovableGateway, CHAT_MODEL } from "@/lib/ai-gateway.server";

async function extractTextFromFile(
  fileBuffer: ArrayBuffer,
  mime: string,
  filename: string,
): Promise<string> {
  const gateway = createLovableGateway();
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

  const { text } = await generateText({
    model: gateway(CHAT_MODEL),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    messages: [{ role: "user", content: contentParts as any }],
  });
  return text;
}

export const Route = createFileRoute("/api/documents")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try { await guardAdmin(request); } catch (e) { return e instanceof Response ? e : new Response("err", { status: 500 }); }
        const url = new URL(request.url);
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
        try { await guardAdmin(request); } catch (e) { return e instanceof Response ? e : new Response("err", { status: 500 }); }
        const form = await request.formData();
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
        try { await guardAdmin(request); } catch (e) { return e instanceof Response ? e : new Response("err", { status: 500 }); }
        const { id } = (await request.json()) as { id: string };
        if (!id) return new Response("id required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: doc, error: docErr } = await supabaseAdmin
          .from("strategy_documents")
          .select("id, title, kind, mime, storage_path")
          .eq("id", id)
          .single();
        if (docErr || !doc) return new Response(docErr?.message || "Document not found", { status: 404 });
        if (!doc.storage_path) return new Response("This document has no stored file to re-analyze (text note).", { status: 400 });
        const dl = await supabaseAdmin.storage.from("strategy-docs").download(doc.storage_path);
        if (dl.error || !dl.data) return new Response(dl.error?.message || "Download failed", { status: 500 });
        const buf = await dl.data.arrayBuffer();
        let extracted = "";
        try {
          extracted = await extractTextFromFile(buf, doc.mime ?? "application/octet-stream", doc.title);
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
        try { await guardAdmin(request); } catch (e) { return e instanceof Response ? e : new Response("err", { status: 500 }); }
        const { id } = (await request.json()) as { id: string };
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
