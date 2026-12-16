import { db } from "../prisma/db.js";

const User = db.orm.public.User;
const Vendor = db.orm.public.Vendor;
const Booking = db.orm.public.Booking;
const Review = db.orm.public.Review;
const Payment = db.orm.public.Payment;
const Event = db.orm.public.Event;
const AuditLog = db.orm.public.AuditLog;

export async function getAllUsersForAdmin() {
  return User.all();
}

export async function findUserByIdForAdmin(id: number) {
  return User.first({ id });
}

export async function updateUserActiveStatus(
  id: number,
  isActive: boolean,
) {
  return User.where({ id }).update({
    isActive,
  });
}

export async function getAllVendorsForAdmin() {
  return Vendor.all();
}

export async function findVendorByIdForAdmin(id: number) {
  return Vendor.first({ id });
}

export async function updateVendorGovernance(
  id: number,
  data: {
    status?: "PENDING" | "ACTIVE" | "SUSPENDED" | "REJECTED";
    isVerified?: boolean;
  },
) {
  return Vendor.where({ id }).update({
    ...(data.status !== undefined && {
      status: data.status,
    }),
    ...(data.isVerified !== undefined && {
      isVerified: data.isVerified,
    }),
  });
}

export async function getAllReviewsForAdmin() {
  return Review.all();
}

export async function findReviewByIdForAdmin(id: number) {
  return Review.first({ id });
}

export async function updateReviewStatusForAdmin(
  id: number,
  status: "PENDING" | "PUBLISHED" | "HIDDEN" | "REJECTED",
) {
  return Review.where({ id }).update({
    status,
  });
}

export async function getAllBookingsForAdmin() {
  return Booking.all();
}

export async function getAllPaymentsForAdmin() {
  return Payment.all();
}

export async function getAllEventsForAdmin() {
  return Event.all();
}

export async function getRecentAuditLogs(limit = 50) {
  const logs = await AuditLog.all();
  return [...logs]
    .sort((a, b) => b.id - a.id)
    .slice(0, limit);
}

export async function createAdminAuditLog(data: {
  userId?: number | null;
  action: string;
  entity: string;
  entityId?: number | null;
  description?: string | null;
  metadata?: string | null;
}) {
  return AuditLog.create({
    userId: data.userId ?? null,
    action: data.action,
    entity: data.entity,
    entityId: data.entityId ?? null,
    description: data.description ?? null,
    metadata: data.metadata ?? null,
  });
}