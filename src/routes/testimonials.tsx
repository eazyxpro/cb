import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { authHeaders } from "@/components/AuthGate";
import { Star, ThumbsUp, ShieldCheck, ImagePlus, X } from "lucide-react";

export const Route = createFileRoute("/testimonials")({
  head: () => ({ meta: [{ title: "Reviews — Eazy X Capital" }] }),
  component: TestimonialsPage,
});

type Testimonial = {
  id: string;
  display_name: string | null;
  plan_label: string;
  comment: string | null;
  image_urls: string[];
  verified: boolean;
  reaction_count: number;
  reacted_by_me: boolean;
  created_at: string;
};

const MAX_IMAGES = 3;

function TestimonialsPage() {
  const [items, setItems] = useState<Testimonial[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const auth = await authHeaders();
    const res = await fetch("/api/testimonials", { headers: auth });
    if (res.ok) {
      const data = await res.json();
      setItems(data.testimonials ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const react = async (id: string) => {
    const auth = await authHeaders();
    if (!auth.Authorization) return; // anonymous visitor — reaction requires an account
    const res = await fetch("/api/testimonial-reactions", {
      method: "POST",
      headers: { "content-type": "application/json", ...auth },
      body: JSON.stringify({ testimonial_id: id }),
    });
    if (res.ok) void load();
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">What traders are saying</h1>
          <p className="mt-2 text-sm text-muted-foreground">Real feedback from Eazy X Capital users.</p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          {showForm ? "Close" : "Leave a review"}
        </button>
      </div>

      {showForm && (
        <ReviewForm
          onSubmitted={() => {
            setShowForm(false);
            void load();
          }}
        />
      )}

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {loading && <p className="text-sm text-muted-foreground">Loading reviews…</p>}
        {!loading && items.length === 0 && (
          <p className="text-sm text-muted-foreground">No reviews yet — be the first.</p>
        )}
        {items.map((t) => (
          <div key={t.id} className="glass rounded-xl p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm">{t.display_name || "Eazy X Capital user"}</span>
                {t.verified && (
                  <span className="flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                    <ShieldCheck className="h-3 w-3" /> Verified Customer
                  </span>
                )}
              </div>
              <div className="flex text-primary">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-3.5 w-3.5 fill-current" />
                ))}
              </div>
            </div>
            {t.comment && <p className="mt-3 text-sm text-muted-foreground">{t.comment}</p>}
            {t.image_urls.length > 0 && (
              <div className="mt-3 flex gap-2">
                {t.image_urls.slice(0, 3).map((url, i) => (
                  <img
                    key={i}
                    src={url}
                    alt="Scan result screenshot"
                    className="h-16 w-16 rounded-md object-cover"
                  />
                ))}
              </div>
            )}
            <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
              <span>{t.verified ? t.plan_label : "Free Trial User"}</span>
              <button
                onClick={() => react(t.id)}
                className={`flex items-center gap-1 rounded-full border px-2.5 py-1 ${t.reacted_by_me ? "border-primary/50 bg-primary/10 text-primary" : "hover:bg-accent"}`}
              >
                <ThumbsUp className="h-3 w-3" /> {t.reaction_count}
              </button>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

function ReviewForm({ onSubmitted }: { onSubmitted: () => void }) {
  const [displayName, setDisplayName] = useState("");
  const [comment, setComment] = useState("");
  const [email, setEmail] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFile = (files: FileList | null) => {
    if (!files) return;
    Array.from(files)
      .slice(0, MAX_IMAGES - images.length)
      .forEach((file) => {
        if (file.size > 5 * 1024 * 1024) {
          setError("Each screenshot must be under 5MB.");
          return;
        }
        if (!file.type.startsWith("image/")) {
          setError("Only image files are allowed.");
          return;
        }
        const reader = new FileReader();
        reader.onload = () =>
          setImages((prev) => [...prev, reader.result as string].slice(0, MAX_IMAGES));
        reader.readAsDataURL(file);
      });
  };

  const submit = async () => {
    setError(null);
    if (images.length === 0) {
      setError("Attach at least one screenshot (e.g. your scan result).");
      return;
    }
    setBusy(true);
    const auth = await authHeaders();
    try {
      const res = await fetch("/api/testimonials", {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ display_name: displayName, comment, email, images }),
      });
      if (!res.ok) {
        setError(await res.text());
        setBusy(false);
        return;
      }
      onSubmitted();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="glass mt-6 rounded-xl p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Your name (optional)"
          maxLength={40}
          className="rounded-md border bg-background px-3 py-2 text-sm"
        />
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email (only if not signed in)"
          maxLength={160}
          className="rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Tell other traders about your experience…"
        maxLength={500}
        rows={4}
        className="mt-3 w-full rounded-md border bg-background px-3 py-2 text-sm"
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {images.map((src, i) => (
          <div key={i} className="relative">
            <img
              src={src}
              alt="Attached screenshot"
              className="h-16 w-16 rounded-md object-cover"
            />
            <button
              onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
              className="absolute -right-1.5 -top-1.5 rounded-full bg-destructive p-0.5 text-destructive-foreground"
              aria-label="Remove screenshot"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
        {images.length < MAX_IMAGES && (
          <label className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-md border border-dashed text-muted-foreground hover:border-primary hover:text-primary">
            <ImagePlus className="h-5 w-5" />
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => onFile(e.target.files)}
            />
          </label>
        )}
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Up to {MAX_IMAGES} screenshots, e.g. your scan result. At least one required.
      </p>
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
      <button
        onClick={submit}
        disabled={busy}
        className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
      >
        {busy ? "Submitting…" : "Submit review"}
      </button>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Reviews are checked by an admin before appearing publicly.
      </p>
    </div>
  );
}
