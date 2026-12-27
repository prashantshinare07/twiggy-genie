
import "dotenv/config";

import express from "express";
import cors from "cors";

import { connectToMcpServer } from "./mcp.js";
import { createGenieChat } from "./chat.js";

async function main(): Promise<void> {
  let mcpClient:
    | Awaited<ReturnType<typeof connectToMcpServer>>["client"]
    | undefined;

  try {
    console.log("Starting Twiggy Genie...");

    const connection = await connectToMcpServer();
    mcpClient = connection.client;

    const sendMessage = createGenieChat(
      connection.client,
      connection.tools
    );

    const app = express();

    app.use(cors());
    app.use(express.json());

    app.get("/health", (_req, res) => {
      res.json({
        success: true,
        message: "Twiggy Genie Agent is running.",
      });
    });

    app.post("/chat", async (req, res) => {
      const message = req.body?.message;

      if (typeof message !== "string" || !message.trim()) {
        res.status(400).json({
          success: false,
          message: "Please provide a valid message.",
        });
        return;
      }

      try {
        const reply = await sendMessage(message.trim());

        res.json({
          success: true,
          reply,
        });
      } catch (error) {
        console.error("Genie chat error:", error);

        const errorMessage =
          error instanceof Error
            ? error.message
            : "Unknown error.";

        const isQuotaError =
          /quota|resource_exhausted/i.test(errorMessage) ||
          (typeof error === "object" &&
            error !== null &&
            "status" in error &&
            error.status === 429);

        res.status(isQuotaError ? 429 : 500).json({
          success: false,
          message: isQuotaError
            ? "Genie's AI request limit has been reached. Please try again later."
            : "Genie could not process your message.",
        });
      }
    });

    const port = Number(process.env.AGENT_PORT) || 3001;

    const server = app.listen(port, () => {
      console.log("Connected to Twiggy MCP Server.");
      console.log(`Twiggy Genie Agent running at http://localhost:${port}`);
      console.log("Chat endpoint: POST /chat");
    });

    const shutdown = () => {
      server.close(async () => {
        if (mcpClient) {
          await mcpClient.close();
          console.log("MCP connection closed.");
        }

        process.exit(0);
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    console.error("\nTwiggy Genie failed:", error);

    if (mcpClient) {
      await mcpClient.close();
    }

    process.exitCode = 1;
  }
}

main();
