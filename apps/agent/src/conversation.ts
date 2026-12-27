
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import type { FunctionDeclaration } from "@google/genai";
import type { Client } from "@modelcontextprotocol/client";
import { GENIE_INSTRUCTIONS } from "./instructions.js";
import { createGeminiTools } from "./gemini.js";
import { executeMcpTool } from "./tool-executor.js";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  throw new Error("GEMINI_API_KEY is missing from the .env file.");
}

const ai = new GoogleGenAI({ apiKey });

const PROTECTED_TOOLS = ["place_order", "cancel_order"];

export async function startConversation(
  client: Client,
  mcpTools: Parameters<typeof createGeminiTools>[0]
): Promise<void> {
  const toolDeclarations: FunctionDeclaration[] =
    createGeminiTools(mcpTools);

  const chat = ai.chats.create({
    model: "gemini-3.1-flash-lite",
    config: {
      systemInstruction: GENIE_INSTRUCTIONS,
      tools: [
        {
          functionDeclarations: toolDeclarations,
        },
      ],
    },
  });

  console.log("\n==================================");
  console.log("       TWIGGY GENIE ASSISTANT");
  console.log("==================================");
  console.log("Ask me about restaurants, menus and food ordering.");
  console.log("Type 'exit' to close the assistant.\n");

  const readline = await import("node:readline/promises");
  const terminal = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true,
  });

  process.stdin.resume();

  try {
    while (true) {
      const message = await terminal.question("\nYou: ");
      const userMessage = message.trim();

      if (!userMessage) {
        continue;
      }

      if (userMessage.toLowerCase() === "exit") {
        console.log("\nGenie: Goodbye! Have a great day.");
        break;
      }

      try {
        let response = await chat.sendMessage({
          message: userMessage,
        });

        let toolRounds = 0;

        while (response.functionCalls?.length && toolRounds < 8) {
          toolRounds++;

          const functionResponses = [];

          for (const functionCall of response.functionCalls) {
            const toolName = functionCall.name;
            const args = functionCall.args ?? {};

            if (!toolName) {
              continue;
            }

            console.log(`\nGenie is using: ${toolName}`);

            const asksForMenu =
              /\b(menu|menus|dish|dishes|food items|ingredients|specials)\b/i.test(
                userMessage
              );

            if (toolName === "get_menu" && !asksForMenu) {
              functionResponses.push({
                functionResponse: {
                  name: toolName,
                  response: {
                    success: false,
                    message:
                      "Menu lookup is not needed for this request. Use restaurant search results to answer.",
                  },
                },
              });

              continue;
            }

            if (PROTECTED_TOOLS.includes(toolName)) {
              functionResponses.push({
                functionResponse: {
                  name: toolName,
                  response: {
                    success: false,
                    message:
                      "This action is disabled until direct user confirmation is implemented. Show the user the relevant order details first.",
                  },
                },
              });

              continue;
            }

            try {
              const result = await executeMcpTool(
                client,
                toolName,
                args as Record<string, unknown>
              );

              functionResponses.push({
                functionResponse: {
                  name: toolName,
                  response: {
                    result,
                  },
                },
              });
            } catch (error) {
              const errorMessage =
                error instanceof Error
                  ? error.message
                  : "Unknown tool execution error.";

              functionResponses.push({
                functionResponse: {
                  name: toolName,
                  response: {
                    success: false,
                    error: errorMessage,
                  },
                },
              });
            }
          }

          if (functionResponses.length === 0) {
            break;
          }

          response = await chat.sendMessage({
            message: functionResponses,
          });
        }

        const answer = response.text;

        if (answer) {
          console.log(`\nGenie: ${answer}`);
        } else {
          console.log(
            "\nGenie: I couldn't generate a response. Please try again."
          );
        }

        if (toolRounds >= 8 && response.functionCalls?.length) {
          console.log(
            "\nGenie: I reached the tool-call limit for this request."
          );
        }
      } catch (error) {
        const errorMessage =
          error instanceof Error
            ? error.message
            : String(error);

        const status =
          typeof error === "object" &&
          error !== null &&
          "status" in error
            ? (error as { status?: number }).status
            : undefined;

        if (
          status === 429 ||
          /quota|resource_exhausted/i.test(errorMessage)
        ) {
          console.log(
            "\nGenie: Sorry, my AI request limit has been reached. Please try again when the Gemini quota resets."
          );
        } else {
          console.error("\nGenie encountered an error:", errorMessage);
          console.log(
            "Genie: Something went wrong. Please try again."
          );
        }
      }
    }
  } finally {
    terminal.close();
  }
}
