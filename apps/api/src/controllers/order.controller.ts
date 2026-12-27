
import type { Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { pool } from "../config/database.js";

interface AuthenticatedRequest extends Request {
  userId?: string;
}

const previewSchema = z.object({
  deliveryAddress: z.string().trim().min(10).max(500),
  deliveryLatitude: z.number().min(-90).max(90),
  deliveryLongitude: z.number().min(-180).max(180),
});

const placeOrderSchema = z.object({
  confirmationId: z.string().uuid().optional(),
});

function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371;

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// POST /api/orders/preview
export const previewOrder = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const validation = previewSchema.safeParse(req.body);

  if (!validation.success) {
    res.status(400).json({
      success: false,
      message: "Invalid delivery details",
      errors: validation.error.issues,
    });
    return;
  }

  const userId = req.userId;

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  try {
    const {
      deliveryAddress,
      deliveryLatitude,
      deliveryLongitude,
    } = validation.data;

    const cartResult = await pool.query(
      `SELECT
         c.id AS cart_id,
         c.restaurant_id,
         r.name AS restaurant_name,
         r.lat AS restaurant_lat,
         r.lng AS restaurant_lng,
         r.is_open,
         ci.dish_id,
         d.name AS dish_name,
         d.price,
         d.prep_minutes,
         ci.quantity
       FROM carts c
       JOIN restaurants r ON r.id = c.restaurant_id
       JOIN cart_items ci ON ci.cart_id = c.id
       JOIN dishes d ON d.id = ci.dish_id
       WHERE c.user_id = $1`,
      [userId]
    );

    if (cartResult.rows.length === 0) {
      res.status(400).json({
        success: false,
        message: "Your cart is empty",
      });
      return;
    }

    const firstItem = cartResult.rows[0];

    if (!firstItem.is_open) {
      res.status(409).json({
        success: false,
        message: "Restaurant is currently closed",
      });
      return;
    }

    const subtotal = cartResult.rows.reduce(
      (total, item) =>
        total + Number(item.price) * Number(item.quantity),
      0
    );

    const distanceKm = calculateDistanceKm(
      Number(firstItem.restaurant_lat),
      Number(firstItem.restaurant_lng),
      deliveryLatitude,
      deliveryLongitude
    );

    // Approximate travel time at 20 km/h.
    const travelMinutes = Math.ceil((distanceKm / 20) * 60);

    const prepMinutes = Math.max(
      ...cartResult.rows.map((item) => Number(item.prep_minutes))
    );

    const estimatedDeliveryMinutes = prepMinutes + travelMinutes;

    // Defaults to zero until a delivery-fee policy is defined.
    const deliveryFee = Math.max(
      0,
      Number(process.env.DELIVERY_FEE ?? 0)
    );

    const total = subtotal + deliveryFee;
    const previewId = randomUUID();

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      await client.query(
        `INSERT INTO order_previews (
           id, user_id, cart_id, restaurant_id,
           subtotal, delivery_fee, total,
           delivery_address, estimated_delivery_minutes,
           expires_at
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9,
           CURRENT_TIMESTAMP + INTERVAL '10 minutes'
         )`,
        [
          previewId,
          userId,
          firstItem.cart_id,
          firstItem.restaurant_id,
          subtotal,
          deliveryFee,
          total,
          deliveryAddress,
          estimatedDeliveryMinutes,
        ]
      );

      for (const item of cartResult.rows) {
        await client.query(
          `INSERT INTO order_preview_items (
             preview_id, dish_id, dish_name,
             unit_price, quantity, line_total
           )
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            previewId,
            item.dish_id,
            item.dish_name,
            Number(item.price),
            Number(item.quantity),
            Number(item.price) * Number(item.quantity),
          ]
        );
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    res.status(201).json({
      success: true,
      message: "Order preview created",
      previewId,
      restaurant: firstItem.restaurant_name,
      items: cartResult.rows.map((item) => ({
        dishId: item.dish_id,
        dishName: item.dish_name,
        price: Number(item.price),
        quantity: Number(item.quantity),
        lineTotal: Number(item.price) * Number(item.quantity),
      })),
      distanceKm: Number(distanceKm.toFixed(2)),
      subtotal,
      deliveryFee,
      total,
      estimatedDeliveryMinutes,
      requiresConfirmation: total > 2000,
      expiresInMinutes: 10,
    });
  } catch (error) {
    console.error("Order preview error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to create order preview",
    });
  }
};

// POST /api/orders/:previewId/confirm
export const confirmOrder = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const userId = req.userId;
  const { previewId } = req.params;

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  if (!previewId || !z.string().uuid().safeParse(previewId).success) {
    res.status(400).json({
      success: false,
      message: "Invalid preview ID",
    });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const previewResult = await client.query(
      `SELECT id, total, expires_at
       FROM order_previews
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [previewId, userId]
    );

    if (previewResult.rows.length === 0) {
      await client.query("ROLLBACK");

      res.status(404).json({
        success: false,
        message: "Order preview not found",
      });
      return;
    }

    const preview = previewResult.rows[0];

    if (new Date(preview.expires_at).getTime() <= Date.now()) {
      await client.query("ROLLBACK");

      res.status(410).json({
        success: false,
        message: "Order preview has expired",
      });
      return;
    }

    const placedOrder = await client.query(
      `SELECT id FROM orders WHERE preview_id = $1`,
      [previewId]
    );

    if (placedOrder.rows.length > 0) {
      await client.query("ROLLBACK");

      res.status(409).json({
        success: false,
        message: "This preview has already been used",
      });
      return;
    }

    const existingConfirmation = await client.query(
      `SELECT id
       FROM order_confirmations
       WHERE preview_id = $1
         AND user_id = $2
         AND used_at IS NULL
         AND expires_at > CURRENT_TIMESTAMP`,
      [previewId, userId]
    );

    if (existingConfirmation.rows.length > 0) {
      await client.query("COMMIT");

      res.json({
        success: true,
        message: "An active confirmation already exists",
        confirmationId: existingConfirmation.rows[0].id,
        expiresInMinutes: 5,
      });
      return;
    }

    const confirmationId = randomUUID();

    await client.query(
      `INSERT INTO order_confirmations (
         id, preview_id, user_id, expires_at
       )
       VALUES (
         $1, $2, $3,
         CURRENT_TIMESTAMP + INTERVAL '5 minutes'
       )`,
      [confirmationId, previewId, userId]
    );

    await client.query("COMMIT");

    res.status(201).json({
      success: true,
      message: "Order confirmation generated",
      confirmationId,
      previewId,
      total: Number(preview.total),
      expiresInMinutes: 5,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Order confirmation error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to confirm order preview",
    });
  } finally {
    client.release();
  }
};

// POST /api/orders/:previewId/place
export const placeOrder = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const userId = req.userId;
  const { previewId } = req.params;

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  if (!previewId || !z.string().uuid().safeParse(previewId).success) {
    res.status(400).json({
      success: false,
      message: "Invalid preview ID",
    });
    return;
  }

  const validation = placeOrderSchema.safeParse(req.body ?? {});

  if (!validation.success) {
    res.status(400).json({
      success: false,
      message: "Invalid confirmation details",
      errors: validation.error.issues,
    });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock preview to prevent concurrent placement.
    const previewResult = await client.query(
      `SELECT *
       FROM order_previews
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [previewId, userId]
    );

    if (previewResult.rows.length === 0) {
      await client.query("ROLLBACK");

      res.status(404).json({
        success: false,
        message: "Order preview not found",
      });
      return;
    }

    const preview = previewResult.rows[0];

    if (new Date(preview.expires_at).getTime() <= Date.now()) {
      await client.query("ROLLBACK");

      res.status(410).json({
        success: false,
        message: "Order preview has expired. Create a new preview.",
      });
      return;
    }

    // Check whether this preview was already used.
    const existingOrder = await client.query(
      `SELECT id FROM orders WHERE preview_id = $1`,
      [previewId]
    );

    if (existingOrder.rows.length > 0) {
      await client.query("ROLLBACK");

      res.status(409).json({
        success: false,
        message: "Order has already been placed",
      });
      return;
    }

    // Verify restaurant is still open.
    const restaurantResult = await client.query(
      `SELECT id, is_open
       FROM restaurants
       WHERE id = $1
       FOR UPDATE`,
      [preview.restaurant_id]
    );

    if (
      restaurantResult.rows.length === 0 ||
      !restaurantResult.rows[0].is_open
    ) {
      await client.query("ROLLBACK");

      res.status(409).json({
        success: false,
        message: "Restaurant is currently closed",
      });
      return;
    }

    // Lock the user's cart.
    const cartResult = await client.query(
      `SELECT id
       FROM carts
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [preview.cart_id, userId]
    );

    if (cartResult.rows.length === 0) {
      await client.query("ROLLBACK");

      res.status(409).json({
        success: false,
        message: "Cart not found. Please create a new preview.",
      });
      return;
    }

    // Read the saved preview snapshot.
    const previewItemsResult = await client.query(
      `SELECT dish_id, dish_name, unit_price, quantity, line_total
       FROM order_preview_items
       WHERE preview_id = $1
       ORDER BY dish_id`,
      [previewId]
    );

    if (previewItemsResult.rows.length === 0) {
      await client.query("ROLLBACK");

      res.status(409).json({
        success: false,
        message: "Preview items are missing",
      });
      return;
    }

    // Check current cart against the saved preview.
    const currentCartResult = await client.query(
      `SELECT
         ci.dish_id,
         ci.quantity,
         d.price
       FROM cart_items ci
       JOIN dishes d ON d.id = ci.dish_id
       WHERE ci.cart_id = $1
       ORDER BY ci.dish_id`,
      [preview.cart_id]
    );

    const previewItems = previewItemsResult.rows;
    const currentItems = currentCartResult.rows;

    const cartMatches =
      previewItems.length === currentItems.length &&
      previewItems.every((item, index) => {
        const current = currentItems[index];

        return (
          item.dish_id === current.dish_id &&
          Number(item.quantity) === Number(current.quantity) &&
          Number(item.unit_price) === Number(current.price)
        );
      });

    if (!cartMatches) {
      await client.query("ROLLBACK");

      res.status(409).json({
        success: false,
        message:
          "Your cart or menu prices have changed. Please create a new order preview.",
      });
      return;
    }

    // Verify explicit confirmation for orders above ₹2,000.
    let confirmationId: string | undefined;

    if (Number(preview.total) > 2000) {
      confirmationId = validation.data.confirmationId;

      if (!confirmationId) {
        await client.query("ROLLBACK");

        res.status(400).json({
          success: false,
          message: "Explicit confirmation is required for orders above ₹2,000",
        });
        return;
      }

      const confirmationResult = await client.query(
        `SELECT id
         FROM order_confirmations
         WHERE id = $1
           AND preview_id = $2
           AND user_id = $3
           AND used_at IS NULL
           AND expires_at > CURRENT_TIMESTAMP
         FOR UPDATE`,
        [confirmationId, previewId, userId]
      );

      if (confirmationResult.rows.length === 0) {
        await client.query("ROLLBACK");

        res.status(403).json({
          success: false,
          message: "Invalid, expired or already-used confirmation ID",
        });
        return;
      }
    }

    // Create order.
    const orderResult = await client.query(
      `INSERT INTO orders (
         user_id,
         restaurant_id,
         preview_id,
         subtotal,
         delivery_fee,
         total,
         delivery_address,
         estimated_delivery_minutes
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, status, total, created_at`,
      [
        userId,
        preview.restaurant_id,
        previewId,
        preview.subtotal,
        preview.delivery_fee,
        preview.total,
        preview.delivery_address,
        preview.estimated_delivery_minutes,
      ]
    );

    const order = orderResult.rows[0];

    // Copy the immutable preview snapshot into order items.
    for (const item of previewItems) {
      await client.query(
        `INSERT INTO order_items (
           order_id,
           dish_id,
           dish_name,
           unit_price,
           quantity,
           line_total
         )
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          order.id,
          item.dish_id,
          item.dish_name,
          item.unit_price,
          item.quantity,
          item.line_total,
        ]
      );
    }

    // Mark high-value confirmation as used.
    if (confirmationId) {
      await client.query(
        `UPDATE order_confirmations
         SET used_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [confirmationId]
      );
    }

    // Clear the cart after successful order creation.
    await client.query(
      `DELETE FROM cart_items WHERE cart_id = $1`,
      [preview.cart_id]
    );

    await client.query(
      `UPDATE carts
       SET restaurant_id = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [preview.cart_id]
    );

    await client.query("COMMIT");

    res.status(201).json({
      success: true,
      message: "Order placed successfully",
      order: {
        orderId: order.id,
        status: order.status,
        total: Number(order.total),
        createdAt: order.created_at,
        estimatedDeliveryMinutes:
          Number(preview.estimated_delivery_minutes),
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Place order error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to place order",
    });
  } finally {
    client.release();
  }
};

// GET /api/orders - Fetch order history for the logged-in user
export const getOrderHistory = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const userId = req.userId;

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  try {
    const result = await pool.query(
      `SELECT
         o.id AS order_id,
         o.status,
         o.total,
         o.created_at,
         o.estimated_delivery_minutes,
         r.name AS restaurant,
         COALESCE(
           json_agg(
             json_build_object(
               'dishName', oi.dish_name,
               'price', oi.unit_price,
               'quantity', oi.quantity,
               'lineTotal', oi.line_total
             )
           ) FILTER (WHERE oi.order_id IS NOT NULL),
           '[]'::json
         ) AS items
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurant_id
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = $1
       GROUP BY o.id, r.name
       ORDER BY o.created_at DESC`,
      [userId]
    );

    res.status(200).json({
      success: true,
      orders: result.rows,
    });
  } catch (error) {
    console.error("Order history error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch order history",
    });
  }
};

