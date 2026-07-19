import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Bell, KeyRound, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { authHeaders } from "@/components/AuthGate";
import { isFirebasePushConfigured, requestFirebasePushToken } from "@/lib/firebase-push";
import { SupportAssistant } from "@/components/SupportAssistant";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({ meta: [{ title: "Account - RFG AI Chart Scanner" }] }),
  component: AccountPage,
});

function AccountPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(true);
  const [pushSaving, setPushSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      setUserId(data.user.id);
      setEmail(data.user.email ?? "");
      const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", data.user.id).maybeSingle();
      setFullName(profile?.full_name ?? (data.user.user_metadata.full_name as string | undefined) ?? "");
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const auth = await authHeaders();
        const response = await fetch("/api/trial-status?notifications=1", { headers: auth });
        if (response.ok && !cancelled) setPushEnabled(Boolean((await response.json()).enabled));
      } finally {
        if (!cancelled) setPushLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const updatePush = async () => {
    setPushSaving(true);
    setError(null);
    setMessage(null);
    try {
      const auth = await authHeaders();
      if (pushEnabled) {
        const response = await fetch("/api/trial-status?notifications=1", { method: "PATCH", headers: { "content-type": "application/json", ...auth }, body: JSON.stringify({ enabled: false }) });
        if (!response.ok) throw new Error(await response.text());
        setPushEnabled(false);
        setMessage("Browser notifications disabled.");
      } else {
        const token = await requestFirebasePushToken();
        const response = await fetch("/api/trial-status?notifications=1", { method: "PATCH", headers: { "content-type": "application/json", ...auth }, body: JSON.stringify({ enabled: true, fcmToken: token }) });
        if (!response.ok) throw new Error(await response.text());
        setPushEnabled(true);
        setMessage("Browser notifications enabled for this device.");
      }
    } catch (pushError) {
      setError((pushError as Error).message || "Unable to update browser notifications.");
    } finally {
      setPushSaving(false);
    }
  };

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!userId) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    const { error: profileError } = await supabase.from("profiles").update({ full_name: fullName.trim() || null }).eq("id", userId);
    if (profileError) setError(profileError.message);
    else setMessage("Profile saved.");
    setSaving(false);
  };

  const updatePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    const { error: passwordError } = await supabase.auth.updateUser({ password: newPassword });
    if (passwordError) setError(passwordError.message);
    else {
      setNewPassword("");
      setMessage("Password updated.");
    }
    setSaving(false);
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <p className="text-sm font-semibold text-primary">Account</p>
      <h1 className="mt-1 font-display text-3xl font-bold">Profile and security</h1>
      <p className="mt-2 text-sm text-muted-foreground">Manage your RFG AI Scanner account. Subscription controls and receipts are in Billing.</p>
      {error && <div className="mt-6 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}
      {message && <div className="mt-6 rounded-md border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-primary">{message}</div>}
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <form onSubmit={saveProfile} className="rounded-lg border bg-surface/50 p-5">
          <div className="flex items-center gap-2"><UserRound className="h-5 w-5 text-primary" /><h2 className="font-semibold">Profile</h2></div>
          <label className="mt-5 block text-xs font-medium text-muted-foreground">Email</label>
          <input value={email} disabled className="mt-1 w-full rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground" />
          <label className="mt-4 block text-xs font-medium text-muted-foreground">Full name</label>
          <input value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" placeholder="Your name" />
          <button disabled={saving} className="mt-5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">Save profile</button>
        </form>
        <form onSubmit={updatePassword} className="rounded-lg border bg-surface/50 p-5">
          <div className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-primary" /><h2 className="font-semibold">Password</h2></div>
          <label className="mt-5 block text-xs font-medium text-muted-foreground">New password</label>
          <input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} required className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" placeholder="At least 8 characters" />
          <p className="mt-2 text-xs text-muted-foreground">Choose a password you do not use on another site.</p>
          <button disabled={saving} className="mt-5 rounded-md border border-primary/50 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/10 disabled:opacity-50">Update password</button>
        </form>
      </div>
      <section className="mt-5 rounded-lg border bg-surface/50 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex gap-3"><Bell className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><div><h2 className="font-semibold">Browser notifications</h2><p className="mt-1 text-sm text-muted-foreground">Receive platform updates and relevant setup notifications on this browser. You can turn this off at any time.</p></div></div>
          <button type="button" onClick={() => void updatePush()} disabled={pushLoading || pushSaving || !isFirebasePushConfigured()} className={`rounded-md px-4 py-2 text-sm font-semibold disabled:opacity-50 ${pushEnabled ? "border border-primary/50 text-primary hover:bg-primary/10" : "bg-primary text-primary-foreground"}`}>{pushSaving ? "Updating..." : pushEnabled ? "Disable notifications" : "Enable notifications"}</button>
        </div>
        {!isFirebasePushConfigured() && <p className="mt-3 text-xs text-warn">Browser notifications are not configured for this environment.</p>}
      </section>
      <SupportAssistant />
    </main>
  );
}