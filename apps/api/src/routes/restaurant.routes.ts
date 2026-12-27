
import { Router } from "express";
import { pool } from "../config/database.js";

const router = Router();

// GET /api/restaurants?city=Pune
router.get("/", async (req, res) => {
  try {
    const city = req.query.city?.toString().trim();

    const result = await pool.query(
      `SELECT id, name, city, cuisine, description,
              rating, open_hours, is_open, price_band
       FROM restaurants
       WHERE ($1::text IS NULL OR LOWER(city) = LOWER($1))
       ORDER BY rating DESC`,
      [city || null]
    );

    res.json({
      success: true,
      count: result.rows.length,
      restaurants: result.rows,
    });
  } catch (error) {
    console.error("Restaurant search failed:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch restaurants",
    });
  }
});

export default router;
