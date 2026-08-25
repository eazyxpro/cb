import { useRef, useState } from "react";
import { ImagePlus, MessageCircle, Send, X } from "lucide-react";
import { authHeaders } from "@/components/AuthGate";

type Message = { role: "user" | "assistant"; text: string };

const supportEmail = "eazyxpro@support.com";

export function SupportAssistant() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chooseImages = async (files: FileList | null) => {
    if (!files) return;
    const selected = Array.from(files)
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, 3 - images.length);
    const dataUrls = await Promise.all(
      selected.map(
        (file) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error("Unable to read image."));
            reader.readAsDataURL(file);
          }),
      ),
    );
    setImages((current) => [...current, ...dataUrls]);
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const question = message.trim();
    if (!question || sending) return;
    setSending(true);
    setError(null);
    setMessages((current) => [...current, { role: "user", text: question }]);
    setMessage("");
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "content-type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ message: question, images }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(
          typeof payload === "string" ? payload : (payload?.error ?? (await response.text())),
        );
      setMessages((current) => [
        ...current,
        { role: "assistant", text: String(payload?.reply ?? "I could not prepare a response.") },
      ]);
      setImages([]);
    } catch (sendError) {
      setError((sendError as Error).message || "Unable to reach AI support right now.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="mt-5 rounded-lg border bg-surface/50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex gap-3">
          <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div>
            <h2 className="font-semibold">Support</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ask AI support about using Eazy X Capital, your account, billing, or troubleshooting.
              Strategy details stay private.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          {open ? "Hide AI support" : "Open AI support"}
        </button>
      </div>
      {open && (
        <div className="mt-5 border-t pt-5">
          <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
            {messages.length === 0 && (
              <p className="rounded-md border bg-background/60 p-3 text-sm text-muted-foreground">
                Describe what you need help with. You can attach up to three screenshots. For
                account-specific help, contact the support team directly.
              </p>
            )}
            {messages.map((item, index) => (
              <div
                key={`${item.role}-${index}`}
                className={`rounded-md border p-3 text-sm whitespace-pre-wrap ${item.role === "user" ? "ml-6 border-primary/40 bg-primary/10" : "mr-6 bg-background/60"}`}
              >
                {item.text}
              </div>
            ))}
          </div>
          {images.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {images.map((image, index) => (
                <div key={image} className="relative">
                  <img
                    src={image}
                    alt={`Support attachment ${index + 1}`}
                    className="h-16 w-16 rounded-md border object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setImages((current) =>
                        current.filter((_, imageIndex) => imageIndex !== index),
                      )
                    }
                    className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full border bg-background"
                    aria-label={`Remove attachment ${index + 1}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <form onSubmit={send} className="mt-4 flex items-end gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={images.length >= 3 || sending}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-md border text-muted-foreground hover:text-primary disabled:opacity-50"
              aria-label="Attach screenshots"
              title="Attach screenshots"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="hidden"
              onChange={(event) => {
                void chooseImages(event.target.files);
                event.currentTarget.value = "";
              }}
            />
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={2000}
              required
              rows={2}
              placeholder="Ask about using Eazy X Capital..."
              className="min-h-10 flex-1 resize-none rounded-md border bg-background px-3 py-2 text-sm"
            />
            <button
              disabled={sending || !message.trim()}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground disabled:opacity-50"
              aria-label="Send support question"
              title="Send"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
          {error && <p className="mt-3 text-xs text-destructive">{error}</p>}
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs">
            <a href={`mailto:${supportEmail}`} className="text-primary hover:underline">
              Email support
            </a>
            <a href={`mailto:${supportEmail}`} className="text-primary hover:underline">
              Support email
            </a>
            <a href={`mailto:${supportEmail}`} className="text-primary hover:underline">
              eazyxpro@support.com
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
