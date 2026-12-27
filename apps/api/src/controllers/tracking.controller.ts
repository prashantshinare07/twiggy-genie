
import type { Request, Response } from "express";
import { z } from "zod";
import { pool } from "../config/database.js";

interface AuthenticatedRequest extends Request {
  userId?: string;
}

// GET /api/orders/:orderId/track
export const trackOrder = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const userId = req.userId;
  const orderId = z.coerce.number().int().positive().safeParse(
    req.params.orderId
  );

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  if (!orderId.success) {
    res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
    return;
  }

  try {
    const orderResult = await pool.query(
      `SELECT
         o.id AS order_id,
         o.status,
         o.subtotal,
         o.delivery_fee,
         o.total,
         o.delivery_address,
         o.estimated_delivery_minutes,
         o.created_at,
         o.updated_at,
         r.id AS restaurant_id,
         r.name AS restaurant_name,
         r.city AS restaurant_city
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurant_id
       WHERE o.id = $1 AND o.user_id = $2`,
      [orderId.data, userId]
    );

    if (orderResult.rows.length === 0) {
      res.status(404).json({
        success: false,
        message: "Order not found",
      });
      return;
    }

    const order = orderResult.rows[0];

    const itemsResult = await pool.query(
      `SELECT
         dish_id,
         dish_name,
         unit_price,
         quantity,
         line_total
       FROM order_items
       WHERE order_id = $1
       ORDER BY id`,
      [orderId.data]
    );

    res.json({
      success: true,
      order: {
        orderId: order.order_id,
        status: order.status,
        restaurant: {
          id: order.restaurant_id,
          name: order.restaurant_name,
          city: order.restaurant_city,
        },
        items: itemsResult.rows.map((item) => ({
          dishId: item.dish_id,
          dishName: item.dish_name,
          unitPrice: Number(item.unit_price),
          quantity: Number(item.quantity),
          lineTotal: Number(item.line_total),
        })),
        subtotal: Number(order.subtotal),
        deliveryFee: Number(order.delivery_fee),
        total: Number(order.total),
        deliveryAddress: order.delivery_address,
        estimatedDeliveryMinutes: Number(
          order.estimated_delivery_minutes
        ),
        createdAt: order.created_at,
        updatedAt: order.updated_at,
      },
    });
  } catch (error) {
    console.error("Track order error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to track order",
    });
  }
};
