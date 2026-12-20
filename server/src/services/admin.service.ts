import {
  createAdminAuditLog,
  findReviewByIdForAdmin,
  findUserByIdForAdmin,
  findVendorByIdForAdmin,
  getAllBookingsForAdmin,
  getAllEventsForAdmin,
  getAllPaymentsForAdmin,
  getAllReviewsForAdmin,
  getAllUsersForAdmin,
  getAllVendorsForAdmin,
  getRecentAuditLogs,
  updateReviewStatusForAdmin,
  updateUserActiveStatus,
  updateVendorGovernance,
} from "../repositories/admin.repository.js";

import type {
  ModerateReviewInput,
  ToggleUserStatusInput,
  UpdateVendorGovernanceInput,
} from "../validators/admin.validator.js";

export async function getAdminOverviewStats() {
  const [users, vendors, bookings, payments, reviews, events] =
    await Promise.all([
      getAllUsersForAdmin(),
      getAllVendorsForAdmin(),
      getAllBookingsForAdmin(),
      getAllPaymentsForAdmin(),
      getAllReviewsForAdmin(),
      getAllEventsForAdmin(),
    ]);

  const paymentRevenue = payments
    .filter((payment) => payment.status === "SUCCESS")
    .reduce(
      (sum, payment) => sum + Number(payment.amount ?? 0),
      0,
    );

  const totalRevenue =
    paymentRevenue > 0
      ? paymentRevenue
      : bookings
          .filter(
            (booking) =>
              booking.status === "CONFIRMED" ||
              booking.status === "IN_PROGRESS" ||
              booking.status === "COMPLETED",
          )
          .reduce(
            (sum, booking) =>
              sum + Number(booking.totalAmount ?? 0),
            0,
          );

  const pendingVendors = vendors.filter(
    (vendor) => vendor.status === "PENDING",
  ).length;

  const verifiedVendors = vendors.filter(
    (vendor) => vendor.isVerified,
  ).length;

  const pendingReviews = reviews.filter(
    (review) => review.status === "PENDING",
  ).length;

  const activeBookings = bookings.filter(
    (booking) =>
      booking.status === "CONFIRMED" ||
      booking.status === "IN_PROGRESS",
  ).length;

  return {
    totalUsers: users.length,
    totalVendors: vendors.length,
    pendingVendors,
    verifiedVendors,
    totalEvents: events.length,
    totalBookings: bookings.length,
    activeBookings,
    totalReviews: reviews.length,
    pendingReviews,
    totalRevenue,
  };
}

export async function listAdminVendors() {
  const [vendors, users, reviews, bookings] = await Promise.all([
    getAllVendorsForAdmin(),
    getAllUsersForAdmin(),
    getAllReviewsForAdmin(),
    getAllBookingsForAdmin(),
  ]);

  const userMap = new Map(
    users.map((user) => [user.id, user]),
  );

  return [...vendors]
    .sort((a, b) => b.id - a.id)
    .map((vendor) => {
      const owner = userMap.get(vendor.userId);
      const publishedReviews = reviews.filter(
        (review) =>
          review.vendorId === vendor.id &&
          review.status === "PUBLISHED",
      );
      const averageRating =
        publishedReviews.length > 0
          ? Number(
              (
                publishedReviews.reduce(
                  (sum, r) => sum + r.rating,
                  0,
                ) / publishedReviews.length
              ).toFixed(1),
            )
          : 0;

      const totalBookings = bookings.filter(
        (booking) => booking.vendorId === vendor.id,
      ).length;

      return {
        ...vendor,
        ownerName: owner?.name ?? null,
        ownerEmail: owner?.email ?? null,
        averageRating,
        publishedReviewCount: publishedReviews.length,
        totalBookings,
      };
    });
}

