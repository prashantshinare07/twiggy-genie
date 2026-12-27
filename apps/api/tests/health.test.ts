import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/server.js";

describe("API Health Checks", () => {
  it("should return API running status", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      status: "running",
    });
  });

  it("should return welcome message", async () => {
    const response = await request(app).get("/");

    expect(response.status).toBe(200);
    expect(response.body.message).toBe(
      "Welcome to Twiggy Genie API!"
    );
  });
});