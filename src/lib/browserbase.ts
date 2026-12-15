/**
 * Browserbase server helpers.
 *
 * Server-only module (API routes): creates cloud browser sessions, navigates
 * them to an optional start URL over CDP, and exposes the interactive live
 * view URL used by the chat preview card.
 *
 * Never import this file from client code — it reads server-only secrets and
 * pulls in the Node Browserbase SDK.
 */

import Browserbase from "@browserbasehq/sdk";
import type { BrowserPreview } from "@/types";

const VIEWPORT = { width: 1280, height: 800 };
const CDP_COMMAND_TIMEOUT_MS = 30_000;
const NAVIGATION_TIMEOUT_MS = 45_000;

let cachedClient: Browserbase | null = null;

function getClient(): Browserbase {
  if (cachedClient) return cachedClient;

  const apiKey = process.env.BROWSERBASE_API_KEY;
  if (!apiKey) {
    throw new Error("BROWSERBASE_API_KEY is not configured");
  }

  cachedClient = new Browserbase({ apiKey });
  return cachedClient;
}

/**
 * Normalize a user/model supplied website into an http(s) URL.
 * Bare domains such as "example.com" are upgraded to https.
 */
export function normalizeStartUrl(startUrl?: string | null): string | null {
  if (!startUrl) return null;

  const trimmed = startUrl.trim();
  if (!trimmed) return null;

  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

type CdpResponse = {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message?: string };
  sessionId?: string;
};

type CdpWaiter = {
  method: string;
  sessionId?: string;
  resolve: (params: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
};

/**
 * Connect to the session's browser-level CDP WebSocket and navigate its first
 * page to `targetUrl`. The WebSocket is closed afterwards but the Browserbase
 * session stays alive for the live preview.
 */
async function navigateSession(connectUrl: string, targetUrl: string): Promise<void> {
  const ws = new WebSocket(connectUrl);

  await new Promise<void>((resolve, reject) => {
    const onOpen = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Could not connect to the browser session"));
    };
    const cleanup = () => {
      ws.removeEventListener("open", onOpen);
      ws.removeEventListener("error", onError);
    };
    ws.addEventListener("open", onOpen);
    ws.addEventListener("error", onError);
  });

  let nextId = 0;
  const pending = new Map<
    number,
    {
      resolve: (value: Record<string, unknown>) => void;
      reject: (reason: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  const waiters: CdpWaiter[] = [];

  ws.addEventListener("message", (event) => {
    let message: CdpResponse;
    try {
      message = JSON.parse(String(event.data)) as CdpResponse;
    } catch {
      return;
    }

    if (typeof message.id === "number") {
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      clearTimeout(entry.timer);
      if (message.error) {
        entry.reject(new Error(message.error.message ?? "CDP command failed"));
      } else {
        entry.resolve(message.result ?? {});
      }
      return;
    }

    if (message.method) {
      for (let index = waiters.length - 1; index >= 0; index--) {
        const waiter = waiters[index];
        if (
          waiter.method === message.method &&
          (!waiter.sessionId || waiter.sessionId === message.sessionId)
        ) {
          waiters.splice(index, 1);
          clearTimeout(waiter.timer);
          waiter.resolve(message.params);
        }
      }
    }
  });

  const send = (
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string
  ): Promise<Record<string, unknown>> =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP command timed out: ${method}`));
      }, CDP_COMMAND_TIMEOUT_MS);
      pending.set(id, { resolve, reject, timer });
      ws.send(
        JSON.stringify({
          id,
          method,
          params,
          ...(sessionId ? { sessionId } : {}),
        })
      );
    });

  const waitForEvent = (method: string, sessionId: string): Promise<unknown> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => {
        const index = waiters.findIndex((waiter) => waiter.timer === timer);
        if (index >= 0) waiters.splice(index, 1);
        resolve(null);
      }, NAVIGATION_TIMEOUT_MS);
      waiters.push({ method, sessionId, resolve, timer });
    });

  try {
    const targets = await send("Target.getTargets");
    const targetInfos = (targets.targetInfos ?? []) as Array<{
      targetId?: string;
      type?: string;
    }>;
    const pageTarget = targetInfos.find(
      (target) => target.type === "page" && target.targetId
    );

    let targetId = pageTarget?.targetId;
    if (!targetId) {
      const created = await send("Target.createTarget", { url: "about:blank" });
      targetId =
        typeof created.targetId === "string" ? created.targetId : undefined;
    }
    if (!targetId) {
      throw new Error("Could not find a browser page to navigate");
    }

    const attached = await send("Target.attachToTarget", {
      targetId,
      flatten: true,
    });
    const sessionId =
      typeof attached.sessionId === "string" ? attached.sessionId : undefined;
    if (!sessionId) {
      throw new Error("Could not attach to the browser page");
    }

    await send("Page.enable", {}, sessionId);
    const loaded = waitForEvent("Page.loadEventFired", sessionId);
    const navigation = await send("Page.navigate", { url: targetUrl }, sessionId);

    const navigationError =
      typeof navigation.errorText === "string" ? navigation.errorText : "";
    if (navigationError) {
      throw new Error(`Navigation failed: ${navigationError}`);
    }

    await loaded;
  } catch (error) {
    console.warn("[browserbase] Failed to navigate session to start URL:", error);
    throw error;
  } finally {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error("CDP connection closed"));
    }
    pending.clear();
    for (const waiter of waiters) {
      clearTimeout(waiter.timer);
    }
    waiters.length = 0;
    ws.close();
  }
}

export type CreateBrowserSessionInput = {
  reason: string;
  startUrl?: string;
};

/**
 * Create a Browserbase session, optionally navigate it to `startUrl`, and
 * return the public preview metadata (no connection secrets).
 */
export async function createBrowserSession({
  reason,
  startUrl,
}: CreateBrowserSessionInput): Promise<BrowserPreview> {
  const client = getClient();
  const projectId = process.env.BROWSERBASE_PROJECT_ID;
  const targetUrl = normalizeStartUrl(startUrl);

  if (startUrl && !targetUrl) {
    throw new Error("Invalid start URL. Only http(s) websites are supported.");
  }

  const session = await client.sessions.create({
    ...(projectId ? { projectId } : {}),
    keepAlive: true,
    browserSettings: { viewport: VIEWPORT },
  });

  console.log(
    `[browserbase] Session ${session.id} created (${reason.slice(0, 120)})`
  );

  if (targetUrl) {
    await navigateSession(session.connectUrl, targetUrl);
  }

  const liveUrls = await client.sessions.debug(session.id);
  const previewUrl =
    liveUrls.debuggerFullscreenUrl ||
    liveUrls.debuggerUrl ||
    liveUrls.pages[0]?.debuggerFullscreenUrl ||
    liveUrls.pages[0]?.debuggerUrl;

  if (!previewUrl) {
    throw new Error("Browserbase did not return a live view URL");
  }

  return {
    sessionId: session.id,
    previewUrl,
    targetUrl,
    status: "active",
    startedAt: new Date().toISOString(),
  };
}

/** Release a Browserbase session so it stops billing immediately. */
export async function endBrowserSession(sessionId: string): Promise<void> {
  const client = getClient();
  await client.sessions.update(sessionId, { status: "REQUEST_RELEASE" });
}
