"use client";

import { Button } from "@/components/ui/button";

export default function ConversationError({ reset }: { reset: () => void }) {
  return (
    <div className="space-y-4">
      <p>Conversations could not load.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
