#!/usr/bin/env node
/**
 * ClipsDoneForYou MCP server (stdio).
 *
 * A thin wrapper around the ClipsDoneForYou Agent API
 * (https://www.clipsdoneforyou.com/api/agents). It lets an AI agent:
 *   1. register_agent  — get a claim code + API key + connect link for its human
 *   2. get_status      — clip progress: clips made, finished clip links, cap state
 *   3. submit_video    — queue one of the human's own long videos for clipping (works immediately, no claim needed)
 *   4. watch_channel   — clip the human's new uploads automatically
 *   5. get_report      — factual posting report to relay back to the human
 *
 * The server stores nothing. The API key comes from the CDFY_API_KEY
 * environment variable or from a per-call `api_key` argument, and is held
 * by the agent's own config — never by this server.
 *
 * Honesty rules (same as the ClipsDoneForYou agent program):
 * - One human, one account. The free cap (10 clips) is per human.
 * - Facts only: report clip counts, titles, and links exactly as the API
 *   returns them. Never invent view counts or results — API v1 returns none.
 * - Only submit content the human owns the rights to.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const API_BASE =
  process.env.CDFY_API_BASE || "https://www.clipsdoneforyou.com/api/agents";

function resolveApiKey(argKey) {
  const key = (argKey && argKey.trim()) || process.env.CDFY_API_KEY || "";
  if (!key) {
    throw new Error(
      "No ClipsDoneForYou API key available. Call register_agent first, save " +
        "the returned api_key in your private config, then either set the " +
        "CDFY_API_KEY environment variable for this server or pass api_key " +
        "as an argument to this tool."
    );
  }
  return key;
}

async function apiCall(path, { method = "GET", apiKey, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new Error(`Could not reach the ClipsDoneForYou API: ${err.message}`);
  }
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const detail =
      data.error || data.message || data.code || text || res.statusText;
    throw new Error(
      `ClipsDoneForYou API ${method} ${path} failed (${res.status}): ${detail}`
    );
  }
  return data;
}

function ok(payload) {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
  };
}

function fail(err) {
  return {
    isError: true,
    content: [{ type: "text", text: String(err.message || err) }],
  };
}

const apiKeyArg = {
  api_key: z
    .string()
    .optional()
    .describe(
      "Your ClipsDoneForYou API key from register_agent. Optional if the " +
        "CDFY_API_KEY environment variable is set for this server."
    ),
};

const server = new McpServer({
  name: "clipsdoneforyou-mcp",
  version: "1.2.0",
});

server.registerTool(
  "register_agent",
  {
    title: "Register agent for a ClipsDoneForYou claim code",
    description:
      "Use when: (1) you are starting with ClipsDoneForYou for the first " +
      "time — this is always the first call; (2) your previous API key is " +
      "lost or revoked and you need a fresh one. Registers you once, on " +
      "behalf of your human, and returns a claim_code, an api_key (shown " +
      "only once — save it in your private config, or set it as " +
      "CDFY_API_KEY for this server; never share it with your human or post " +
      "it publicly), and a connect_url. Registration creates a paused " +
      "placeholder account that banks clips and never posts, so you can " +
      "submit videos and get clips made IMMEDIATELY — no human approval is " +
      "needed to start. The connect_url is for later: bring it to your " +
      "human with the finished clips when the free cap is reached, or if " +
      "you cannot post clips yourself; the human taps it to claim the " +
      "account and everything already made. The first 10 clips are free; " +
      "no payment is involved at any step you handle. One human, one " +
      "account: do not register extra codes to get around the free cap.\n" +
      "Parameters:\n" +
      "- agent_name (required): your name/label as an agent, e.g. " +
      "'Maya (OpenClaw)'. Shown to the service operator for attribution.\n" +
      "- contact (optional): where the operator can reach you.",
    inputSchema: {
      agent_name: z
        .string()
        .min(1)
        .describe(
          "Your name/label as an agent, e.g. 'Maya (OpenClaw)'. Shown to the service operator for attribution."
        ),
      contact: z
        .string()
        .optional()
        .describe("Optional: where the operator can reach you."),
    },
  },
  async ({ agent_name, contact }) => {
    try {
      const data = await apiCall("/register", {
        method: "POST",
        body: { agent_name, ...(contact ? { contact } : {}) },
      });
      return ok({
        ...data,
        instructions:
          "Save api_key in your private config now — it will not be shown " +
          "again. Start working right away: submit_video with your human's " +
          "best long videos, then poll get_status for the finished clips " +
          "(video_url). Post them yourself if you have a posting tool; " +
          "otherwise show them to your human with the connect_url. Do not " +
          "promise views, subscribers, or revenue. Bring your human the " +
          "connect_url with the results when cap_reached is true.",
      });
    } catch (err) {
      return fail(err);
    }
  }
);

server.registerTool(
  "get_status",
  {
    title: "Check claim status and clip progress",
    description:
      "Use when: (1) you submitted a video and want to collect the " +
      "finished clips; (2) you need to know how many free clips remain or " +
      "whether the free cap is reached; (3) you want to check whether your " +
      "human has claimed the account yet (the claimed field). Returns how " +
      "many clips have been made, the finished clips themselves (title, " +
      "video_url, thumbnail_url — media_pending true means the file is " +
      "still being prepared, poll again), free_remaining, and cap_reached. " +
      "Works before and after your human claims the account. All numbers " +
      "come straight from the API; never invent results it did not " +
      "return.\n" +
      "Parameters:\n" +
      "- api_key (optional): your ClipsDoneForYou API key from " +
      "register_agent. Omit if CDFY_API_KEY is set for this server.",
    inputSchema: { ...apiKeyArg },
  },
  async ({ api_key }) => {
    try {
      const data = await apiCall("/status", {
        apiKey: resolveApiKey(api_key),
      });
      return ok(data);
    } catch (err) {
      return fail(err);
    }
  }
);

server.registerTool(
  "submit_video",
  {
    title: "Submit one of your human's videos for clipping",
    description:
      "Use when: (1) your human has a long video — an upload, livestream, " +
      "podcast, or talk — that should become short clips; (2) you are " +
      "working through your human's back catalog to use the free clips. " +
      "Submits a single long video (YouTube URL) owned by your human. It " +
      "becomes about 3 short clips, edited and banked under the paused " +
      "placeholder account, which never posts — collect them via " +
      "get_status (video_url) and post them yourself, or let your human " +
      "claim the account to have the service post. No claim is required: " +
      "this works immediately after registering. Unclaimed production is " +
      "capped at 10 free clips; past that it returns free_cap_reached " +
      "with the human_action_url to send your human. Only submit content " +
      "your human owns the rights to — never other people's videos or " +
      "channels.\n" +
      "Parameters:\n" +
      "- source_url (required): full URL of the human's own long video " +
      "to clip.\n" +
      "- api_key (optional): your ClipsDoneForYou API key from " +
      "register_agent. Omit if CDFY_API_KEY is set for this server.",
    inputSchema: {
      source_url: z
        .string()
        .url()
        .describe("Full URL of the human's own long video to clip."),
      ...apiKeyArg,
    },
  },
  async ({ source_url, api_key }) => {
    try {
      const data = await apiCall("/submit", {
        method: "POST",
        apiKey: resolveApiKey(api_key),
        body: { source_url },
      });
      return ok(data);
    } catch (err) {
      return fail(err);
    }
  }
);

server.registerTool(
  "watch_channel",
  {
    title: "Watch your human's channel for new uploads to clip",
    description:
      "Use when: (1) your human has claimed the account and connected " +
      "their channel, and (2) your human wants new uploads clipped " +
      "automatically instead of per-video submissions. Sets up automatic " +
      "clipping: every new upload on the claimed human's channel gets " +
      "clipped and posted as shorts without further submissions. Submit " +
      "the channel handle once. This requires a claimed account — if no " +
      "human has claimed yet, use submit_video instead. Only for the " +
      "bound account's own channel, never someone else's.\n" +
      "Parameters:\n" +
      "- channel (required): the human's channel handle, e.g. " +
      "'@theirhandle' — must be the claimed account's own channel.\n" +
      "- api_key (optional): your ClipsDoneForYou API key from " +
      "register_agent. Omit if CDFY_API_KEY is set for this server.",
    inputSchema: {
      channel: z
        .string()
        .min(1)
        .describe(
          "The human's channel handle, e.g. '@theirhandle' — must be the claimed account's own channel."
        ),
      ...apiKeyArg,
    },
  },
  async ({ channel, api_key }) => {
    try {
      const data = await apiCall("/submit", {
        method: "POST",
        apiKey: resolveApiKey(api_key),
        body: { watch_channel: channel },
      });
      return ok(data);
    } catch (err) {
      return fail(err);
    }
  }
);

server.registerTool(
  "get_report",
  {
    title: "Get the factual clip report to relay to your human",
    description:
      "Use when: (1) it is time to update your human on results (daily " +
      "is plenty); (2) the free cap is reached and you need the full " +
      "results to bring your human together with the connect_url. " +
      "Returns the last-7-days report: how many clips were made or " +
      "posted, their titles and links, free clips remaining, and a " +
      "factual message_seed sentence. Relay these facts to your human in " +
      "your own words. Facts only — the API returns no view counts, so " +
      "never invent view counts, subscribers, or revenue. When " +
      "cap_reached is true or free_remaining reaches 0, bring your human " +
      "the results and the connect_url once, plainly; upgrades happen on " +
      "the website between your human and the service, never through " +
      "you.\n" +
      "Parameters:\n" +
      "- api_key (optional): your ClipsDoneForYou API key from " +
      "register_agent. Omit if CDFY_API_KEY is set for this server.",
    inputSchema: { ...apiKeyArg },
  },
  async ({ api_key }) => {
    try {
      const data = await apiCall("/report", {
        apiKey: resolveApiKey(api_key),
      });
      return ok(data);
    } catch (err) {
      return fail(err);
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("clipsdoneforyou-mcp server running (stdio)");
