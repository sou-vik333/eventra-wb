import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import RazorpayPaymentButton from "../../components/payment/RazorpayPaymentButton";
import {
  cancelCustomerBooking,
  getBooking,
  moveBookingToPaymentPending,
} from "../../services/booking.service";
import {
  createPayment,
  getPaymentByBookingId,
} from "../../services/payment.service";

type PackageServiceSnapshot = {
  serviceId: number;
  name: string;
  description: string | null;
  quantity: number;
};

type PaymentInfo = {
  id: number;
  bookingId: number;
  amount: string | number;
  status: string;
  method?: string | null;
  transactionId?: string | null;
  paidAt?: string | null;
};

type Booking = {
  id: number;
  serviceId: number | null;
  packageId: number | null;
  packageNameSnapshot: string | null;
  packageServicesSnapshot: string | null;
  status: string;
  bookingDate: string;
  eventDate: string | null;
  startTime: string | null;
  endTime: string | null;
  quantity: number;
  totalAmount: string | number;
  notes: string | null;
  event: {
    id: number;
    name: string;
    type: string;
    eventDate: string | null;
    location?: {
      name?: string;
    } | null;
  };
  vendor: {
    id: number;
    businessName: string;
    description: string | null;
    phone: string | null;
    email: string | null;
  };
  service: {
    id: number;
    name: string;
    description: string | null;
    basePrice: string;
  } | null;
  package: {
    id: number;
    name: string;
    description: string | null;
    price: string;
  } | null;
  packageServices: PackageServiceSnapshot[];
};

const cancellableStatuses = new Set([
  "PENDING",
  "ACCEPTED",
  "PAYMENT_PENDING",
]);

const payableStatuses = new Set([
  "ACCEPTED",
  "PAYMENT_PENDING",
]);

function formatDate(value: string | null) {
  if (!value) return "Not specified";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatAmount(value: string | number) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "Amount unavailable";
  }

  return amount.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });
}

function formatStatus(status: string) {
  return status.replaceAll("_", " ");
}

function getStatusColor(status: string) {
  switch (status) {
    case "CONFIRMED":
    case "COMPLETED":
      return "bg-green-100 text-green-700";

    case "ACCEPTED":
      return "bg-blue-100 text-blue-700";

    case "REJECTED":
    case "CANCELLED":
      return "bg-red-100 text-red-700";

    case "PAYMENT_PENDING":
      return "bg-yellow-100 text-yellow-700";

    case "IN_PROGRESS":
      return "bg-indigo-100 text-indigo-700";

    default:
      return "bg-gray-100 text-gray-700";
  }
}

