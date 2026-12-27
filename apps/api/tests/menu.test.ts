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

describe("Menu API", () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it("should return restaurant menu successfully", async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: "R005",
            name: "Tadka Junction 5",
            is_open: true,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: "D001",
            name: "Gulab Jamun",
            restaurant_id: "R005",
            veg_type: "veg",
            price: 151,
            rating: 4.8,
          },
        ],
      });

    const response = await request(app)
      .get("/api/restaurants/R005/menu");

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.restaurant.name).toBe("Tadka Junction 5");
    expect(response.body.count).toBe(1);
    expect(response.body.dishes[0].name).toBe("Gulab Jamun");
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });

  it("should return 404 when restaurant does not exist", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [],
    });

    const response = await request(app)
      .get("/api/restaurants/INVALID/menu");

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe("Restaurant not found");
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });
});