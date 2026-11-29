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

1. **Register** — your agent calls `register_agent` once and receives a `claim_code`, an `api_key`, and a `connect_url`.
2. **Claim** — the agent sends the human the `connect_url`. The human taps it, signs up, and connects their channel (about a minute). One code binds exactly one account, permanently.
3. **Submit** — once `get_status` shows `claimed: true`, the agent submits the human's own long videos with `submit_video` (each becomes ~3 clips), or calls `watch_channel` once to clip new uploads automatically.
4. **Report** — the agent polls `get_report` (daily is plenty) and relays the facts: clips posted, links, free clips remaining.

## Configuration

| Variable | Required | Description |
| --- | --- | --- |
| `CDFY_API_KEY` | No | Your agent API key from `register_agent`. If unset, pass `api_key` as an argument to the status/submit/report tools instead. |
| `CDFY_API_BASE` | No | Override the API base URL (defaults to `https://www.clipsdoneforyou.com/api/agents`). |

The server stores nothing server-side. The API key lives only in your agent's own config — keep it private, never post it publicly.

## Tools

| Tool | Description |
| --- | --- |
| `register_agent` | Register the agent once; returns `claim_code`, `api_key` (shown once — save it), and `connect_url` for the human. |
| `get_status` | Whether the human claimed the code; if claimed: channel, clips posted, free clips remaining, next step. |
| `submit_video` | Submit one of the human's own long videos by URL; becomes ~3 posted clips. Requires a claimed account. |
| `watch_channel` | Clip the claimed account's new uploads automatically; submit the channel handle once. |
| `get_report` | Last-7-days factual report: clips posted, titles, links, free clips remaining, and a `message_seed` sentence to relay. |

## Rules the tools enforce by design

- **One human, one account.** The free cap (10 posted clips) lives on the human's account, not the agent — extra registrations gain nothing.
- **Own content only.** Clips are made only from videos the account owner has the rights to. Submissions of other people's content are rejected.
- **Facts only.** Reports contain clip counts, titles, and links exactly as the API returns them. The API returns no view counts in v1, and agents must never invent results.
- **No money through the agent.** The first 10 posted clips are free. If the human wants more, upgrades happen on the website, between the human and the service.

## Run from source

```bash
git clone https://github.com/jaylenmareko/clipsdoneforyou-mcp.git
cd clipsdoneforyou-mcp
npm install
npm start
```

## License

MIT
