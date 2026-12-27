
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

const PROTECTED_TOOLS = [
  "place_order",
  "confirm_order_preview",
  "cancel_order",
];

type PendingOrder =
  | {
      stage: "preview";
      previewId: string;
      total: number;
      requiresConfirmation: boolean;
    }
  | {
      stage: "final";
      previewId: string;
      confirmationId: string;
      total: number;
    }
  | null;

function isYes(message: string): boolean {
  return /^\s*(yes|yeah|yep|sure|confirm|confirmed|proceed|go ahead|place it|place order)\b/i.test(
    message
  );
}

function isNo(message: string): boolean {
  return /^\s*(no|nope|don't|do not|cancel|stop|keep it)\b/i.test(
    message
  );
}

function readToolJson(
  result: Awaited<ReturnType<typeof executeMcpTool>>
): Record<string, unknown> {
  if (result.isError) {
    throw new Error("The MCP tool returned an error.");
  }

  const content = result.content.find(
    (item) => item.type === "text"
  );

  if (!content || content.type !== "text") {
    throw new Error("The tool returned no readable response.");
  }

  const parsed: unknown = JSON.parse(content.text);

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid tool response.");
  }

  return parsed as Record<string, unknown>;
}

export function createGenieChat(
  client: Client,
  mcpTools: Parameters<typeof createGeminiTools>[0]
) {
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

  let pendingOrder: PendingOrder = null;
  let pendingCartClearConfirmation = false;
  let pendingCancelArgs: Record<string, unknown> | null = null;

  return async function sendMessage(
    userMessage: string
  ): Promise<string> {
    // Handle order approval outside Gemini.
    if (pendingOrder) {
      if (isNo(userMessage)) {
        pendingOrder = null;

        return "Okay. Your order has not been placed. Your cart remains unchanged.";
      }

      if (!isYes(userMessage)) {
        return "Please reply yes to approve the displayed order, or no to cancel it. No order has been placed.";
      }

      const currentOrder = pendingOrder;

      // Prevent another request from processing the same approval.
      pendingOrder = null;

      try {
        if (currentOrder.stage === "preview") {
          if (currentOrder.requiresConfirmation) {
            const result = await executeMcpTool(
              client,
              "confirm_order_preview",
              {
                previewId: currentOrder.previewId,
                userConfirmed: true,
              },
              { userApproved: true }
            );

            const data = readToolJson(result);

            if (
              data.success !== true ||
              typeof data.confirmationId !== "string"
            ) {
              throw new Error(
                typeof data.message === "string"
                  ? data.message
                  : "Additional order confirmation failed."
              );
            }

            pendingOrder = {
              stage: "final",
              previewId: currentOrder.previewId,
              confirmationId: data.confirmationId,
              total: currentOrder.total,
            };

            return (
              `Your order total is ₹${currentOrder.total}. ` +
              "The additional confirmation has been generated. " +
              "Do you approve placing this order?"
            );
          }

          const result = await executeMcpTool(
            client,
            "place_order",
            {
              previewId: currentOrder.previewId,
              userConfirmed: true,
            },
            { userApproved: true }
          );

          const data = readToolJson(result);

          if (data.success !== true) {
            throw new Error(
              typeof data.message === "string"
                ? data.message
                : "Order placement failed."
            );
          }

          return `Your order has been placed successfully. ${JSON.stringify(
            data.order ?? data
          )}`;
        }

        const result = await executeMcpTool(
          client,
          "place_order",
          {
            previewId: currentOrder.previewId,
            confirmationId: currentOrder.confirmationId,
            userConfirmed: true,
          },
          { userApproved: true }
        );

        const data = readToolJson(result);

        if (data.success !== true) {
          throw new Error(
            typeof data.message === "string"
              ? data.message
              : "Order placement failed."
          );
        }

        return `Your order has been placed successfully. ${JSON.stringify(
          data.order ?? data
        )}`;
      } catch (error) {
        return `I couldn't complete your order: ${
          error instanceof Error
            ? error.message
            : "Unknown error"
        }. Please check your cart before trying again.`;
      }
    }

    // Handle pending cart-clear confirmation.
    let messageToSend = userMessage;
    let cartWasClearedThisTurn = false;
    let cartClearDeclinedThisTurn = false;

    if (pendingCartClearConfirmation) {
      if (isNo(userMessage)) {
        pendingCartClearConfirmation = false;
        cartClearDeclinedThisTurn = true;

        messageToSend =
          `${userMessage}\n\nThe user declined clearing the cart. ` +
          "Keep the cart unchanged.";
      } else if (isYes(userMessage)) {
        pendingCartClearConfirmation = false;

        try {
          const result = await executeMcpTool(
            client,
            "clear_cart",
            { userConfirmed: true }
          );

          if (result.isError) {
            throw new Error("The cart could not be cleared.");
          }

          cartWasClearedThisTurn = true;

          messageToSend =
            `${userMessage}\n\nThe user confirmed clearing the cart. ` +
            `The clear_cart tool has already executed. Result: ${JSON.stringify(result)}. ` +
            "Do not call clear_cart again.";
        } catch (error) {
          messageToSend =
            `${userMessage}\n\nCart clearing failed: ${
              error instanceof Error
                ? error.message
                : "Unknown error"
            }. Do not claim that the cart was cleared.`;
        }
      } else {
        return "Do you want to clear your existing cart? Please reply yes or no.";
      }
    }

    // Handle pending cancellation confirmation.
    if (pendingCancelArgs) {
      if (isNo(userMessage)) {
        pendingCancelArgs = null;
        return "Okay. Your order cancellation was not performed.";
      }

      if (!isYes(userMessage)) {
        return "Please reply yes to confirm order cancellation, or no to keep the order.";
      }

      const args = pendingCancelArgs;
      pendingCancelArgs = null;

      try {
        const result = await executeMcpTool(
          client,
          "cancel_order",
          {
            ...args,
            userConfirmed: true,
          },
          { userApproved: true }
        );

        return `Cancellation result: ${JSON.stringify(result)}`;
      } catch (error) {
        return `I couldn't cancel the order: ${
          error instanceof Error
            ? error.message
            : "Unknown error"
        }.`;
      }
    }

    let response = await chat.sendMessage({
      message: messageToSend,
    });

    let toolRounds = 0;

    while (response.functionCalls?.length && toolRounds < 8) {
      toolRounds++;

      console.log(`Gemini tool round: ${toolRounds}`);

      console.log(
        "Requested tools:",
        response.functionCalls.map((call) => call.name)
      );

      const functionResponses = [];

      for (const functionCall of response.functionCalls) {
        const toolName = functionCall.name;
        const args = (functionCall.args ?? {}) as Record<
          string,
          unknown
        >;

        if (!toolName) continue;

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
                  "Menu lookup is not needed for this request.",
              },
            },
          });

          continue;
        }

        // Gemini cannot authorize protected actions by itself.
        if (PROTECTED_TOOLS.includes(toolName)) {
          if (toolName === "cancel_order") {
            pendingCancelArgs = args;

            functionResponses.push({
              functionResponse: {
                name: toolName,
                response: {
                  success: false,
                  confirmationRequired: true,
                  message:
                    "Ask the user to explicitly confirm cancellation. Do not execute the cancellation yet.",
                },
              },
            });

            continue;
          }

          functionResponses.push({
            functionResponse: {
              name: toolName,
              response: {
                success: false,
                confirmationRequired: true,
                message:
                  "Order placement and preview confirmation are controlled by the application. Never execute these tools directly. Ask the user for approval of the displayed preview.",
              },
            },
          });

          continue;
        }

        // Cart clearing also requires explicit user confirmation.
        if (toolName === "clear_cart") {
          if (cartWasClearedThisTurn) {
            functionResponses.push({
              functionResponse: {
                name: toolName,
                response: {
                  success: true,
                  message: "The cart was already cleared this turn.",
                },
              },
            });

            continue;
          }

          if (cartClearDeclinedThisTurn) {
            functionResponses.push({
              functionResponse: {
                name: toolName,
                response: {
                  success: false,
                  message: "The user declined. Keep the cart unchanged.",
                },
              },
            });

            continue;
          }

          pendingCartClearConfirmation = true;

          functionResponses.push({
            functionResponse: {
              name: toolName,
              response: {
                success: false,
                confirmationRequired: true,
                message:
                  "Ask the user whether they want to clear the cart. Do not execute this tool yet.",
              },
            },
          });

          continue;
        }

        // Execute each ordinary tool exactly once.
        try {
          console.log(`Executing MCP tool: ${toolName}`);
          console.log("Tool arguments:", args);

          const result = await executeMcpTool(
            client,
            toolName,
            args
          );

          // Save a successful order preview for the approval flow.
          if (toolName === "preview_order" && !result.isError) {
            const preview = readToolJson(result);

            if (
              preview.success === true &&
              typeof preview.previewId === "string" &&
              typeof preview.total === "number"
            ) {
              pendingOrder = {
                stage: "preview",
                previewId: preview.previewId,
                total: preview.total,
                requiresConfirmation:
                  preview.requiresConfirmation === true,
              };
            }
          }

          functionResponses.push({
            functionResponse: {
              name: toolName,
              response: result,
            },
          });
        } catch (error) {
          console.error(
            `Tool execution failed: ${toolName}`,
            error
          );

          functionResponses.push({
            functionResponse: {
              name: toolName,
              response: {
                success: false,
                message:
                  error instanceof Error
                    ? error.message
                    : "Tool execution failed.",
              },
            },
          });
        }
      }

      if (functionResponses.length === 0) break;

      response = await chat.sendMessage({
        message: functionResponses,
      });
    }

    const finalResponse =
      response.text ||
      "I couldn't generate a response. Please try again.";

    console.log("Genie response:", finalResponse);

    return finalResponse;
  };
}
