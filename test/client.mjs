#!/usr/bin/env node
/**
 * Test harness for the ClipsDoneForYou MCP server.
 *
 * Spawns the server over stdio, lists its tools, then (unless
 * --no-register is passed) makes ONE real register call against the
 * production API through the server and a status call with the
 * returned key. The claim created is inert/unclaimed — clean it up
 * server-side later using the printed claim_code.
 *
 * Usage: node test/client.mjs [--no-register]
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const doRegister = !process.argv.includes("--no-register");

const transport = new StdioClientTransport({
  command: "node",
  args: [path.join(root, "src", "index.js")],
  env: { ...process.env },
});

const client = new Client({ name: "cdfy-test-client", version: "1.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
console.log(`TOOLS (${tools.length}):`);
for (const t of tools) console.log(`  - ${t.name}: ${t.title || ""}`);

if (doRegister) {
  const reg = await client.callTool({
    name: "register_agent",
    arguments: {
      agent_name: "ClipsDoneForYou MCP server test (Muse, 2026-11-29)",
    },
  });
  const regText = reg.content.map((c) => c.text).join("\n");
  console.log("\nREGISTER_AGENT RESULT:");
  console.log(regText);
  if (reg.isError) throw new Error("register_agent returned an error");

  const parsed = JSON.parse(regText);
  if (!parsed.api_key || !parsed.claim_code) {
    throw new Error("register response missing api_key or claim_code");
  }
  console.log(`\nTHROWAWAY CLAIM_CODE (for later cleanup): ${parsed.claim_code}`);

  const status = await client.callTool({
    name: "get_status",
    arguments: { api_key: parsed.api_key },
  });
  const statusText = status.content.map((c) => c.text).join("\n");
  console.log("\nGET_STATUS RESULT:");
  console.log(statusText);
  if (status.isError) throw new Error("get_status returned an error");
  const statusParsed = JSON.parse(statusText);
  console.log(
    `\nSTATUS CHECK: claimed = ${statusParsed.claimed} (expected false for a fresh claim)`
  );
}

await client.close();
console.log("\nTEST DONE");
