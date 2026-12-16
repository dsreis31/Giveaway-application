"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { GiveawayRules } from "@/lib/core/rules";

function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="toggle-row">
      <span className="toggle-text">
        <span className="label">{label}</span>
        {hint ? <span className="hint">{hint}</span> : null}
      </span>
      <span className="switch">
        <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} />
        <span />
      </span>
    </label>
  );
}

function ChipsInput({ label, hint, values, onChange, prefix = "", placeholder }: { label: string; hint?: string; values: string[]; onChange: (v: string[]) => void; prefix?: string; placeholder?: string }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const items = draft.split(/[,\s]+/).map((s) => s.trim().replace(/^@/, "")).filter(Boolean);
    if (items.length) onChange([...new Set([...values, ...items])]);
    setDraft("");
  };
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="chips-input">
        {values.map((v) => (
          <span key={v} className="chip">
            {prefix}{v}
            <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))}>×</button>
          </span>
        ))}
        <input
          value={draft}
          placeholder={values.length ? "" : placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            } else if (e.key === "Backspace" && !draft && values.length) onChange(values.slice(0, -1));
          }}
          onBlur={add}
        />
      </div>
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <label className="row-between" style={{ alignItems: "center" }}>
      <span className="label">{label}</span>
      <input className="input input-number" type="number" min={min} max={max} value={value}
        onChange={(e) => onChange(Math.max(min, Math.min(max, Math.floor(Number(e.target.value) || 0))))} />
    </label>
  );
}

export function RulesPanel({ giveawayId, rules, eligible }: { giveawayId: string; rules: GiveawayRules; eligible: number }) {
  const router = useRouter();
  const [r, setR] = useState<GiveawayRules>(rules);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = JSON.stringify(r) !== JSON.stringify(rules);
  const set = <K extends keyof GiveawayRules>(k: K, v: GiveawayRules[K]) => {
    setR((x) => ({ ...x, [k]: v }));
    setSaved(false);
  };

  async function save() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/giveaways/${giveawayId}/rules`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r) });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(body.error ?? "Could not save the rules.");
    setSaved(true);
    router.refresh();
  }

  const tooFew = eligible < r.winnerCount;

  return (
    <section className="card">
      <div className="card-head">
        <h2 className="h3">Giveaway rules</h2>
        {dirty ? <span className="chip chip-gold">Unsaved</span> : saved ? <span className="chip chip-ok">Saved</span> : null}
      </div>
      <div className="card-body">
        <Toggle label="One entry per account" hint="Always on. More comments never mean more chances." checked disabled />
        <Toggle label="Exclude the host" hint="Your own comments never enter." checked={r.excludeHost} onChange={(v) => set("excludeHost", v)} />
        <Toggle label="Count replies" hint="Replies under other people's comments." checked={r.includeReplies} onChange={(v) => set("includeReplies", v)} />
        <Toggle label="Require tagging friends" hint="Counts different accounts tagged in one comment." checked={r.requireTagging} onChange={(v) => set("requireTagging", v)} />
        {r.requireTagging ? (
          <div style={{ padding: "0 0 14px" }}>
            <NumberField label="Minimum accounts tagged" value={Math.max(1, r.minTags)} min={1} max={20} onChange={(n) => set("minTags", n)} />
          </div>
        ) : null}

        <div className="stack mt-2">
          <label className="field">
            <span className="label">Required keyword or hashtag</span>
            <input className="input" maxLength={100} placeholder="Optional, e.g. #DSgiveaway" value={r.requiredKeyword} onChange={(e) => set("requiredKeyword", e.target.value)} />
            <label className="row small muted" style={{ gap: 8 }}>
              <input type="checkbox" checked={r.keywordCaseInsensitive} onChange={(e) => set("keywordCaseInsensitive", e.target.checked)} />
              Ignore capitalisation
            </label>
          </label>
          <ChipsInput label="Exclude accounts" hint="Family, partners, brand accounts…" prefix="@" values={r.excludedUsernames} onChange={(v) => set("excludedUsernames", v)} placeholder="username, press Enter" />
          <ChipsInput label="Exclude comments containing" values={r.excludedWords} onChange={(v) => set("excludedWords", v)} placeholder="word, press Enter" />
        </div>

        <hr className="divider" />
        <div className="stack" style={{ ["--gap" as string]: "10px" }}>
          <NumberField label="Winners" value={r.winnerCount} min={1} max={50} onChange={(n) => set("winnerCount", n)} />
          <NumberField label="Backup winners" value={r.backupCount} min={0} max={50} onChange={(n) => set("backupCount", n)} />
        </div>

        {error ? <div className="alert alert-error mt-2" role="alert">{error}</div> : null}
        <div className="stack mt-3" style={{ ["--gap" as string]: "10px" }}>
          <button className="btn btn-ghost w-full" onClick={save} disabled={!dirty || busy}>{busy ? "Applying…" : "Apply rules"}</button>
          {dirty ? (
            <p className="hint center">Apply the rules to update the participant list before drawing.</p>
          ) : tooFew ? (
            <p className="hint center">Only {eligible} eligible participant{eligible === 1 ? "" : "s"} for {r.winnerCount} winner{r.winnerCount === 1 ? "" : "s"}.</p>
          ) : (
            <Link href={`/giveaways/${giveawayId}/draw`} className="btn btn-primary w-full">Continue to the draw →</Link>
          )}
        </div>
      </div>
    </section>
  );
}
