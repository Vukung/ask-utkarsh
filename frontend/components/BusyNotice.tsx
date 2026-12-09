import { LINKS } from "@/lib/site";

export default function BusyNotice() {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-fg"
    >
      The assistant is busy right now. You can see{" "}
      <a
        href={LINKS.resume}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium underline underline-offset-2"
      >
        Utkarsh&apos;s resume
      </a>{" "}
      or{" "}
      <a href={LINKS.email} className="font-medium underline underline-offset-2">
        email him directly
      </a>
      .
    </div>
  );
}
