"use client";

import type { ReactNode } from "react";
import { LifeBuoy } from "lucide-react";
import { currentSupportContext, supportWhatsAppHref, visibleErrorText } from "@/lib/support";

/**
 * A link that opens a WhatsApp chat with the ClassPing team. The message is
 * filled in at click time with the page, the signed-in user, and any error the
 * page is showing, so the team sees what went wrong without asking.
 */
export default function SupportLink({ topic, error, className, children }: { topic?: string; error?: string; className?: string; children: ReactNode }) {
  return (
    <a
      className={className}
      href={supportWhatsAppHref({ topic, error })}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => {
        event.currentTarget.href = supportWhatsAppHref(currentSupportContext({
          page: window.location.pathname,
          topic,
          error: error || visibleErrorText(document),
        }));
      }}
    >
      {children}
    </a>
  );
}

/** One quiet line inside a flow where users tend to get stuck. */
export function FlowHelp({ topic, className }: { topic: string; className?: string }) {
  return (
    <p className={`flow-help${className ? ` ${className}` : ""}`}>
      <LifeBuoy aria-hidden="true" />
      <span>Butuh bantuan di langkah ini? <SupportLink topic={topic}>Chat tim ClassPing</SupportLink></span>
    </p>
  );
}
