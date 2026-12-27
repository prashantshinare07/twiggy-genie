
import dotenv from "dotenv";

dotenv.config();

const API_BASE_URL =
  process.env.API_BASE_URL || "http://localhost:4000";

let cachedToken: string | null = null;

export async function getAuthToken(): Promise<string> {
  if (cachedToken) {
    return cachedToken;
  }

  const email = process.env.MCP_TEST_EMAIL;
  const password = process.env.MCP_TEST_PASSWORD;

  if (!email || !password) {
    throw new Error("MCP test account credentials are missing.");
  }

  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  const result = await response.json();

if (!response.ok) {
  throw new Error(
    `Login failed (${response.status}): ${result.message || "Unknown error"}`
  );
}

if (!result.token || typeof result.token !== "string") {
  throw new Error("Login succeeded, but the API did not return a valid token.");
}

  cachedToken = result.token;

  return cachedToken as string;
}

export { API_BASE_URL };
