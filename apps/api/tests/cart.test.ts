
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockQuery, mockClientQuery, mockRelease } = vi.hoisted(() => ({
    mockQuery: vi.fn(),
    mockClientQuery: vi.fn(),
    mockRelease: vi.fn(),
  }));

  vi.mock("../src/config/database.js", () => ({
    pool: {
      query: mockQuery,
      connect: vi.fn().mockResolvedValue({
        query: mockClientQuery,
        release: mockRelease,
      }),
    },
  }));

import request from "supertest";
import app from "../src/server.js";

const token = jwt.sign(
  { userId: "test-user" },
  process.env.JWT_SECRET as string
);

describe("Cart API Authentication", () => {
  it.each([
    ["GET", "/api/cart"],
    ["POST", "/api/cart/items"],
    ["PATCH", "/api/cart/items/D0001"],
    ["DELETE", "/api/cart/items/D0001"],
    ["DELETE", "/api/cart"],
  ] as const)(
    "should reject unauthenticated %s %s requests",
    async (method, endpoint) => {
      const response =
        method === "GET"
          ? await request(app).get(endpoint)
          : method === "POST"
            ? await request(app).post(endpoint).send({
                dishId: "D0001",
                quantity: 1,
              })
            : method === "PATCH"
              ? await request(app).patch(endpoint).send({
                  quantity: 2,
                })
              : await request(app).delete(endpoint);

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    }
  );
});

describe("Cart Invalid Token", () => {
  it("should reject an invalid token", async () => {
    const response = await request(app)
      .get("/api/cart")
      .set("Authorization", "Bearer invalid-token");

    expect(response.status).toBe(401);
  });
});

describe("Cart Quantity Validation", () => {
  it.each([0, -1, 1.5, 21, 100])(
    "should reject invalid quantity: %s",
    async (quantity) => {
      const response = await request(app)
        .patch("/api/cart/items/D0001")
        .set("Authorization", `Bearer ${token}`)
        .send({ quantity });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe(
        "Quantity must be between 1 and 20"
      );
    }
  );
});

