import type { Metadata } from "next";

import Chat from "@/components/Chat";

export const metadata: Metadata = {
  title: "Ask Utkarsh | AI assistant",
  // The embed is only meant to be seen inside the portfolio.
  robots: { index: false, follow: false },
};

// Compact chat for the portfolio's iframe. The portfolio's panel provides the
// title bar and close button, so this page has no header of its own. Every
// reply is still labelled "AI assistant".
export default function EmbedPage() {
  return (
    <div className="flex h-dvh flex-col">
      <Chat variant="embed" />
    </div>
  );
}
