import orderRoutes from "./routes/order.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import { authenticateToken } from "./middleware/auth.middleware.js";
import authRoutes from "./routes/auth.routes.js";
import menuRoutes from "./routes/menu.routes.js";
import restaurantRoutes from "./routes/restaurant.routes.js";
import { pool } from "./config/database.js";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();

app.use(cors({
  origin: "http://localhost:5173"
}));

app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/restaurants", menuRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.get("/api/auth/profile", authenticateToken, (req, res) => {
    res.json({
      success: true,
      message: "Authentication verified successfully",
      userId: (req as typeof req & { userId?: string }).userId,
    });
  });

app.get("/", (_req, res) => {
  res.json({
    message: "Welcome to Twiggy Genie API!"
  });
});

app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    status: "running"
  });
});

const PORT = Number(process.env.PORT) || 4000;
app.get("/api/db-test", async (_req, res) => {
    try {
      const result = await pool.query("SELECT NOW() AS current_time");
  
      res.json({
        success: true,
        message: "PostgreSQL connected successfully!",
        time: result.rows[0].current_time,
      });
    } catch (error) {
      console.error("Database connection failed:", error);
  
      res.status(500).json({
        success: false,
        message: "Database connection failed",
      });
    }
  });

  export default app;

  if (process.env.NODE_ENV !== "test") {
    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  }