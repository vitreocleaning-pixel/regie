"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({
  children,
  tone = "soft",
}: {
  children: React.ReactNode;
  tone?: "solid" | "soft" | "key";
}) {
  const { pending } = useFormStatus();
  const className = tone === "solid" ? "btn btn-solid" : tone === "key" ? "btn btn-key" : "btn btn-soft";
  return (
    <button className={className} disabled={pending} type="submit">
      {pending ? "En cours…" : children}
    </button>
  );
}
