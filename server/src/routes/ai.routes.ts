import { Router } from "express";
import {
  generateEventPlanController,
  getAIPlanByIdController,
  getAIPlansController,
} from "../controllers/ai.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";

const router = Router();

router.post(
  "/plan-event",
  authenticate,
  authorize("CUSTOMER"),
  generateEventPlanController,
);

router.get(
  "/conversations",
  authenticate,
  authorize("CUSTOMER"),
  getAIPlansController,
);

router.get(
  "/conversations/:id",
  authenticate,
  authorize("CUSTOMER"),
  getAIPlanByIdController,
);

export default router;