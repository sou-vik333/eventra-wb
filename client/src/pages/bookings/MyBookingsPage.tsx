import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  cancelCustomerBooking,
  getMyBookings,
} from "../../services/booking.service";
import {
  createReview,
  deleteReview,
  getMyCustomerReviews,
  type ReviewItem,
  updateReview,
} from "../../services/review.service";

type Booking = {
  id: number;
  bookingType?: "SERVICE" | "PACKAGE";
  itemName?: string;
  status: string;
  totalAmount: string | number;
  bookingDate?: string | null;
  eventDate?: string | null;
  quantity?: number;
  event?: {
    id?: number;
    name?: string;
    type?: string;
  } | null;
  vendor?: {
    id?: number;
    businessName?: string;
    name?: string;
  } | null;
};

const statusOptions = [
  "ALL",
  "PENDING",
  "ACCEPTED",
  "REJECTED",
  "PAYMENT_PENDING",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
];

const cancellableStatuses = new Set([
  "PENDING",
  "ACCEPTED",
  "PAYMENT_PENDING",
]);

const payableStatuses = new Set([
  "ACCEPTED",
  "PAYMENT_PENDING",
]);

function formatPrice(amount: string | number) {
  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount)) {
    return "₹0";
  }

  return `₹${numericAmount.toLocaleString("en-IN")}`;
}

