import {
  createReview,
  deleteReview,
  findReviewByBookingId,
  findReviewById,
  getPublishedReviewsByVendorId,
  getReviewsByUserId,
  getReviewsByVendorId,
  updateReview,
} from "../repositories/review.repository.js";

import {
  findVendorByUserId,
} from "../repositories/vendor.repository.js";

import {
  findBookingForCustomer,
} from "../repositories/booking.repository.js";

import type {
  CreateReviewInput,
  UpdateReviewInput,
} from "../validators/review.validator.js";

export async function createCustomerReview(
  userId: number,
  data: CreateReviewInput,
) {
  const existingReview =
    await findReviewByBookingId(data.bookingId);

  if (existingReview) {
    throw new Error(
      "A review already exists for this booking",
    );
  }

  const bookingData = await findBookingForCustomer(
    data.bookingId,
    userId,
  );

  if (!bookingData) {
    throw new Error(
      "Booking not found or you do not have permission to review it",
    );
  }

  const { booking } = bookingData;

  if (booking.status !== "COMPLETED") {
    throw new Error(
      "You can only review a completed booking",
    );
  }

  return createReview({
    userId,
    vendorId: booking.vendorId,
    bookingId: booking.id,
    rating: data.rating,
    comment: data.comment ?? null,
    status: "PENDING",
  });
}

export async function listCustomerReviews(
  userId: number,
) {
  return getReviewsByUserId(userId);
}

export async function listVendorReviews(
  vendorId: number,
) {
  return getPublishedReviewsByVendorId(vendorId);
}

export async function listAllVendorReviews(
  userId: number,
) {
  const vendor = await findVendorByUserId(userId);

  if (!vendor) {
    throw new Error("Vendor profile not found");
  }

  return getReviewsByVendorId(vendor.id);
}

export async function updateCustomerReview(
  userId: number,
  reviewId: number,
  data: UpdateReviewInput,
) {
  const review = await findReviewById(reviewId);

  if (!review) {
    throw new Error("Review not found");
  }

  if (review.userId !== userId) {
    throw new Error(
      "You do not have permission to modify this review",
    );
  }

  return updateReview(reviewId, {
    ...data,
    status: "PENDING",
  });
}

export async function deleteCustomerReview(
  userId: number,
  reviewId: number,
) {
  const review = await findReviewById(reviewId);

  if (!review) {
    throw new Error("Review not found");
  }

  if (review.userId !== userId) {
    throw new Error(
      "You do not have permission to delete this review",
    );
  }

  await deleteReview(reviewId);
}