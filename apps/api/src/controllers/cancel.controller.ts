
import type { Request, Response } from "express";
import { z } from "zod";
import { pool } from "../config/database.js";

interface AuthenticatedRequest extends Request {
  userId?: string;
}

// PATCH /api/orders/:orderId/cancel
export const cancelOrder = async (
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

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const orderResult = await client.query(
      `SELECT id, status
       FROM orders
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [orderId.data, userId]
    );

    if (orderResult.rows.length === 0) {
      await client.query("ROLLBACK");

      res.status(404).json({
        success: false,
        message: "Order not found",
      });
      return;
    }

    const order = orderResult.rows[0];

    if (!["placed", "confirmed"].includes(order.status)) {
      await client.query("ROLLBACK");

      res.status(409).json({
        success: false,
        message: `Order cannot be cancelled because its current status is ${order.status}`,
      });
      return;
    }

    const updateResult = await client.query(
      `UPDATE orders
       SET status = 'cancelled',
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING id, status, updated_at`,
      [orderId.data]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Order cancelled successfully",
      order: {
        orderId: updateResult.rows[0].id,
        status: updateResult.rows[0].status,
        updatedAt: updateResult.rows[0].updated_at,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Cancel order error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to cancel order",
    });
  } finally {
    client.release();
  }
};
