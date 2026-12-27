
import type { Request, Response } from "express";
import { z } from "zod";
import { pool } from "../config/database.js";

interface AuthenticatedRequest extends Request {
  userId?: string;
}

const addToCartSchema = z.object({
  dishId: z.string().regex(/^D\d{4}$/, "Invalid dish ID"),
  quantity: z.number().int().min(1).max(20).default(1),
});

const updateQuantitySchema = z.object({
  quantity: z.number().int().min(1).max(20),
});

// POST /api/cart/items
export const addToCart = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const validation = addToCartSchema.safeParse(req.body);

  if (!validation.success) {
    res.status(400).json({
      success: false,
      message: "Invalid cart details",
      errors: validation.error.issues,
    });
    return;
  }

  const userId = req.userId;

  if (!userId) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  const { dishId, quantity } = validation.data;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const dishResult = await client.query(
      `SELECT d.id, d.restaurant_id, d.name, d.price,
              r.is_open
       FROM dishes d
       JOIN restaurants r ON r.id = d.restaurant_id
       WHERE d.id = $1`,
      [dishId]
    );

    if (dishResult.rows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({
        success: false,
        message: "Dish not found",
      });
      return;
    }

    const dish = dishResult.rows[0];

    if (!dish.is_open) {
      await client.query("ROLLBACK");
      res.status(409).json({
        success: false,
        message: "Restaurant is currently closed",
      });
      return;
    }

    const cartResult = await client.query(
      `INSERT INTO carts (user_id, restaurant_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id)
       DO UPDATE SET updated_at = CURRENT_TIMESTAMP
       RETURNING id, restaurant_id`,
      [userId, dish.restaurant_id]
    );

    const cart = cartResult.rows[0];

// Check whether the cart actually contains any dishes.
const existingItems = await client.query(
  `SELECT id
   FROM cart_items
   WHERE cart_id = $1
   LIMIT 1`,
  [cart.id]
);

// If the cart is empty, allow switching restaurants.
if (existingItems.rows.length === 0) {
  await client.query(
    `UPDATE carts
     SET restaurant_id = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1`,
    [cart.id, dish.restaurant_id]
  );
} else if (
  cart.restaurant_id &&
  cart.restaurant_id !== dish.restaurant_id
) {
  await client.query("ROLLBACK");

  res.status(409).json({
    success: false,
    message: "Your cart already contains dishes from another restaurant. Clear it before switching restaurants.",
  });

  return;
}

    await client.query(
      `UPDATE carts
       SET restaurant_id = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [cart.id, dish.restaurant_id]
    );

    const itemResult = await client.query(
      `INSERT INTO cart_items (cart_id, dish_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (cart_id, dish_id)
       DO UPDATE SET
         quantity = cart_items.quantity + EXCLUDED.quantity,
         updated_at = CURRENT_TIMESTAMP
       RETURNING id, dish_id, quantity`,
      [cart.id, dishId, quantity]
    );

    if (itemResult.rows[0].quantity > 20) {
      await client.query("ROLLBACK");
      res.status(400).json({
        success: false,
        message: "Maximum quantity per dish is 20",
      });
      return;
    }

    await client.query("COMMIT");

    res.status(201).json({
      success: true,
      message: "Dish added to cart",
      item: itemResult.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Add to cart error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to add dish to cart",
    });
  } finally {
    client.release();
  }
};

// GET /api/cart
export const getCart = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }

    const result = await pool.query(
      `SELECT
         c.id AS cart_id,
         c.restaurant_id,
         r.name AS restaurant_name,
         ci.id AS cart_item_id,
         ci.dish_id,
         d.name AS dish_name,
         d.price,
         ci.quantity,
         (d.price * ci.quantity) AS item_total
       FROM carts c
       LEFT JOIN restaurants r ON r.id = c.restaurant_id
       LEFT JOIN cart_items ci ON ci.cart_id = c.id
       LEFT JOIN dishes d ON d.id = ci.dish_id
       WHERE c.user_id = $1
       ORDER BY ci.created_at`,
      [userId]
    );

    if (result.rows.length === 0) {
      res.json({
        success: true,
        message: "Your cart is empty",
        items: [],
        subtotal: 0,
      });
      return;
    }

    const items = result.rows
      .filter((row) => row.cart_item_id !== null)
      .map((row) => ({
        id: row.cart_item_id,
        dishId: row.dish_id,
        dishName: row.dish_name,
        price: Number(row.price),
        quantity: row.quantity,
        itemTotal: Number(row.item_total),
      }));

    const subtotal = items.reduce(
      (total, item) => total + item.itemTotal,
      0
    );

    res.json({
      success: true,
      cartId: result.rows[0].cart_id,
      restaurant: result.rows[0].restaurant_name,
      items,
      subtotal,
    });
  } catch (error) {
    console.error("Get cart error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to retrieve cart",
    });
  }
};

// PATCH /api/cart/items/:dishId
export const updateCartItem = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const validation = updateQuantitySchema.safeParse(req.body);

  if (!validation.success) {
    res.status(400).json({
      success: false,
      message: "Quantity must be between 1 and 20",
    });
    return;
  }

  try {
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }

    const result = await pool.query(
      `UPDATE cart_items ci
       SET quantity = $1, updated_at = CURRENT_TIMESTAMP
       FROM carts c
       WHERE ci.cart_id = c.id
         AND c.user_id = $2
         AND ci.dish_id = $3
       RETURNING ci.id, ci.dish_id, ci.quantity`,
      [validation.data.quantity, userId, req.params.dishId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        success: false,
        message: "Cart item not found",
      });
      return;
    }

    res.json({
      success: true,
      message: "Cart quantity updated",
      item: result.rows[0],
    });
  } catch (error) {
    console.error("Update cart error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to update cart item",
    });
  }
};

// DELETE /api/cart/items/:dishId
export const removeCartItem = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }

    const result = await pool.query(
      `DELETE FROM cart_items ci
       USING carts c
       WHERE ci.cart_id = c.id
         AND c.user_id = $1
         AND ci.dish_id = $2
       RETURNING ci.id`,
      [userId, req.params.dishId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        success: false,
        message: "Cart item not found",
      });
      return;
    }

    res.json({
      success: true,
      message: "Dish removed from cart",
    });
  } catch (error) {
    console.error("Remove cart item error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to remove cart item",
    });
  }
};

 
// DELETE /api/cart

export const clearCart = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const userId = req.userId;

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const cartResult = await client.query(
      `SELECT id
       FROM carts
       WHERE user_id = $1
       FOR UPDATE`,
      [userId]
    );

    if (cartResult.rows.length === 0) {
      await client.query("COMMIT");

      res.json({
        success: true,
        message: "Your cart is already empty",
        deletedItems: 0,
      });
      return;
    }

    const cartId = cartResult.rows[0].id;

    const deleteResult = await client.query(
      `DELETE FROM cart_items
       WHERE cart_id = $1
       RETURNING id`,
      [cartId]
    );

    await client.query(
      `UPDATE carts
       SET updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [cartId]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Cart cleared successfully",
      deletedItems: deleteResult.rowCount ?? 0,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Clear cart error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to clear cart",
    });
  } finally {
    client.release();
  }
};