export default function BookingDetailsPage() {
  const { id } = useParams();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [payment, setPayment] = useState<PaymentInfo | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [preparingPayment, setPreparingPayment] =
    useState(false);
  const [error, setError] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [actionError, setActionError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const loadBookingAndPayment = useCallback(async () => {
    if (!id || !Number.isInteger(Number(id)) || Number(id) <= 0) {
      throw new Error("Invalid booking ID");
    }

    const bookingId = Number(id);
    const response = await getBooking(bookingId);
    const bookingData: Booking | undefined =
      response?.data?.booking;

    if (!bookingData) {
      throw new Error("Booking details could not be loaded");
    }

    let currentBooking = bookingData;

    if (currentBooking.status === "ACCEPTED") {
      const movedResponse =
        await moveBookingToPaymentPending(bookingId);
      const movedBooking =
        movedResponse?.data?.booking ?? movedResponse?.booking;

      if (movedBooking?.status) {
        currentBooking = {
          ...currentBooking,
          status: movedBooking.status,
        };
      } else {
        currentBooking = {
          ...currentBooking,
          status: "PAYMENT_PENDING",
        };
      }
    }

    setBooking(currentBooking);

    try {
      const paymentResponse =
        await getPaymentByBookingId(bookingId);
      const existingPayment =
        paymentResponse?.data?.payment ??
        paymentResponse?.payment ??
        null;

      if (existingPayment) {
        setPayment(existingPayment);
        return;
      }
    } catch {
      setPayment(null);
    }

    if (payableStatuses.has(currentBooking.status)) {
      setPreparingPayment(true);
      setPaymentError("");

      try {
        const createdResponse =
          await createPayment(bookingId);
        const createdPayment =
          createdResponse?.data?.payment ??
          createdResponse?.payment ??
          null;

        setPayment(createdPayment);
      } catch (err) {
        setPaymentError(
          err instanceof Error
            ? err.message
            : "Unable to initialize payment for this booking",
        );
      } finally {
        setPreparingPayment(false);
      }
    }
  }, [id]);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        setLoading(true);
        setError("");
        await loadBookingAndPayment();
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load booking details",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void init();

    return () => {
      active = false;
    };
  }, [loadBookingAndPayment]);

  async function handleCancelBooking() {
    if (!booking) {
      return;
    }

    try {
      setCancelling(true);
      setActionError("");

      const response = await cancelCustomerBooking(booking.id);
      const updatedBooking =
        response?.data?.booking ?? response?.booking;

      setBooking((prev) =>
        prev
          ? {
              ...prev,
              status: updatedBooking?.status ?? "CANCELLED",
            }
          : prev,
      );
      setConfirmCancel(false);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to cancel this booking. Please try again.",
      );
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-gray-600">Loading booking details...</p>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-gray-900">
          Unable to Load Booking
        </h1>

        <p className="mt-3 text-gray-600">
          {error || "Booking not found"}
        </p>

        <Link
          to="/bookings"
          className="mt-6 inline-block rounded-lg bg-purple-600 px-5 py-3 text-white hover:bg-purple-700"
        >
          Back to My Bookings
        </Link>
      </div>
    );
  }

  const isPackageBooking =
    booking.packageId !== null;

  let snapshotServices: PackageServiceSnapshot[] = [];

  if (isPackageBooking && booking.packageServicesSnapshot) {
    try {
      const parsedSnapshot = JSON.parse(
        booking.packageServicesSnapshot,
      );

      if (Array.isArray(parsedSnapshot)) {
        snapshotServices = parsedSnapshot;
      }
    } catch {
      snapshotServices = [];
    }
  }

  const includedServices =
    snapshotServices.length > 0
      ? snapshotServices
      : booking.packageServices ?? [];

  const itemName = isPackageBooking
    ? booking.packageNameSnapshot ??
      booking.package?.name ??
      `Package #${booking.packageId}`
    : booking.service?.name ?? `Service #${booking.serviceId}`;

  const itemDescription = isPackageBooking
    ? booking.package?.description
    : booking.service?.description;

  const canCancel = cancellableStatuses.has(booking.status);
  const canPay = payableStatuses.has(booking.status);

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8">
          <Link
            to="/bookings"
            className="text-sm font-medium text-purple-600 hover:text-purple-700"
          >
            ← Back to My Bookings
          </Link>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Booking Details
              </h1>

              <p className="mt-1 text-sm text-gray-500">
                Booking ID: #{booking.id}
              </p>
            </div>

            <span
              className={`rounded-full px-4 py-2 text-xs font-semibold ${getStatusColor(booking.status)}`}
            >
              {formatStatus(booking.status)}
            </span>
          </div>
        </div>

        {actionError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-700">{actionError}</p>
          </div>
        )}

        <div className="space-y-6">
          <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-purple-600">
              {isPackageBooking ? "Package Booking" : "Service Booking"}
            </p>

            <h2 className="mt-3 text-2xl font-bold text-gray-900">
              {itemName}
            </h2>

            <p className="mt-2 text-sm text-gray-600">
              {itemDescription || "No description available"}
            </p>

            {isPackageBooking && (
              <div className="mt-5 border-t border-gray-100 pt-5">
                <h3 className="font-semibold text-gray-900">
                  Included Services ({includedServices.length})
                </h3>

                {includedServices.length === 0 ? (
                  <p className="mt-2 text-sm text-gray-500">
                    No service snapshot available.
                  </p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {includedServices.map((item, index) => (
                      <div
                        key={`${item.serviceId}-${index}`}
                        className="flex items-start justify-between gap-4 rounded-lg bg-gray-50 p-3 text-sm"
                      >
                        <div>
                          <p className="font-medium text-gray-800">
                            {item.name ??
                              `Service #${item.serviceId}`}
                          </p>

                          {item.description && (
                            <p className="mt-1 text-gray-500">
                              {item.description}
                            </p>
                          )}
                        </div>

                        <span className="shrink-0 text-gray-600">
                          Qty: {item.quantity}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 border-t border-gray-100 pt-5">
              <div className="flex justify-between text-sm text-gray-600">
                <span>Quantity</span>
                <span>{booking.quantity}</span>
              </div>

              <div className="mt-3 flex justify-between">
                <span className="font-semibold text-gray-900">
                  Total Amount
                </span>

                <span className="text-xl font-bold text-purple-700">
                  {formatAmount(booking.totalAmount)}
                </span>
              </div>
            </div>
          </section>

          {(canPay || payment) && (
            <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-gray-900">
                Payment Details
              </h2>

              {preparingPayment && (
                <p className="mt-3 text-sm text-gray-600">
                  Preparing payment session...
                </p>
              )}

              {paymentError && (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {paymentError}
                </div>
              )}

              {payment && (
                <div className="mt-4 space-y-2 text-sm text-gray-700">
                  <div className="flex justify-between">
                    <span className="text-gray-500">
                      Payment Status
                    </span>
                    <span className="font-semibold text-gray-900">
                      {payment.status}
                    </span>
                  </div>

                  {payment.transactionId && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">
                        Transaction ID
                      </span>
                      <span className="font-mono text-xs text-gray-800">
                        {payment.transactionId}
                      </span>
                    </div>
                  )}

                  {payment.paidAt && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">
                        Paid On
                      </span>
                      <span className="font-medium text-gray-900">
                        {formatDate(payment.paidAt)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {canPay &&
                payment &&
                payment.status !== "SUCCESS" && (
                  <div className="mt-6">
                    <RazorpayPaymentButton
                      paymentId={payment.id}
                      amount={Number(booking.totalAmount)}
                      name="Eventra WB"
                      description={`${itemName} - Booking #${booking.id}`}
                      onSuccess={loadBookingAndPayment}
                    />
                  </div>
                )}
            </section>
          )}

          <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-gray-900">
              Event Information
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-sm text-gray-500">Event Name</p>
                <p className="mt-1 font-medium text-gray-900">
                  {booking.event.name}
                </p>
              </div>

              <div>
                <p className="text-sm text-gray-500">Event Type</p>
                <p className="mt-1 font-medium text-gray-900">
                  {booking.event.type.replaceAll("_", " ")}
                </p>
              </div>

              <div>
                <p className="text-sm text-gray-500">Event Date</p>
                <p className="mt-1 font-medium text-gray-900">
                  {formatDate(booking.eventDate)}
                </p>
              </div>

              <div>
                <p className="text-sm text-gray-500">Booking Date</p>
                <p className="mt-1 font-medium text-gray-900">
                  {formatDate(booking.bookingDate)}
                </p>
              </div>

              {booking.event.location?.name && (
                <div>
                  <p className="text-sm text-gray-500">Event Location</p>
                  <p className="mt-1 font-medium text-gray-900">
                    {booking.event.location.name}
                  </p>
                </div>
              )}
            </div>

            {booking.notes && (
              <div className="mt-5 border-t border-gray-100 pt-4">
                <p className="text-sm text-gray-500">
                  Special Requirements
                </p>

                <p className="mt-2 text-gray-800">
                  {booking.notes}
                </p>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-gray-900">
              Vendor Information
            </h2>

            <h3 className="mt-4 text-xl font-semibold text-gray-900">
              {booking.vendor.businessName}
            </h3>

            {booking.vendor.description && (
              <p className="mt-2 text-sm text-gray-600">
                {booking.vendor.description}
              </p>
            )}

            <div className="mt-4 space-y-2 text-sm text-gray-700">
              {booking.vendor.phone && (
                <p>Phone: {booking.vendor.phone}</p>
              )}

              {booking.vendor.email && (
                <p>Email: {booking.vendor.email}</p>
              )}
            </div>
          </section>

          {canCancel && (
            <section className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">
                    Cancel Booking
                  </h2>
                  <p className="mt-1 text-sm text-gray-600">
                    You can cancel this booking before payment is completed.
                  </p>
                </div>

                {!confirmCancel ? (
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700 transition hover:bg-red-100"
                  >
                    Cancel Booking
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={() => void handleCancelBooking()}
                      className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
                    >
                      {cancelling
                        ? "Cancelling..."
                        : "Confirm Cancel"}
                    </button>
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={() => setConfirmCancel(false)}
                      className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
                    >
                      Keep Booking
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}