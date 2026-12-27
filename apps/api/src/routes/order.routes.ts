import { cancelOrder } from "../controllers/cancel.controller.js";
import { trackOrder } from "../controllers/tracking.controller.js";
import { Router } from "express";

import {
  previewOrder,
  confirmOrder,
  placeOrder,
  getOrderHistory,
} from "../controllers/order.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";

const router = Router();

router.use(authenticateToken);

router.get("/", getOrderHistory);
router.post("/preview", previewOrder);

router.post("/:previewId/confirm", confirmOrder);

router.post("/:previewId/place", placeOrder);
router.get("/:orderId/track", trackOrder);
router.patch("/:orderId/cancel", cancelOrder);

export default router;
