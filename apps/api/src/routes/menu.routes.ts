
import { Router } from "express";
import { pool } from "../config/database.js";

const router = Router();

// GET /api/restaurants/:restaurantId/menu
router.get("/:restaurantId/menu", async (req, res) => {
  try {
    const { restaurantId } = req.params;

    const restaurantResult = await pool.query(
      `SELECT id, name, is_open
       FROM restaurants
       WHERE id = $1`,
      [restaurantId]
    );

    if (restaurantResult.rows.length === 0) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
      return;
    }

    const dishResult = await pool.query(
      `SELECT id, restaurant_id, name, veg_type,
              jain_friendly, spice_level, allergens,
              price, prep_minutes, rating
       FROM dishes
       WHERE restaurant_id = $1
       ORDER BY rating DESC`,
      [restaurantId]
    );

    res.json({
      success: true,
      restaurant: restaurantResult.rows[0],
      count: dishResult.rows.length,
      dishes: dishResult.rows,
    });
  } catch (error) {
    console.error("Menu retrieval failed:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch restaurant menu",
    });
  }
});

export default router;
