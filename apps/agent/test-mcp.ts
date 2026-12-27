
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

async function main() {
  const client = new Client({
    name: "twiggy-mcp-test",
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

    console.log("MCP connected successfully.");

    const addResult = await client.callTool({
        name: "add_to_cart",
        arguments: {
          dishId: "D0416",
          quantity: 4,
        },
      });
      
      console.log("ADD TO CART RESULT:", addResult);
      
      const cartResult = await client.callTool({
        name: "view_cart",
        arguments: {},
      });
      
      console.log("CART AFTER ADD:", cartResult);
      const previewResult = await client.callTool({
        name: "preview_order",
        arguments: {
          deliveryAddress: "Test Address, Pune, Maharashtra, 411001",
          deliveryLatitude: 18.5204,
          deliveryLongitude: 73.8567,
        },
      });
      
      console.log("ORDER PREVIEW:", previewResult);
  } catch (error) {
    console.error("MCP test failed:", error);
  } finally {
    await client.close();
  }
}

main();
