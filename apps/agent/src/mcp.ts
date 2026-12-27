
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

export async function connectToMcpServer() {
  const client = new Client({
    name: "twiggy-genie-agent",
    version: "1.0.0",
  });

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", "src/index.ts"],
    cwd: "../mcp-server",
    stderr: "inherit",
  });

  try {
    await client.connect(transport);

    console.log("Connected to Twiggy MCP Server.");

    const result = await client.listTools();

    console.log(`Discovered ${result.tools.length} MCP tools.`);

    return {
      client,
      tools: result.tools,
    };
  } catch (error) {
    await client.close();
    throw error;
  }
}
