import { endBrowserSession } from "@/lib/browserbase";

type CloseSessionBody = {
  sessionId?: string;
};

/** Release a Browserbase session when the user closes the live preview. */
export async function DELETE(req: Request) {
  try {
    const body = (await req.json()) as CloseSessionBody;
    const sessionId = body.sessionId?.trim();

    if (!sessionId) {
      return Response.json({ error: "sessionId is required" }, { status: 400 });
    }

    await endBrowserSession(sessionId);
    return Response.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown server error";

    console.error("[api/browser-session] Request failed:", error);

    return Response.json({ error: message }, { status: 502 });
  }
}
