import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockQuery } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
}));

vi.mock("../src/config/database.js", () => ({
  pool: {
    query: mockQuery,
  },
}));

import request from "supertest";
import app from "../src/server.js";

describe("Restaurant API", () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it("should return restaurants filtered by Pune", async () => {
    mockQuery.mockResolvedValue({
      rows: [
        {
          id: "R005",
          name: "Tadka Junction 5",
          city: "Pune",
          cuisine: "Street Food",
          rating: 4.8,
        },
      ],
    });

    const response = await request(app)
      .get("/api/restaurants")
      .query({ city: "Pune" });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.count).toBe(1);
    expect(response.body.restaurants[0].city).toBe("Pune");

    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("LOWER(city) = LOWER($1)"),
      ["Pune"]
    );
  });

  it("should return an empty list when no restaurants match", async () => {
    mockQuery.mockResolvedValue({
      rows: [],
    });

    const response = await request(app)
      .get("/api/restaurants")
      .query({ city: "Unknown City" });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
    expect(response.body.restaurants).toEqual([]);
  });
});