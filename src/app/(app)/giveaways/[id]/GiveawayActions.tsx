"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function GiveawayActions({ giveawayId }: { giveawayId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function reimport() {
    setBusy("import");
    setMsg(null);
    const res = await fetch(`/api/giveaways/${giveawayId}/import`, { method: "POST" });
    const body = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setMsg({ ok: false, text: body.error ?? "Import failed." });
    setMsg({ ok: true, text: `Re-imported ${body.imported.toLocaleString("en-US")} comments.` });
    router.refresh();
  }

  async function remove() {
    if (!confirm("Delete this giveaway and its imported comments? This can't be undone.")) return;
    setBusy("delete");
    const res = await fetch(`/api/giveaways/${giveawayId}`, { method: "DELETE" });
    if (res.ok) router.push("/");
    else {
      setBusy(null);
      setMsg({ ok: false, text: (await res.json().catch(() => ({}))).error ?? "Could not delete." });
    }
  }

  return (
    <section className="card card-pad stack" style={{ ["--gap" as string]: "10px" }}>
      <h2 className="h3">Data</h2>
      <button className="btn btn-ghost btn-sm w-full" onClick={reimport} disabled={busy !== null}>{busy === "import" ? "Importing…" : "Re-import latest comments"}</button>
      <a className="btn btn-ghost btn-sm w-full" href={`/api/giveaways/${giveawayId}/export/participants.csv`}>Download participants (CSV)</a>
      <button className="btn btn-danger btn-sm w-full" onClick={remove} disabled={busy !== null}>Delete giveaway</button>
      {msg ? <div className={`alert ${msg.ok ? "alert-ok" : "alert-error"} small`}>{msg.text}</div> : null}
    </section>
  );
}
