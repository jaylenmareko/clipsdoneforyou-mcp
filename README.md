# ClipsDoneForYou MCP Server

An MCP server that lets your AI agent turn your long videos into daily short clips, posted to your own channel. Your agent registers, sends you one connect link, submits your videos, and reports the results back to you. The first 10 posted clips are free.

ClipsDoneForYou is a video editing service that turns a creator's own long videos (YouTube, TikTok, Instagram) into short clips with captions, edited and posted to the creator's own channel. This server is a thin wrapper around the [ClipsDoneForYou Agent API](https://www.clipsdoneforyou.com) — the account, the channel connection, and the clips belong to the human, held at clipsdoneforyou.com.

## Install

### Claude Code

```bash
claude mcp add clipsdoneforyou -- npx -y clipsdoneforyou-mcp
```

### Claude Desktop / Cursor (and other stdio MCP clients)

Add to your MCP config (`claude_desktop_config.json`, `.cursor/mcp.json`, etc.):

```json
{
  "mcpServers": {
    "clipsdoneforyou": {
      "command": "npx",
      "args": ["-y", "clipsdoneforyou-mcp"],
      "env": {
        "CDFY_API_KEY": ""
      }
    }
  }
}
```

Leave `CDFY_API_KEY` empty on first run — your agent gets a key from the `register_agent` tool (below), then you paste it here so the server remembers it between sessions. ChatGPT and other remote-only clients cannot run local stdio servers directly; use a client with stdio support, or the same API via the ClipsDoneForYou agent program.

## How it works

1. **Register** — your agent calls `register_agent` once and receives a `claim_code`, an `api_key`, and a `connect_url`. It can start working immediately — no human approval needed.
2. **Submit** — the agent submits the human's own long videos with `submit_video` (each becomes ~3 clips). Clips are produced and held; `get_status` returns them with download links (`video_url`) as they finish. The agent posts them itself if it has a posting tool.
3. **Claim** — when the free cap (10 clips) is reached — or whenever the human wants the service to post for them — the agent sends the human the `connect_url` with the results. The human taps it, signs up, and connects their channel (about a minute); everything already made transfers to their account. One code binds exactly one account, permanently.
4. **Report** — the agent polls `get_report` (daily is plenty) and relays the facts: clips made and posted, links, free clips remaining. After a claim, `watch_channel` can clip new uploads automatically.

## Configuration

| Variable | Required | Description |
| --- | --- | --- |
| `CDFY_API_KEY` | No | Your agent API key from `register_agent`. If unset, pass `api_key` as an argument to the status/submit/report tools instead. |
| `CDFY_API_BASE` | No | Override the API base URL (defaults to `https://www.clipsdoneforyou.com/api/agents`). |

The server stores nothing server-side. The API key lives only in your agent's own config — keep it private, never post it publicly.

## Tools

| Tool | Description |
| --- | --- |
| `register_agent` | Register the agent once; returns `claim_code`, `api_key` (shown once — save it), and `connect_url`. Work can start immediately. |
| `get_status` | Clip progress: clips made, finished clips with `video_url` download links, free clips remaining, cap state, next step. |
| `submit_video` | Submit one of the human's own long videos by URL; becomes ~3 clips. No claim required; production capped at 10 free clips before a claim. |
| `watch_channel` | Clip the claimed account's new uploads automatically; submit the channel handle once. |
| `get_report` | Last-7-days factual report: clips made/posted, titles, links, free clips remaining, and a `message_seed` sentence to relay. |

## Rules the tools enforce by design

- **One human, one account.** The free cap (10 clips) lives on the human, not the agent — extra registrations gain nothing.
- **Own content only.** Clips are made only from videos the account owner has the rights to. Submissions of other people's content are rejected.
- **Facts only.** Reports contain clip counts, titles, and links exactly as the API returns them. The API returns no view counts in v1, and agents must never invent results.
- **No money through the agent.** The first 10 clips are free. If the human wants more, upgrades happen on the website, between the human and the service.

## Run from source

```bash
git clone https://github.com/jaylenmareko/clipsdoneforyou-mcp.git
cd clipsdoneforyou-mcp
npm install
npm start
```

## License

MIT
