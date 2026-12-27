
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const client = new Client({
  name: "twiggy-genie-test-client",
  version: "1.0.0",
});

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [
    "--import",
    "tsx",
    "src/index.ts",
  ],
  cwd: process.cwd(),
  stderr: "inherit",
});

async function main() {
  try {
    console.log("Connecting to Twiggy Genie MCP server...");

    await client.connect(transport);

    console.log("Connected successfully!");

    const tools = await client.listTools();

    console.log("\nAvailable MCP tools:");
    console.log(JSON.stringify(tools.tools, null, 2));
    console.log("\nTesting get_menu for R001...");

const menuResult = await client.callTool({
  name: "get_menu",
  arguments: {
    restaurantId: "R001",
  },
});

console.log("\nRestaurant menu result:");
console.log(JSON.stringify(menuResult, null, 2));

    console.log("\nTesting search_restaurants for Pune...");

    const result = await client.callTool({
      name: "search_restaurants",
      arguments: {
        city: "Pune",
      },
    });

    console.log("\nRestaurant search result:");
    console.log(JSON.stringify(result, null, 2));
    console.log("\nTesting add_to_cart...");

const cartResult = await client.callTool({
  name: "add_to_cart",
  arguments: {
    dishId: "D0001",
    quantity: 1,
  },
});

console.log("\nAdd to cart result:");
console.log(JSON.stringify(cartResult, null, 2));
console.log("\nTesting view_cart...");

const viewCartResult = await client.callTool({
  name: "view_cart",
  arguments: {},
});

console.log("\nView cart result:");
console.log(JSON.stringify(viewCartResult, null, 2));
console.log("\nTesting preview_order...");

const previewResult = await client.callTool({
  name: "preview_order",
  arguments: {
    deliveryAddress: "Test delivery address, Bengaluru",
    deliveryLatitude: 13.04221,
    deliveryLongitude: 77.61355,
  },
});

console.log("\nOrder preview result:");
console.log(JSON.stringify(previewResult, null, 2));
  } catch (error) {
    console.error("MCP test failed:", error);
    process.exitCode = 1;
  } finally {
    await client.close().catch(() => undefined);
    await transport.close().catch(() => undefined);
  }
}

main();
