import { agent } from "@/lib/openAiAgent";
import type { BrowserRunContext } from "@/lib/tools/createBrowserSession";
import { ChatMessage } from "@/types";
import { AgentInputItem, run } from "@openai/agents";

type ChatReqBody = {
  messages?: ChatMessage[];
  /**
   * Accepted for context/forward-compatibility. Persistence is handled by the
   * client data layer (`src/lib/chatService.ts`) so messages are only written
   * once per turn.
   */
  threadId?: string;
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ChatReqBody;
    const mappedMessages = MapAgentInput(body.messages ?? []);

    if (mappedMessages.length === 0) {
      return Response.json({ error: "No messages provided" }, { status: 400 });
    }

    // Per-turn run context: the browser tool stores the live preview metadata
    // here so it can be returned to the client without exposing it to the model.
    const browserContext: BrowserRunContext = {};

    const result = await run(agent, mappedMessages, { context: browserContext });

    return Response.json({
      output: result.finalOutput ?? "",
      browserPreview: browserContext.browserPreview ?? null,
    });
  } catch (error) {
    const status =
      typeof (error as { status?: unknown })?.status === "number"
        ? (error as { status: number }).status
        : 502;
    const message =
      error instanceof Error ? error.message : "Unknown server error";

    console.error("[api/chat] Request failed:", error);

    return Response.json({ error: message }, { status });
  }
}

function MapAgentInput(messages: ChatMessage[]): AgentInputItem[] {
  return messages.map((message: ChatMessage) => {
    if (message.sender === "agent") {
      return {
        role: "assistant",
        status: "completed",
        content: [
          {
            type: "output_text",
            text: message.text,
          },
        ],
      };
    }

    return {
      role: "user",
      content: message.text,
    };
  });
}
