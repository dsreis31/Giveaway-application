"use client";
import { useState } from "react";

/** Instagram CDN URLs are signed and expire; show the branded placeholder instead of a broken image. */
export function FallbackImg({ src, label }: { src: string; label: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <div className="media-placeholder">{label}</div>;
  return <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(true)} />;
}
