
import type { Client } from "@modelcontextprotocol/client";

const PROTECTED_TOOLS = [
  "place_order",
  "cancel_order",
  "confirm_order_preview",
];

interface ToolExecutionOptions {
  userApproved?: boolean;
}

export async function executeMcpTool(
  client: Client,
  toolName: string,
  args: Record<string, unknown>,
  options: ToolExecutionOptions = {}
) {
  // Never allow Gemini alone to authorize order changes.
  if (
    PROTECTED_TOOLS.includes(toolName) &&
    options.userApproved !== true
  ) {
    throw new Error(
      `User approval is required before executing ${toolName}.`
    );
  }

  // The MCP server also validates these confirmation fields.
  if (
    ["place_order", "confirm_order_preview", "cancel_order"].includes(
      toolName
    ) &&
    args.userConfirmed !== true
  ) {
    throw new Error(
      "Explicit user confirmation is required."
    );
  }
    

  if (
    toolName === "cancel_order" &&
    args.userConfirmed !== true
  ) {
    throw new Error(
      "Order cancellation requires explicit user confirmation."
    );
  }

  const result = await client.callTool({
    name: toolName,
    arguments: args,
  });

  if (result.isError) {
    console.error(`MCP tool ${toolName} returned an error.`);
  }

  return result;
}