export async function governVendorAccount(
  adminUserId: number,
  vendorId: number,
  input: UpdateVendorGovernanceInput,
) {
  const vendor = await findVendorByIdForAdmin(vendorId);

  if (!vendor) {
    throw new Error("Vendor not found");
  }

  const nextStatus = input.status ?? vendor.status;
  const nextIsVerified =
    input.isVerified !== undefined
      ? input.isVerified
      : nextStatus === "ACTIVE"
        ? true
        : vendor.isVerified;

  await updateVendorGovernance(vendorId, {
    status: nextStatus,
    isVerified: nextIsVerified,
  });

  const updated = await findVendorByIdForAdmin(vendorId);

  await createAdminAuditLog({
    userId: adminUserId,
    action: "GOVERN_VENDOR",
    entity: "Vendor",
    entityId: vendorId,
    description: `Updated vendor ${vendor.businessName} to status=${nextStatus}, isVerified=${String(nextIsVerified)}`,
    metadata: input.reason
      ? JSON.stringify({ reason: input.reason })
      : null,
  });

  return updated;
}

export async function listAdminReviews() {
  const [reviews, users, vendors] = await Promise.all([
    getAllReviewsForAdmin(),
    getAllUsersForAdmin(),
    getAllVendorsForAdmin(),
  ]);

  const userMap = new Map(
    users.map((user) => [user.id, user]),
  );
  const vendorMap = new Map(
    vendors.map((vendor) => [vendor.id, vendor]),
  );

  return [...reviews]
    .sort((a, b) => b.id - a.id)
    .map((review) => {
      const customer = userMap.get(review.userId);
      const vendor = vendorMap.get(review.vendorId);

      return {
        ...review,
        customerName:
          customer?.name ||
          customer?.email ||
          `User #${review.userId}`,
        vendorName:
          vendor?.businessName ||
          `Vendor #${review.vendorId}`,
      };
    });
}

export async function moderateCustomerReview(
  adminUserId: number,
  reviewId: number,
  input: ModerateReviewInput,
) {
  const review = await findReviewByIdForAdmin(reviewId);

  if (!review) {
    throw new Error("Review not found");
  }

  await updateReviewStatusForAdmin(
    reviewId,
    input.status,
  );

  const updated = await findReviewByIdForAdmin(reviewId);

  await createAdminAuditLog({
    userId: adminUserId,
    action: "MODERATE_REVIEW",
    entity: "Review",
    entityId: reviewId,
    description: `Set review #${reviewId} status to ${input.status}`,
    metadata: input.reason
      ? JSON.stringify({ reason: input.reason })
      : null,
  });

  return updated;
}

export async function listAdminUsers() {
  const users = await getAllUsersForAdmin();

  return [...users]
    .sort((a, b) => b.id - a.id)
    .map((user) => ({
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
    }));
}

export async function governUserAccount(
  adminUserId: number,
  targetUserId: number,
  input: ToggleUserStatusInput,
) {
  if (adminUserId === targetUserId) {
    throw new Error(
      "You cannot deactivate your own admin account",
    );
  }

  const user = await findUserByIdForAdmin(targetUserId);

  if (!user) {
    throw new Error("User not found");
  }

  await updateUserActiveStatus(
    targetUserId,
    input.isActive,
  );

  const updated = await findUserByIdForAdmin(targetUserId);

  await createAdminAuditLog({
    userId: adminUserId,
    action: "UPDATE_USER_STATUS",
    entity: "User",
    entityId: targetUserId,
    description: `Set user ${user.email} isActive=${String(input.isActive)}`,
    metadata: input.reason
      ? JSON.stringify({ reason: input.reason })
      : null,
  });

  return updated
    ? {
        id: updated.id,
        email: updated.email,
        username: updated.username,
        name: updated.name,
        phone: updated.phone,
        role: updated.role,
        isActive: updated.isActive,
        createdAt: updated.createdAt,
      }
    : null;
}

export async function listAdminAuditLogs() {
  return getRecentAuditLogs(50);
}
