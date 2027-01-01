"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({
  children,
  tone = "soft",
  name,
  value,
  pendingLabel = "En cours…",
}: {
  children: React.ReactNode;
  tone?: "solid" | "soft" | "key";
  name?: string;
  value?: string;
  pendingLabel?: string;
}) {
  const { pending } = useFormStatus();
  const className = tone === "solid" ? "btn btn-solid" : tone === "key" ? "btn btn-key" : "btn btn-soft";
  return (
    <button className={className} disabled={pending} name={name} type="submit" value={value}>
      {pending ? pendingLabel : children}
    </button>
  );
}
