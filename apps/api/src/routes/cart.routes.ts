import { Router } from "express";
import {
  addToCart,
  getCart,
  updateCartItem,
  removeCartItem,
  clearCart,
} from "../controllers/cart.controllers.js";
import { authenticateToken } from "../middleware/auth.middleware.js";

const router = Router();

// All cart routes require authentication
router.use(authenticateToken);

router.post("/items", addToCart);
router.get("/", getCart);
router.delete("/", clearCart);
router.patch("/items/:dishId", updateCartItem);
router.delete("/items/:dishId", removeCartItem);

export default router;