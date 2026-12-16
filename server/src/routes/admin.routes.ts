import { Router } from "express";

import {
  getAdminAuditLogsController,
  getAdminOverviewController,
  getAdminReviewsController,
  getAdminUsersController,
  getAdminVendorsController,
  moderateAdminReviewController,
  updateAdminUserStatusController,
  updateAdminVendorController,
} from "../controllers/admin.controller.js";

import { authenticate } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";

const router = Router();

router.use(authenticate, authorize("ADMIN"));

router.get("/overview", getAdminOverviewController);
router.get("/vendors", getAdminVendorsController);
router.patch(
  "/vendors/:vendorId",
  updateAdminVendorController,
);
router.get("/reviews", getAdminReviewsController);
router.patch(
  "/reviews/:reviewId",
  moderateAdminReviewController,
);
router.get("/users", getAdminUsersController);
router.patch(
  "/users/:userId",
  updateAdminUserStatusController,
);
router.get("/audit-logs", getAdminAuditLogsController);

export default router;