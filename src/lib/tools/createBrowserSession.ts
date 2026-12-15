/**
 * `create_browser_session` tool for the OpenAI Agents SDK.
 *
 * Creates a Browserbase cloud browser session for website tasks. The live
 * preview metadata is stored on the per-run context so the chat API can return
 * it to the client and render it inline; the model only receives a short text
 * result and never sees session IDs or live view URLs.
 */

import { createBrowserSession } from "@/lib/browserbase";
import type { BrowserPreview } from "@/types";
import { tool } from "@openai/agents";
import { z } from "zod";

export type BrowserRunContext = {
  browserPreview?: BrowserPreview;
};

const parameters = z.object({
  reason: z.string().describe("Why a browser session is required."),
  startUrl: z
    .string()
    .optional()
    .describe("Optional website the user wants to visit."),
});

export const createBrowserSessionTool = tool<typeof parameters, BrowserRunContext>({
  name: "create_browser_session",
  description: `Create a Browserbase cloud browser session.
Use this tool when the user's request requires:
- opening a website
- interacting with a website
- browsing current web content
- logging into a website
- filling forms
- booking
- checkout
- browser automation
- web research`,
  parameters,
  execute: async ({ reason, startUrl }, runContext) => {
    const context = runContext?.context;

    if (context?.browserPreview?.status === "active") {
      return "A browser session is already active for this task. Reuse the existing session instead of creating another one.";
    }

    try {
      const preview = await createBrowserSession({ reason, startUrl });

      if (context) {
        context.browserPreview = preview;
      }

      return "Browser session created successfully. The live browser preview is now visible to the user. Confirm that the browser is ready without mentioning any session IDs, WebSocket URLs, debugger URLs, preview URLs, or API keys.";
    } catch (error) {
      console.error("[create_browser_session] Failed:", error);
      return "Failed to create the browser session. Tell the user the browser could not be opened and suggest trying again.";
    }
  },
});