function formatDate(date?: string | null) {
  if (!date) {
    return "Not specified";
  }

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return parsedDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getStatusClass(status: string) {
  switch (status) {
    case "PENDING":
      return "bg-yellow-100 text-yellow-800";
    case "ACCEPTED":
      return "bg-blue-100 text-blue-800";
    case "PAYMENT_PENDING":
      return "bg-orange-100 text-orange-800";
    case "CONFIRMED":
      return "bg-green-100 text-green-800";
    case "IN_PROGRESS":
      return "bg-purple-100 text-purple-800";
    case "COMPLETED":
      return "bg-emerald-100 text-emerald-800";
    case "REJECTED":
      return "bg-red-100 text-red-800";
    case "CANCELLED":
      return "bg-gray-100 text-gray-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
}

function getReviewStatusBadge(status: ReviewItem["status"]) {
  switch (status) {
    case "PUBLISHED":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "PENDING":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "HIDDEN":
    case "REJECTED":
      return "bg-red-50 text-red-700 border-red-200";
    default:
      return "bg-gray-50 text-gray-700 border-gray-200";
  }
}

function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reviewsByBookingId, setReviewsByBookingId] = useState<
    Record<number, ReviewItem>
  >({});
  const [selectedStatus, setSelectedStatus] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [cancellingId, setCancellingId] = useState<number | null>(
    null,
  );
  const [confirmCancelId, setConfirmCancelId] = useState<
    number | null
  >(null);

  const [reviewModalBooking, setReviewModalBooking] =
    useState<Booking | null>(null);
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState<string>("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState<
    number | null
  >(null);

  useEffect(() => {
    let cancelled = false;

    async function loadBookingsAndReviews() {
      try {
        setLoading(true);
        setError("");

        const [bookingsResponse, reviewsResponse] =
          await Promise.all([
            getMyBookings(),
            getMyCustomerReviews().catch(() => ({
              data: { reviews: [] },
            })),
          ]);

        const bookingData =
          bookingsResponse?.data?.bookings ??
          bookingsResponse?.bookings ??
          bookingsResponse?.data ??
          bookingsResponse;

        const reviewList: ReviewItem[] =
          reviewsResponse?.data?.reviews ??
          reviewsResponse?.reviews ??
          [];

        const mappedReviews: Record<number, ReviewItem> = {};
        if (Array.isArray(reviewList)) {
          for (const item of reviewList) {
            mappedReviews[item.bookingId] = item;
          }
        }

        if (!cancelled) {
          setBookings(
            Array.isArray(bookingData) ? bookingData : [],
          );
          setReviewsByBookingId(mappedReviews);
        }
      } catch (err) {
        console.error("Failed to load customer bookings:", err);

        if (!cancelled) {
          setError(
            "Unable to load your bookings. Please try again.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadBookingsAndReviews();

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredBookings = useMemo(() => {
    if (selectedStatus === "ALL") {
      return bookings;
    }

    return bookings.filter(
      (booking) => booking.status === selectedStatus,
    );
  }, [bookings, selectedStatus]);

  async function handleCancelBooking(bookingId: number) {
    try {
      setCancellingId(bookingId);
      setActionError("");
      setActionSuccess("");

      const response = await cancelCustomerBooking(bookingId);

      const updatedBooking =
        response?.data?.booking ?? response?.booking;

      setBookings((prev) =>
        prev.map((booking) =>
          booking.id === bookingId
            ? {
                ...booking,
                status:
                  updatedBooking?.status ?? "CANCELLED",
              }
            : booking,
        ),
      );
      setConfirmCancelId(null);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to cancel this booking. Please try again.";
      setActionError(message);
    } finally {
      setCancellingId(null);
    }
  }

  function openReviewModal(booking: Booking) {
    const existing = reviewsByBookingId[booking.id];
    setActionError("");
    setActionSuccess("");
    setRating(existing?.rating ?? 5);
    setComment(existing?.comment ?? "");
    setReviewModalBooking(booking);
  }

  function closeReviewModal() {
    if (submittingReview) {
      return;
    }
    setReviewModalBooking(null);
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewModalBooking) {
      return;
    }

    try {
      setSubmittingReview(true);
      setActionError("");
      setActionSuccess("");

      const existing =
        reviewsByBookingId[reviewModalBooking.id];
      const trimmedComment = comment.trim();

      if (existing) {
        const response = await updateReview(existing.id, {
          rating,
          comment: trimmedComment || undefined,
        });
        const updated: ReviewItem =
          response?.data?.review ?? response?.review;

        if (updated) {
          setReviewsByBookingId((prev) => ({
            ...prev,
            [reviewModalBooking.id]: updated,
          }));
        }
        setActionSuccess(
          "Review updated and submitted for moderation.",
        );
      } else {
        const response = await createReview({
          bookingId: reviewModalBooking.id,
          rating,
          comment: trimmedComment || undefined,
        });
        const created: ReviewItem =
          response?.data?.review ?? response?.review;

        if (created) {
          setReviewsByBookingId((prev) => ({
            ...prev,
            [reviewModalBooking.id]: created,
          }));
        }
        setActionSuccess(
          "Thank you! Your review has been submitted.",
        );
      }

      setReviewModalBooking(null);
    } catch (err: unknown) {
      const apiMessage =
        typeof err === "object" &&
        err !== null &&
        "response" in err
          ? (
              err as {
                response?: { data?: { message?: string } };
              }
            ).response?.data?.message
          : undefined;

      setActionError(
        apiMessage ||
          (err instanceof Error
            ? err.message
            : "Unable to submit review. Please try again."),
      );
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleDeleteReview(
    bookingId: number,
    reviewId: number,
  ) {
    try {
      setDeletingReviewId(reviewId);
      setActionError("");
      setActionSuccess("");

      await deleteReview(reviewId);

      setReviewsByBookingId((prev) => {
        const next = { ...prev };
        delete next[bookingId];
        return next;
      });
      setActionSuccess("Review deleted successfully.");
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to delete review.",
      );
    } finally {
      setDeletingReviewId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">
          My Bookings
        </h1>

        <p className="mt-2 text-gray-600">
          Track your service and package bookings in one place.
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {statusOptions.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setSelectedStatus(status)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              selectedStatus === status
                ? "bg-blue-600 text-white"
                : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            {status.replaceAll("_", " ")}
          </button>
        ))}
      </div>

      {actionError && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{actionError}</p>
        </div>
      )}

      {actionSuccess && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-sm text-emerald-800">
            {actionSuccess}
          </p>
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
          <p className="text-gray-600">
            Loading your bookings...
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-red-700">{error}</p>
        </div>
      )}

      {!loading && !error && bookings.length === 0 && (
        <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
          <h2 className="text-xl font-semibold text-gray-900">
            No bookings yet
          </h2>

          <p className="mt-2 text-gray-600">
            Your service and package bookings will appear here.
          </p>

          <Link
            to="/services"
            className="mt-5 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
          >
            Explore Services
          </Link>
        </div>
      )}

      {!loading &&
        !error &&
        bookings.length > 0 &&
        filteredBookings.length === 0 && (
          <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
            <p className="text-gray-600">
              No bookings found with this status.
            </p>
          </div>
        )}

      {!loading && !error && filteredBookings.length > 0 && (
        <div className="space-y-5">
          {filteredBookings.map((booking) => {
            const isPackage =
              booking.bookingType === "PACKAGE";

            const itemName =
              booking.itemName ||
              (isPackage ? "Package booking" : "Service booking");

            const vendorName =
              booking.vendor?.businessName ||
              booking.vendor?.name ||
              "Vendor information unavailable";

            const canCancel = cancellableStatuses.has(
              booking.status,
            );
            const canPay = payableStatuses.has(booking.status);
            const isCompleted = booking.status === "COMPLETED";
            const existingReview =
              reviewsByBookingId[booking.id];
            const isConfirming =
              confirmCancelId === booking.id;
            const isCancelling = cancellingId === booking.id;

            return (
              <div
                key={booking.id}
                className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="text-xl font-semibold text-gray-900">
                        Booking #{booking.id}
                      </h2>

                      <span
                        className={`rounded-full px-3 py-1 text-sm font-medium ${getStatusClass(
                          booking.status,
                        )}`}
                      >
                        {booking.status.replaceAll("_", " ")}
                      </span>

                      <span className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-medium text-indigo-700">
                        {isPackage ? "Package" : "Service"}
                      </span>
                    </div>

                    <h3 className="mt-4 text-lg font-semibold text-gray-900">
                      {itemName}
                    </h3>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                          Event
                        </p>
                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {booking.event?.name ||
                            `Event #${booking.event?.id ?? "N/A"}`}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                          Vendor
                        </p>
                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {vendorName}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                          Event Date
                        </p>
                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {formatDate(booking.eventDate)}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                          Booking Date
                        </p>
                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {formatDate(booking.bookingDate)}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                          Quantity
                        </p>
                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {booking.quantity ?? 1}
                        </p>
                      </div>
                    </div>

                    {existingReview && (
                      <div className="mt-5 rounded-lg border border-gray-200 bg-gray-50 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-amber-600">
                              {"★".repeat(existingReview.rating)}
                              {"☆".repeat(
                                5 - existingReview.rating,
                              )}
                            </span>
                            <span className="text-xs font-medium text-gray-600">
                              ({existingReview.rating}/5)
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${getReviewStatusBadge(
                                existingReview.status,
                              )}`}
                            >
                              {existingReview.status}
                            </span>
                          </div>

                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                openReviewModal(booking)
                              }
                              className="text-xs font-medium text-blue-600 hover:text-blue-700"
                            >
                              Edit Review
                            </button>
                            <button
                              type="button"
                              disabled={
                                deletingReviewId ===
                                existingReview.id
                              }
                              onClick={() =>
                                void handleDeleteReview(
                                  booking.id,
                                  existingReview.id,
                                )
                              }
                              className="text-xs font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
                            >
                              {deletingReviewId ===
                              existingReview.id
                                ? "Deleting..."
                                : "Delete"}
                            </button>
                          </div>
                        </div>

                        {existingReview.comment && (
                          <p className="mt-2 text-sm text-gray-700">
                            {existingReview.comment}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="border-t border-gray-100 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0 lg:text-right">
                    <p className="text-sm text-gray-500">
                      Total Amount
                    </p>

                    <p className="mt-1 text-2xl font-bold text-gray-900">
                      {formatPrice(booking.totalAmount)}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-2 lg:justify-end">
                      {canPay && (
                        <Link
                          to={`/bookings/${booking.id}`}
                          className="inline-block rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-700"
                        >
                          Pay Now
                        </Link>
                      )}

                      {isCompleted && !existingReview && (
                        <button
                          type="button"
                          onClick={() =>
                            openReviewModal(booking)
                          }
                          className="inline-block rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-amber-600"
                        >
                          Rate & Review
                        </button>
                      )}

                      <Link
                        to={`/bookings/${booking.id}`}
                        className="inline-block rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
                      >
                        View Details
                      </Link>
                    </div>

                    {canCancel && !isConfirming && (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmCancelId(booking.id)
                          }
                          className="text-sm font-medium text-red-600 transition hover:text-red-700"
                        >
                          Cancel Booking
                        </button>
                      </div>
                    )}

                    {canCancel && isConfirming && (
                      <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-left lg:text-right">
                        <p className="text-xs font-medium text-red-800">
                          Cancel this booking?
                        </p>
                        <div className="mt-2 flex gap-2 lg:justify-end">
                          <button
                            type="button"
                            disabled={isCancelling}
                            onClick={() =>
                              void handleCancelBooking(
                                booking.id,
                              )
                            }
                            className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
                          >
                            {isCancelling
                              ? "Cancelling..."
                              : "Yes, Cancel"}
                          </button>
                          <button
                            type="button"
                            disabled={isCancelling}
                            onClick={() =>
                              setConfirmCancelId(null)
                            }
                            className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
                          >
                            Keep
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {reviewModalBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-xl font-bold text-gray-900">
              {reviewsByBookingId[reviewModalBooking.id]
                ? "Edit Your Review"
                : "Rate & Review Vendor"}
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              {reviewModalBooking.vendor?.businessName ||
                reviewModalBooking.vendor?.name ||
                "Vendor"}{" "}
              — Booking #{reviewModalBooking.id}
            </p>

            <form
              onSubmit={(e) => void handleSubmitReview(e)}
              className="mt-5 space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Rating
                </label>
                <div className="mt-2 flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className={`rounded-lg border px-3.5 py-2 text-lg font-semibold transition ${
                        rating >= star
                          ? "border-amber-400 bg-amber-50 text-amber-500"
                          : "border-gray-200 bg-white text-gray-400 hover:bg-gray-50"
                      }`}
                    >
                      ★
                    </button>
                  ))}
                  <span className="ml-2 text-sm font-medium text-gray-600">
                    {rating} / 5
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="review-comment"
                  className="block text-sm font-medium text-gray-700"
                >
                  Review Comment (Optional)
                </label>
                <textarea
                  id="review-comment"
                  rows={4}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share how the service, punctuality, and quality were..."
                  className="mt-1.5 w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={submittingReview}
                  onClick={closeReviewModal}
                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submittingReview
                    ? "Submitting..."
                    : "Submit Review"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default MyBookingsPage;