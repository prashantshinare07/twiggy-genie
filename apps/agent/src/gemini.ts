
import {
    FunctionDeclaration,
    GoogleGenAI,
  } from "@google/genai";
  import type { Tool } from "@modelcontextprotocol/client";
  import { GENIE_INSTRUCTIONS } from "./instructions.js";
  
  export function createGeminiTools(
    mcpTools: Tool[]
  ): FunctionDeclaration[] {
    return mcpTools.map((tool) => ({
      name: tool.name,
      description: tool.description ?? "",
      parametersJsonSchema: tool.inputSchema,
    }));
  }
  
  const apiKey = process.env.GEMINI_API_KEY;
  
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing.");
  }
  
  const ai = new GoogleGenAI({ apiKey });
  
  export async function askGemini(
    message: string,
    toolDeclarations: FunctionDeclaration[]
  ) {
    return ai.models.generateContent({
      model: "gemini-3.1-flash-lite",
      contents: message,
      config: {
        systemInstruction: GENIE_INSTRUCTIONS,
        tools: [
          {
            functionDeclarations: toolDeclarations,
          },
        ],
      },
    });
  }
  