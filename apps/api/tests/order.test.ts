
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { trackOrder } from "../src/controllers/tracking.controller.js";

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
describe("Order Preview API Authentication", () => {
    it("should reject requests without an authentication token", async () => {
      const response = await request(app)
        .post("/api/orders/preview")
        .send({
          deliveryAddress: "Shaniwar Wada, Pune, Maharashtra",
          deliveryLatitude: 18.5196,
          deliveryLongitude: 73.8553,
        });
  
      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });
  });

const token = jwt.sign(
  { userId: "test-user" },
  process.env.JWT_SECRET as string
);
describe("Order Preview Validation", () => {
    it("should reject invalid delivery details", async () => {
      const response = await request(app)
        .post("/api/orders/preview")
        .set("Authorization", `Bearer ${token}`)
        .send({
          deliveryAddress: "Pune",
          deliveryLatitude: 200,
          deliveryLongitude: 300,
        });
  
      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Invalid delivery details");
    });
  });
  describe("Order Preview API", () => {
    beforeEach(() => {
      mockQuery.mockReset();
    });
  
    it("should reject order preview when cart is empty", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });
  
      const response = await request(app)
        .post("/api/orders/preview")
        .set("Authorization", `Bearer ${token}`)
        .send({
          deliveryAddress: "Shaniwar Wada, Pune, Maharashtra",
          deliveryLatitude: 18.5196,
          deliveryLongitude: 73.8553,
        });
  
      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    
      expect(response.body.message).toBe("Your cart is empty");
    });

    it("should successfully create an order preview", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            cart_id: 1,
            restaurant_id: "R005",
            restaurant_name: "Coastal Point 47",
            restaurant_lat: 18.5204,
            restaurant_lng: 73.8567,
            is_open: true,
            dish_id: "D0001",
            dish_name: "Gulab Jamun",
            price: 151,
            prep_minutes: 15,
            quantity: 2,
          },
        ],
      });

      mockClientQuery.mockReset();
      mockClientQuery.mockResolvedValue({ rows: [] });
      mockRelease.mockReset();

      const response = await request(app)
        .post("/api/orders/preview")
        .set("Authorization", `Bearer ${token}`)
        .send({
          deliveryAddress: "Shaniwar Wada, Pune, Maharashtra",
          deliveryLatitude: 18.5196,
          deliveryLongitude: 73.8553,
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Order preview created");
      expect(response.body.restaurant).toBe("Coastal Point 47");
      expect(response.body.items).toHaveLength(1);
      expect(response.body.subtotal).toBe(302);
      expect(response.body.total).toBe(
        302 + Math.max(0, Number(process.env.DELIVERY_FEE ?? 0))
      );
      expect(response.body.previewId).toBeDefined();
      expect(response.body.expiresInMinutes).toBe(10);
      expect(mockClientQuery).toHaveBeenCalledWith("BEGIN");
      expect(mockClientQuery).toHaveBeenCalledWith("COMMIT");
      expect(mockRelease).toHaveBeenCalled();
    });

    it("should return 500 when order preview database transaction fails", async () => {
        mockQuery.mockResolvedValueOnce({
          rows: [
            {
              cart_id: 1,
              restaurant_id: "R005",
              restaurant_name: "Coastal Point 47",
              restaurant_lat: 18.5204,
              restaurant_lng: 73.8567,
              is_open: true,
              dish_id: "D0001",
              dish_name: "Gulab Jamun",
              price: 151,
              prep_minutes: 15,
              quantity: 2,
            },
          ],
        });
  
        mockClientQuery.mockReset();
        mockClientQuery.mockRejectedValueOnce(
          new Error("Database connection failed")
        );
        mockRelease.mockReset();
  
        const response = await request(app)
          .post("/api/orders/preview")
          .set("Authorization", `Bearer ${token}`)
          .send({
            deliveryAddress: "Shaniwar Wada, Pune, Maharashtra",
            deliveryLatitude: 18.5196,
            deliveryLongitude: 73.8553,
          });
  
        expect(response.status).toBe(500);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
          "Unable to create order preview"
        );
        expect(mockClientQuery).toHaveBeenCalledWith("ROLLBACK");
        expect(mockRelease).toHaveBeenCalled();
      });
  
  });

  it("should reject order preview when restaurant is closed", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          cart_id: 1,
          restaurant_id: "R005",
          restaurant_name: "Coastal Point 47",
          restaurant_lat: 18.5204,
          restaurant_lng: 73.8567,
          is_open: false,
          dish_id: "D0001",
          dish_name: "Gulab Jamun",
          price: 151,
          prep_minutes: 15,
          quantity: 2,
        },
      ],
    });
  
    const response = await request(app)
      .post("/api/orders/preview")
      .set("Authorization", `Bearer ${token}`)
      .send({
        deliveryAddress: "Shaniwar Wada, Pune, Maharashtra",
        deliveryLatitude: 18.5196,
        deliveryLongitude: 73.8553,
      });
  
    expect(response.status).toBe(409);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe("Restaurant is currently closed");
  });
  describe("Order History API", () => {
    beforeEach(() => {
      mockQuery.mockReset();
    });
  
    it("should return the user's order history", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            id: "order-123",
            status: "confirmed",
            total_amount: 332,
            created_at: new Date(),
          },
        ],
      });
  
      const response = await request(app)
        .get("/api/orders")
        .set("Authorization", `Bearer ${token}`);
  
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.orders).toHaveLength(1);
      expect(response.body.orders[0].id).toBe("order-123");
    });
  });
  describe("Order Confirmation API Validation", () => {
    beforeEach(() => {
      mockQuery.mockReset();
      mockClientQuery.mockReset();
      mockRelease.mockReset();
    });
  
    it("should reject an invalid preview ID", async () => {
      const response = await request(app)
        .post("/api/orders/invalid-preview-id/confirm")
        .set("Authorization", `Bearer ${token}`);
  
      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });
  describe("Order Confirmation API", () => {
    beforeEach(() => {
      mockQuery.mockReset();
      mockClientQuery.mockReset();
      mockRelease.mockReset();
    });
  
    it("should return 404 when preview does not exist", async () => {
      mockClientQuery.mockResolvedValue({ rows: [] });
  
      const response = await request(app)
        .post("/api/orders/550e8400-e29b-41d4-a716-446655440000/confirm")
        .set("Authorization", `Bearer ${token}`);
  
      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(mockRelease).toHaveBeenCalled();
    });
    it("should reject an expired order preview", async () => {
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: "550e8400-e29b-41d4-a716-446655440000",
                expires_at: new Date(Date.now() - 60_000),
              },
            ],
          }) // Preview lookup
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
        const response = await request(app)
          .post("/api/orders/550e8400-e29b-41d4-a716-446655440000/confirm")
          .set("Authorization", `Bearer ${token}`);
      
        expect(response.status).toBe(410);
        expect(response.body.success).toBe(false);
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should return an existing active confirmation", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
        const confirmationId = "660e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: previewId,
                total: 332,
                expires_at: new Date(Date.now() + 5 * 60_000),
              },
            ],
          }) // Preview lookup
          .mockResolvedValueOnce({ rows: [] }) // Placed order lookup
          .mockResolvedValueOnce({
            rows: [{ id: confirmationId }],
          }) // Existing confirmation
          .mockResolvedValueOnce({ rows: [] }); // COMMIT
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/confirm`)
          .set("Authorization", `Bearer ${token}`);
      
        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe(
          "An active confirmation already exists"
        );
        expect(response.body.confirmationId).toBe(confirmationId);
        expect(response.body.expiresInMinutes).toBe(5);
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should create a new order confirmation", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: previewId,
                total: 332,
                expires_at: new Date(Date.now() + 5 * 60_000),
              },
            ],
          }) // Preview lookup
          .mockResolvedValueOnce({ rows: [] }) // Placed order lookup
          .mockResolvedValueOnce({ rows: [] }) // Existing confirmation lookup
          .mockResolvedValueOnce({ rows: [] }) // INSERT confirmation
          .mockResolvedValueOnce({ rows: [] }); // COMMIT
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/confirm`)
          .set("Authorization", `Bearer ${token}`);
      
        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.message).toBe("Order confirmation generated");
        expect(response.body.previewId).toBe(previewId);
        expect(response.body.confirmationId).toBeDefined();
        expect(response.body.total).toBe(332);
        expect(response.body.expiresInMinutes).toBe(5);
        expect(mockRelease).toHaveBeenCalled();
      });

      it("should reject an already-used order preview", async () => {
      
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [{
              id: previewId,
              total: 332,
              expires_at: new Date(Date.now() + 5 * 60_000),
            }],
          }) // Preview lookup
          .mockResolvedValueOnce({
            rows: [{ id: "order-123" }],
          }) // Existing placed order
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/confirm`)
          .set("Authorization", `Bearer ${token}`);
      
        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
          "This preview has already been used"
        );
        expect(mockRelease).toHaveBeenCalled();
      });
  });
  describe("Place Order API Validation", () => {
    it("should reject an invalid preview ID", async () => {
      const response = await request(app)
        .post("/api/orders/invalid-preview-id/place")
        .set("Authorization", `Bearer ${token}`)
        .send({});
  
      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Invalid preview ID");
    });
    it("should reject invalid confirmation details", async () => {
        const response = await request(app)
          .post("/api/orders/550e8400-e29b-41d4-a716-446655440000/place")
          .set("Authorization", `Bearer ${token}`)
          .send({
            confirmationId: "invalid-id",
          });
      
        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Invalid confirmation details");
      });
      it("should return 404 when order preview does not exist", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({ rows: [] }) // Preview lookup
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/place`)
          .set("Authorization", `Bearer ${token}`)
          .send({});
      
        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Order preview not found");
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should reject an expired order preview", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: previewId,
                expires_at: new Date(Date.now() - 60_000),
              },
            ],
          }) // Preview lookup
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/place`)
          .set("Authorization", `Bearer ${token}`)
          .send({});
      
        expect(response.status).toBe(410);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
          "Order preview has expired. Create a new preview."
        );
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should reject an already-used order preview", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: previewId,
                expires_at: new Date(Date.now() + 5 * 60_000),
              },
            ],
          }) // Preview lookup
          .mockResolvedValueOnce({
            rows: [{ id: "order-123" }],
          }) // Existing order
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/place`)
          .set("Authorization", `Bearer ${token}`)
          .send({});
      
        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Order has already been placed");
        expect(mockRelease).toHaveBeenCalled();

      });
      it("should reject order when restaurant is closed", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: previewId,
                expires_at: new Date(Date.now() + 5 * 60_000),
                restaurant_id: "R005",
              },
            ],
          }) // Preview lookup
          .mockResolvedValueOnce({ rows: [] }) // Existing order
          .mockResolvedValueOnce({
            rows: [{ id: "R005", is_open: false }],
          }) // Restaurant lookup
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/place`)
          .set("Authorization", `Bearer ${token}`)
          .send({});
      
        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Restaurant is currently closed");
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should reject order when cart does not exist", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: previewId,
                expires_at: new Date(Date.now() + 5 * 60_000),
                restaurant_id: "R005",
                cart_id: 1,
              },
            ],
          }) // Preview lookup
          .mockResolvedValueOnce({ rows: [] }) // Existing order
          .mockResolvedValueOnce({
            rows: [{ id: "R005", is_open: true }],
          }) // Restaurant lookup
          .mockResolvedValueOnce({ rows: [] }) // Cart lookup
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/place`)
          .set("Authorization", `Bearer ${token}`)
          .send({});
      
        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
          "Cart not found. Please create a new preview."
        );
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should reject order when preview items are missing", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: previewId,
                expires_at: new Date(Date.now() + 5 * 60_000),
                restaurant_id: "R005",
                cart_id: 1,
              },
            ],
          }) // Preview lookup
          .mockResolvedValueOnce({ rows: [] }) // Existing order
          .mockResolvedValueOnce({
            rows: [{ id: "R005", is_open: true }],
          }) // Restaurant lookup
          .mockResolvedValueOnce({
            rows: [{ id: 1 }],
          }) // Cart lookup
          .mockResolvedValueOnce({ rows: [] }) // Preview items
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/place`)
          .set("Authorization", `Bearer ${token}`)
          .send({});
      
        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe("Preview items are missing");
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should reject order when cart has changed after preview", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: previewId,
                expires_at: new Date(Date.now() + 5 * 60_000),
                restaurant_id: "R005",
                cart_id: 1,
              },
            ],
          }) // Preview lookup
          .mockResolvedValueOnce({ rows: [] }) // Existing order
          .mockResolvedValueOnce({
            rows: [{ id: "R005", is_open: true }],
          }) // Restaurant lookup
          .mockResolvedValueOnce({
            rows: [{ id: 1 }],
          }) // Cart lookup
          .mockResolvedValueOnce({
            rows: [
              {
                dish_id: "D001",
                quantity: 2,
                price: 151,
              },
            ],
          }) // Preview items
          .mockResolvedValueOnce({
            rows: [
              {
                dish_id: "D001",
                quantity: 1,
                price: 151,
              },
            ],
          }) // Current cart items
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/place`)
          .set("Authorization", `Bearer ${token}`)
          .send({});
      
        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
          "Your cart or menu prices have changed. Please create a new order preview."
        );
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should require explicit confirmation for orders above 2000", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: previewId,
                expires_at: new Date(Date.now() + 5 * 60_000),
                restaurant_id: "R005",
                cart_id: 1,
                total: 2500,
              },
            ],
          }) // Preview lookup
          .mockResolvedValueOnce({ rows: [] }) // Existing order
          .mockResolvedValueOnce({
            rows: [{ id: "R005", is_open: true }],
          }) // Restaurant lookup
          .mockResolvedValueOnce({
            rows: [{ id: 1 }],
          }) // Cart lookup
          .mockResolvedValueOnce({
            rows: [{ dish_id: "D001", quantity: 1, unit_price: 2500 }],
          }) // Preview items
          .mockResolvedValueOnce({
            rows: [{ dish_id: "D001", quantity: 1, price: 2500 }],
          }) // Current cart items
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/place`)
          .set("Authorization", `Bearer ${token}`)
          .send({});
      
        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
          "Explicit confirmation is required for orders above ₹2,000"
        );
        expect(mockRelease).toHaveBeenCalled();
      });
      it("should reject an invalid confirmation ID for orders above 2000", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
        const confirmationId = "660e8400-e29b-41d4-a716-446655440000";
      
        mockClientQuery
          .mockResolvedValueOnce({ rows: [] }) // BEGIN
          .mockResolvedValueOnce({
            rows: [
              {
                id: previewId,
                expires_at: new Date(Date.now() + 5 * 60_000),
                restaurant_id: "R005",
                cart_id: 1,
                total: 2500,
              },
            ],
          }) // Preview lookup
          .mockResolvedValueOnce({ rows: [] }) // Existing order
          .mockResolvedValueOnce({
            rows: [{ id: "R005", is_open: true }],
          }) // Restaurant lookup
          .mockResolvedValueOnce({
            rows: [{ id: 1 }],
          }) // Cart lookup
          .mockResolvedValueOnce({
            rows: [
              { dish_id: "D001", quantity: 1, unit_price: 2500 },
            ],
          }) // Preview items
          .mockResolvedValueOnce({
            rows: [{ dish_id: "D001", quantity: 1, price: 2500 }],
          }) // Current cart items
          .mockResolvedValueOnce({ rows: [] }) // Invalid confirmation lookup
          .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
        const response = await request(app)
          .post(`/api/orders/${previewId}/place`)
          .set("Authorization", `Bearer ${token}`)
          .send({ confirmationId });
      
        expect(response.status).toBe(403);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
          "Invalid, expired or already-used confirmation ID"
        );
        expect(mockRelease).toHaveBeenCalled();
      });
  });

  describe("Place Order API", () => {
    beforeEach(() => {
        mockQuery.mockReset();
        mockClientQuery.mockReset();
        mockRelease.mockReset();
      });
      it("should successfully place an order below 2000", async () => {
        const previewId = "550e8400-e29b-41d4-a716-446655440000";
        mockClientQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({
          rows: [
            {
              id: previewId,
              expires_at: new Date(Date.now() + 5 * 60_000),
              restaurant_id: "R005",
              cart_id: 1,
              total: 332,
              subtotal: 302,
              delivery_fee: 30,
              delivery_address: "Shaniwar Wada, Pune",
              estimated_delivery_minutes: 30,
            },
          ],
        }) // Preview lookup
        .mockResolvedValueOnce({ rows: [] }) // Existing order
        .mockResolvedValueOnce({
          rows: [{ id: "R005", is_open: true }],
        }) // Restaurant lookup
        .mockResolvedValueOnce({
          rows: [{ id: 1 }],
        }) // Cart lookup
        .mockResolvedValueOnce({
            rows: [
              {
                dish_id: "D001",
                dish_name: "Gulab Jamun",
                unit_price: 151,
                quantity: 2,
                line_total: 302,
              },
            ],
          }) // Preview items
          .mockResolvedValueOnce({
            rows: [
              {
                dish_id: "D001",
                quantity: 2,
                price: 151,
              },
            ],
          }) // Current cart items
          .mockResolvedValueOnce({
            rows: [
              {
                id: "order-123",
                status: "confirmed",
                total: 332,
                created_at: new Date(),
              },
            ],
          }) // Create order
          .mockResolvedValueOnce({ rows: [] }) // Insert order item
          .mockResolvedValueOnce({ rows: [] }) // Delete cart items
          .mockResolvedValueOnce({ rows: [] }) // Update cart
          .mockResolvedValueOnce({ rows: [] }); // COMMIT
          const response = await request(app)
          .post(`/api/orders/${previewId}/place`)
          .set("Authorization", `Bearer ${token}`)
          .send({});

          expect(response.status).toBe(201);
          expect(response.body.success).toBe(true);
          expect(response.body.message).toBe("Order placed successfully");
          expect(response.body.order.orderId).toBe("order-123");
          expect(response.body.order.total).toBe(332);
          expect(mockRelease).toHaveBeenCalled();
        });
        it("should return 500 when order placement database query fails", async () => {
            mockClientQuery.mockRejectedValueOnce(
              new Error("Database connection failed")
            );
          
            const previewId = "550e8400-e29b-41d4-a716-446655440000";
          
            const response = await request(app)
              .post(`/api/orders/${previewId}/place`)
              .set("Authorization", `Bearer ${token}`)
              .send({});
          
            expect(response.status).toBe(500);
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe("Unable to place order");
            expect(mockRelease).toHaveBeenCalled();
          });
    });

    describe("Order Tracking API", () => {
        beforeEach(() => {
          mockQuery.mockReset();
        });

        it("should return 401 when user is not authenticated", async () => {
            const req = {
              userId: undefined,
              params: {
                orderId: "123",
              },
            } as any;
          
            const res = {
              status: vi.fn().mockReturnThis(),
              json: vi.fn().mockReturnThis(),
            } as any;
          
            await trackOrder(req, res);
          
            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith({
              success: false,
              message: "Authentication required",
            });
          }); 
      
        it("should return 400 when order ID is invalid", async () => {
          const response = await request(app)
            .get("/api/orders/invalid/track")
            .set("Authorization", `Bearer ${token}`);
      
          expect(response.status).toBe(400);
          expect(response.body.success).toBe(false);
          expect(response.body.message).toBe("Invalid order ID");
        });
      
        it("should return 404 when order does not exist", async () => {
          mockQuery.mockResolvedValueOnce({ rows: [] });
      
          const response = await request(app)
            .get("/api/orders/123/track")
            .set("Authorization", `Bearer ${token}`);
      
          expect(response.status).toBe(404);
          expect(response.body.success).toBe(false);
        });
      
        it("should successfully track an existing order", async () => {
          mockQuery
            .mockResolvedValueOnce({
              rows: [{
                order_id: 123,
                status: "confirmed",
                subtotal: 302,
                delivery_fee: 30,
                total: 332,
                delivery_address: "Shaniwar Wada, Pune",
                estimated_delivery_minutes: 30,
                created_at: new Date(),
                updated_at: new Date(),
                restaurant_id: "R005",
                restaurant_name: "Coastal Point 47",
                restaurant_city: "Pune",
              }],
            })
            .mockResolvedValueOnce({
              rows: [{
                dish_id: "D001",
                dish_name: "Gulab Jamun",
                unit_price: 151,
                quantity: 2,
                line_total: 302,
              }],
            });
      
          const response = await request(app)
            .get("/api/orders/123/track")
            .set("Authorization", `Bearer ${token}`);
      
          expect(response.status).toBe(200);
          expect(response.body.success).toBe(true);
          expect(response.body.order.orderId).toBe(123);
          expect(response.body.order.total).toBe(332);
          expect(response.body.order.restaurant.name).toBe("Coastal Point 47");
          expect(response.body.order.items).toHaveLength(1);
          expect(response.body.order.items[0].dishName).toBe("Gulab Jamun");
        });
        it("should return 500 when tracking database query fails", async () => {
            mockQuery.mockRejectedValueOnce(
              new Error("Database connection failed")
            );
          
            const response = await request(app)
              .get("/api/orders/123/track")
              .set("Authorization", `Bearer ${token}`);
          
            expect(response.status).toBe(500);
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe("Unable to track order");
          });
      });
      describe("Order Cancellation API Validation", () => {
        it("should reject an invalid order ID", async () => {
          const response = await request(app)
            .patch("/api/orders/invalid/cancel")
            .set("Authorization", `Bearer ${token}`);
      
          expect(response.status).toBe(400);
          expect(response.body.success).toBe(false);
          expect(response.body.message).toBe("Invalid order ID");
        });
        describe("Order Cancellation API", () => {
            beforeEach(() => {
              mockClientQuery.mockReset();
              mockRelease.mockReset();
            });
          
            it("should return 404 when order does not exist", async () => {
              mockClientQuery
                .mockResolvedValueOnce({ rows: [] }) // BEGIN
                .mockResolvedValueOnce({ rows: [] }) // Order lookup
                .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
          
              const response = await request(app)
                .patch("/api/orders/123/cancel")
                .set("Authorization", `Bearer ${token}`);
          
              expect(response.status).toBe(404);
              expect(response.body.success).toBe(false);
              expect(response.body.message).toBe("Order not found");
              expect(mockRelease).toHaveBeenCalled();
            });
            it("should reject cancellation when order is already delivered", async () => {
                mockClientQuery
                  .mockResolvedValueOnce({ rows: [] }) // BEGIN
                  .mockResolvedValueOnce({
                    rows: [{ id: 123, status: "delivered" }],
                  }) // Order lookup
                  .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
              
                const response = await request(app)
                  .patch("/api/orders/123/cancel")
                  .set("Authorization", `Bearer ${token}`);
              
                expect(response.status).toBe(409);
                expect(response.body.success).toBe(false);
                expect(response.body.message).toContain("delivered");
                expect(mockRelease).toHaveBeenCalled();
              });
              it("should successfully cancel a confirmed order", async () => {
                const updatedAt = new Date();
              
                mockClientQuery
                  .mockResolvedValueOnce({ rows: [] }) // BEGIN
                  .mockResolvedValueOnce({
                    rows: [{ id: 123, status: "confirmed" }],
                  }) // Order lookup
                  .mockResolvedValueOnce({
                    rows: [
                      {
                        id: 123,
                        status: "cancelled",
                        updated_at: updatedAt,
                      },
                    ],
                  }) // Update order
                  .mockResolvedValueOnce({ rows: [] }); // COMMIT
              
                const response = await request(app)
                  .patch("/api/orders/123/cancel")
                  .set("Authorization", `Bearer ${token}`);
              
                expect(response.status).toBe(200);
                expect(response.body.success).toBe(true);
                expect(response.body.message).toBe("Order cancelled successfully");
                expect(response.body.order.orderId).toBe(123);
                expect(response.body.order.status).toBe("cancelled");
                expect(mockRelease).toHaveBeenCalled();
              });
          });
          
      });