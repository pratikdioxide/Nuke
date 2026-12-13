"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/upload";
import CopyButton from "./CopyButton";
import BubbleColorPicker from "./BubbleColorPicker";

export function GeneralForm({ slug, name }: { slug: string; name: string }) {
  const router = useRouter();
  const [n, setN] = useState(name);
  const [s, setS] = useState(slug);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="card card-pad stack">
      <h2>General</h2>
      <label className="field">Name<input className="input" value={n} onChange={(e) => setN(e.target.value)} /></label>
      <label className="field">URL name<input className="input mono" value={s} onChange={(e) => setS(e.target.value.toLowerCase())} /></label>
      {s !== slug && <p className="hint">Changing the URL name moves the live site immediately. The old address stops working.</p>}
      {error && <p className="error">{error}</p>}{msg && <p className="hint">{msg}</p>}
      <div><button className="btn btn-primary" disabled={busy} onClick={async () => {
        setBusy(true); setError(""); setMsg("");
        try { const r = await api(`/api/projects/${slug}`, "PATCH", { name: n, slug: s }); setMsg("Saved."); if (r.slug !== slug) router.replace(`/dashboard/${r.slug}/settings`); router.refresh(); }
        catch (e) { setError((e as Error).message); }
        setBusy(false);
      }}>Save</button></div>
    </div>
  );
}