describe("Get Cart API", () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it("should return cart items and calculate subtotal", async () => {
    mockQuery.mockResolvedValue({
      rows: [
        {
          cart_id: 1,
          restaurant_id: "R005",
          restaurant_name: "Tadka Junction 5",
          cart_item_id: 10,
          dish_id: "D0001",
          dish_name: "Gulab Jamun",
          price: "151",
          quantity: 2,
          item_total: "302",
        },
        {
          cart_id: 1,
          restaurant_id: "R005",
          restaurant_name: "Tadka Junction 5",
          cart_item_id: 11,
          dish_id: "D0002",
          dish_name: "Rasmalai",
          price: "100",
          quantity: 1,
          item_total: "100",
        },
      ],
    });

    const response = await request(app)
      .get("/api/cart")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.items).toHaveLength(2);
    expect(response.body.subtotal).toBe(402);
    expect(response.body.items[0].dishName).toBe("Gulab Jamun");
  });

  it("should return an empty cart when no cart exists", async () => {
    mockQuery.mockResolvedValue({
      rows: [],
    });

    const response = await request(app)
      .get("/api/cart")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.items).toEqual([]);
    expect(response.body.subtotal).toBe(0);
  });
});
describe("Update Cart API", () => {
    beforeEach(() => {
      mockQuery.mockReset();
    });
  
    it("should update cart item quantity successfully", async () => {
      mockQuery.mockResolvedValue({
        rows: [
          {
            id: 10,
            dish_id: "D0001",
            quantity: 3,
          },
        ],
      });
  
      const response = await request(app)
        .patch("/api/cart/items/D0001")
        .set("Authorization", `Bearer ${token}`)
        .send({ quantity: 3 });
  
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Cart quantity updated");
      expect(response.body.item.quantity).toBe(3);
    });
  
    it("should return 404 when cart item does not exist", async () => {
      mockQuery.mockResolvedValue({
        rows: [],
      });
  
      const response = await request(app)
        .patch("/api/cart/items/D9999")
        .set("Authorization", `Bearer ${token}`)
        .send({ quantity: 2 });
  
      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Cart item not found");
    });
  });
  describe("Remove Cart Item API", () => {
    beforeEach(() => {
      mockQuery.mockReset();
    });
  
    it("should remove cart item successfully", async () => {
      mockQuery.mockResolvedValue({
        rows: [{ id: 10 }],
      });
  
      const response = await request(app)
        .delete("/api/cart/items/D0001")
        .set("Authorization", `Bearer ${token}`);
  
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Dish removed from cart");
    });
  
    it("should return 404 when cart item does not exist", async () => {
      mockQuery.mockResolvedValue({
        rows: [],
      });
  
      const response = await request(app)
        .delete("/api/cart/items/D9999")
        .set("Authorization", `Bearer ${token}`);
  
      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Cart item not found");
    });
  });
  describe("Clear Cart API", () => {
    beforeEach(() => {
      mockClientQuery.mockReset();
      mockRelease.mockReset();
    });
  
    it("should clear cart items successfully", async () => {
      mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 1 }] }) // SELECT cart
        .mockResolvedValueOnce({
          rows: [{ id: 10 }, { id: 11 }],
          rowCount: 2,
        }) // DELETE items
        .mockResolvedValueOnce({ rows: [] }) // UPDATE cart
        .mockResolvedValueOnce({ rows: [] }); // COMMIT
  
      const response = await request(app)
        .delete("/api/cart")
        .set("Authorization", `Bearer ${token}`);
  
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Cart cleared successfully");
      expect(response.body.deletedItems).toBe(2);
  
      expect(mockClientQuery).toHaveBeenCalledWith("BEGIN");
      expect(mockClientQuery).toHaveBeenCalledWith("COMMIT");
      expect(mockRelease).toHaveBeenCalled();
    });
  
    it("should handle an already empty cart", async () => {
      mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // SELECT cart
        .mockResolvedValueOnce({ rows: [] }); // COMMIT
  
      const response = await request(app)
        .delete("/api/cart")
        .set("Authorization", `Bearer ${token}`);
  
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Your cart is already empty");
      expect(response.body.deletedItems).toBe(0);
  
      expect(mockClientQuery).toHaveBeenCalledWith("COMMIT");
      expect(mockRelease).toHaveBeenCalled();
    });
  });
  describe("Add to Cart Validation", () => {
    beforeEach(() => {
      mockClientQuery.mockReset();
      mockRelease.mockReset();
    });
  
    it("should reject an invalid dish ID", async () => {
      const response = await request(app)
        .post("/api/cart/items")
        .set("Authorization", `Bearer ${token}`)
        .send({
          dishId: "INVALID",
          quantity: 1,
        });
  
      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Invalid cart details");
    });
  
    it("should return 404 when dish does not exist", async () => {
      mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }); // Find dish
  
      const response = await request(app)
        .post("/api/cart/items")
        .set("Authorization", `Bearer ${token}`)
        .send({
          dishId: "D9999",
          quantity: 1,
        });
  
      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Dish not found");
      expect(mockClientQuery).toHaveBeenCalledWith("ROLLBACK");
      expect(mockRelease).toHaveBeenCalled();
    });
    it("should reject adding items from a closed restaurant", async () => {
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: "D0001",
                restaurant_id: "R005",
                name: "Gulab Jamun",
                price: 151,
                is_open: false,
              },
            ],
          }); // Find dish
      
        const response = await request(app)
          .post("/api/cart/items")
          .set("Authorization", `Bearer ${token}`)
          .send({
            dishId: "D0001",
            quantity: 1,
          });
      
        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Restaurant is currently closed");
      
        expect(mockClientQuery).toHaveBeenCalledWith("ROLLBACK");
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should add a dish to cart successfully", async () => {
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: "D0001",
                restaurant_id: "R005",
                name: "Gulab Jamun",
                price: 151,
                is_open: true,
              },
            ],
          }) // Find dish
          .mockResolvedValueOnce({
            rows: [{ id: 1, restaurant_id: "R005" }],
          }) // Insert/update cart
          .mockResolvedValueOnce({ rows: [] }) // Check existing items
          .mockResolvedValueOnce({ rows: [] }) // Update empty cart
          .mockResolvedValueOnce({ rows: [] }) // Update cart
          .mockResolvedValueOnce({
            rows: [
              {
                id: 10,
                dish_id: "D0001",
                quantity: 2,
              },
            ],
          }) // Insert cart item
          .mockResolvedValueOnce({ rows: [] }); // COMMIT
      
        const response = await request(app)
          .post("/api/cart/items")
          .set("Authorization", `Bearer ${token}`)
          .send({
            dishId: "D0001",
            quantity: 2,
          });
      
        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Dish added to cart");
        expect(response.body.item).toEqual({
          id: 10,
          dish_id: "D0001",
          quantity: 2,
        });
      
        expect(mockClientQuery).toHaveBeenCalledWith("BEGIN");
        expect(mockClientQuery).toHaveBeenCalledWith("COMMIT");
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should reject when dish quantity exceeds 20", async () => {
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: "D0001",
                restaurant_id: "R005",
                name: "Gulab Jamun",
                price: 151,
                is_open: true,
              },
            ],
          }) // Find dish
          .mockResolvedValueOnce({
            rows: [{ id: 1, restaurant_id: "R005" }],
          }) // Cart
          .mockResolvedValueOnce({
            rows: [{ id: 10 }],
          }) // Existing cart items
          .mockResolvedValueOnce({ rows: [] }) // Update cart
          .mockResolvedValueOnce({
            rows: [
              {
                id: 10,
                dish_id: "D0001",
                quantity: 21,
              },
            ],
          }); // Insert/update cart item
      
        const response = await request(app)
          .post("/api/cart/items")
          .set("Authorization", `Bearer ${token}`)
          .send({
            dishId: "D0001",
            quantity: 2,
          });
      
        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
          "Maximum quantity per dish is 20"
        );
      
        expect(mockClientQuery).toHaveBeenCalledWith("ROLLBACK");
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should reject adding a dish from a different restaurant", async () => {
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: "D0001",
                restaurant_id: "R006",
                name: "Gulab Jamun",
                price: 151,
                is_open: true,
              },
            ],
          }) // Find dish
          .mockResolvedValueOnce({
            rows: [{ id: 1, restaurant_id: "R005" }],
          }) // Existing cart belongs to R005
          .mockResolvedValueOnce({
            rows: [{ id: 10 }],
          }); // Cart already contains dishes
      
        const response = await request(app)
          .post("/api/cart/items")
          .set("Authorization", `Bearer ${token}`)
          .send({
            dishId: "D0001",
            quantity: 1,
          });
      
        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
          "Your cart already contains dishes from another restaurant. Clear it before switching restaurants."
        );
      
        expect(mockClientQuery).toHaveBeenCalledWith("ROLLBACK");
        expect(mockRelease).toHaveBeenCalled();
      });
  });