export function LandingVisibilityForm({ slug, visible: initialVisible, color: initialColor = null }: { slug: string; visible: boolean; color?: string | null }) {
  const [visible, setVisible] = useState(initialVisible);
  const [savedVisible, setSavedVisible] = useState(initialVisible);
  const [color, setColor] = useState<string | null>(initialColor);
  const [savedColor, setSavedColor] = useState<string | null>(initialColor);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  return (
    <div className="card card-pad stack">
      <h2>Landing page</h2>
      <label className="row" style={{ alignItems: "center", gap: 12 }}>
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
        <span>Show this project on the landing page</span>
      </label>
      <p className="sub" style={{ margin: 0 }}>When hidden, its bubble is removed from the landing page. The project URL remains available.</p>
      <div className="stack" style={{ gap: 8 }}>
        <span>Bubble color</span>
        <BubbleColorPicker value={color} onChange={(c) => { setColor(c); setMsg(""); }} />
      </div>
      {error && <p className="error">{error}</p>}{msg && <p className="hint">{msg}</p>}
      <div>
        <button className="btn btn-primary" disabled={busy || (visible === savedVisible && color === savedColor)} onClick={async () => {
          setBusy(true); setError(""); setMsg("");
          try {
            await api(`/api/projects/${encodeURIComponent(slug)}`, "PATCH", { hideFromLanding: !visible, bubbleColor: color });
            setSavedVisible(visible); setSavedColor(color);
            setMsg("Saved.");
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
}

export function HookCard({ slug, token, origin }: { slug: string; token: string; origin: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const url = `${origin}/api/hooks/${token}`;
  return (
    <div className="card card-pad stack">
      <h2>Deploy hook</h2>
      <p className="sub" style={{ margin: 0 }}>Open or POST this URL to redeploy. For GitHub projects it pulls the latest commit, so you can use it as a push webhook (Repo → Settings → Webhooks, content type JSON).</p>
      <code className="mono notice" style={{ overflowWrap: "anywhere" }}>{url}</code>
      <div className="row">
        <CopyButton text={url} />
        <button className="btn btn-sm" disabled={busy} onClick={async () => {
          if (!confirm("Create a new hook URL? The old one stops working.")) return;
          setBusy(true);
          try { await api(`/api/projects/${slug}/hook`, "POST"); router.refresh(); } finally { setBusy(false); }
        }}>Regenerate</button>
      </div>
    </div>
  );
}

export function DangerCard({ slug }: { slug: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="card card-pad stack" style={{ borderColor: "#4a1d1d" }}>
      <h2 style={{ color: "var(--err)" }}>Delete project</h2>
      <p className="sub" style={{ margin: 0 }}>Removes the site, all deployments and logs. This cannot be undone. Type <code className="i">{slug}</code> to confirm.</p>
      <input className="input mono" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={slug} />
      <div><button className="btn btn-danger" disabled={confirm !== slug || busy} onClick={async () => {
        setBusy(true);
        try { await api(`/api/projects/${slug}`, "DELETE"); router.replace("/dashboard"); router.refresh(); } catch { setBusy(false); }
      }}>Delete this project</button></div>
    </div>
  );
}

export function PasswordForm({ slug, enabled: initialEnabled }: { slug: string; enabled: boolean }) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [savedEnabled, setSavedEnabled] = useState(initialEnabled);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const needsPassword = enabled && !savedEnabled;
  const changed = enabled !== savedEnabled || (enabled && password.length > 0);

  return (
    <div className="card card-pad stack">
      <h2>Password protection</h2>
      <label className="row" style={{ alignItems: "center", gap: 12 }}>
        <input type="checkbox" checked={enabled} onChange={(e) => { setEnabled(e.target.checked); setMsg(""); setError(""); }} />
        <span>Ask for a password before this site opens</span>
      </label>
      {enabled && (
        <label className="field">{savedEnabled ? "New password (leave empty to keep the current one)" : "Password"}
          <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 4 characters" />
        </label>
      )}
      <p className="sub" style={{ margin: 0 }}>Off by default. Visitors enter the password once and stay unlocked for 30 days. This also protects the project&apos;s api/ functions, so outside services cannot call them without it.</p>
      {error && <p className="error">{error}</p>}{msg && <p className="hint">{msg}</p>}
      <div>
        <button className="btn btn-primary" disabled={busy || !changed || (needsPassword && password.length < 4)} onClick={async () => {
          setBusy(true); setError(""); setMsg("");
          try {
            await api(`/api/projects/${encodeURIComponent(slug)}`, "PATCH", { sitePassword: enabled ? (password || undefined) : null });
            setSavedEnabled(enabled); setPassword("");
            setMsg(enabled ? "Password saved. The site is protected." : "Password removed. The site is public.");
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </div>
  );
}

export function LiveDataForm({ slug, enabled: initial, hasPassword }: { slug: string; enabled: boolean; hasPassword: boolean }) {
  const [enabled, setEnabled] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="card card-pad stack">
      <h2>Live data</h2>
      <p className="sub" style={{ margin: 0 }}>Pages can keep their data with <code className="i">NukeData.get()</code> and <code className="i">NukeData.set(obj)</code>. It is saved as JSON for this project and mirrored into its <code className="i">data.json</code> file.</p>
      {hasPassword ? (
        <p className="hint" style={{ margin: 0 }}>This site has a password, so everyone who unlocks it can read and change the data. You, signed in here, always can.</p>
      ) : (
        <label className="row" style={{ alignItems: "center", gap: 12 }}>
          <input type="checkbox" checked={enabled} onChange={(e) => { setEnabled(e.target.checked); setMsg(""); setError(""); }} />
          <span>Anyone with the link can read and change the live data</span>
        </label>
      )}
      {!hasPassword && <p className="sub" style={{ margin: 0 }}>Off by default. While it is off, the data only works for you (signed in to Nuke). Turn it on for public pages such as guest books. Do not store secrets there.</p>}
      {error && <p className="error">{error}</p>}{msg && <p className="hint">{msg}</p>}
      {!hasPassword && (
        <div>
          <button className="btn btn-primary" disabled={busy || enabled === saved} onClick={async () => {
            setBusy(true); setError(""); setMsg("");
            try {
              await api(`/api/projects/${encodeURIComponent(slug)}`, "PATCH", { dataPublic: enabled });
              setSaved(enabled);
              setMsg(enabled ? "Live data is open to anyone with the link." : "Live data is locked to you.");
            } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
          }}>{busy ? "Saving…" : "Save"}</button>
        </div>
      )}
    </div>
  );
}
