import { useEffect, useMemo, useState } from "react";

import {
  getVendorBookings,
  updateVendorBookingStatus,
} from "../../services/booking.service";

import {
  getServiceById,
} from "../../services/service.service";

type Booking = {
  id: number;
  status: string;
  totalAmount: string | number;
  eventDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  notes?: string | null;
  eventId?: number;
  serviceId?: number | null;
  packageId?: number | null;
  packageNameSnapshot?: string | null;
  packageServicesSnapshot?: string | null;
  vendorId?: number;
  quantity?: number;
};

type Service = {
  id: number;
  name: string;
};

type VendorActionStatus =
  | "ACCEPTED"
  | "REJECTED"
  | "IN_PROGRESS"
  | "COMPLETED";

const statusOptions = [
  "ALL",
  "PENDING",
  "ACCEPTED",
  "PAYMENT_PENDING",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
];

function formatPrice(amount: string | number) {
  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount)) {
    return "₹0";
  }

  return `₹${numericAmount.toLocaleString("en-IN")}`;
}

function formatDate(date?: string | null) {
  if (!date) {
    return "Date not specified";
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

function formatTime(time?: string | null) {
  if (!time) {
    return null;
  }

  const parsedTime = new Date(time);

  if (Number.isNaN(parsedTime.getTime())) {
    return time;
  }

  return parsedTime.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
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

function VendorBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedStatus, setSelectedStatus] = useState("ALL");

  const [services, setServices] =
    useState<Record<number, Service>>({});

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [updatingBookingId, setUpdatingBookingId] =
    useState<number | null>(null);

  async function loadServiceNames(
    bookingList: Booking[],
  ) {
    const serviceIds = [
      ...new Set(
        bookingList
          .filter(
            (booking) =>
              booking.serviceId != null &&
              booking.packageId == null,
          )
          .map((booking) => booking.serviceId!),
      ),
    ];

    const results = await Promise.all(
      serviceIds.map(async (serviceId) => {
        try {
          const response = await getServiceById(serviceId);

          const service =
            response?.data?.service ??
            response?.service ??
            null;

          if (service) {
            return {
              id: serviceId,
              service: {
                id: service.id,
                name: service.name,
              },
            };
          }
        } catch {
          return null;
        }

        return null;
      }),
    );

    const serviceMap: Record<number, Service> = {};

    results.forEach((result) => {
      if (result?.service) {
        serviceMap[result.id] = result.service;
      }
    });

    setServices(serviceMap);
  }

  async function loadBookings() {
    const response = await getVendorBookings();

    const bookingData =
      response?.data?.bookings ??
      response?.bookings ??
      response;

    const bookingList = Array.isArray(bookingData)
      ? bookingData
      : [];

    setBookings(bookingList);

    await loadServiceNames(bookingList);
  }

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        setLoading(true);
        setError("");

        const response = await getVendorBookings();

        if (cancelled) {
          return;
        }

        const bookingData =
          response?.data?.bookings ??
          response?.bookings ??
          response;

        const bookingList = Array.isArray(bookingData)
          ? bookingData
          : [];

        setBookings(bookingList);

        const serviceIds = [
          ...new Set<number>(
            bookingList
              .filter(
                (booking: Booking) =>
                  booking.serviceId != null &&
                  booking.packageId == null,
              )
              .map(
                (booking: Booking) =>
                  booking.serviceId!,
              ),
          ),
        ];

        const results = await Promise.all(
          serviceIds.map(async (serviceId) => {
            try {
              const serviceResponse =
                await getServiceById(serviceId);

              return {
                id: serviceId,
                service:
                  serviceResponse?.data?.service ??
                  serviceResponse?.service ??
                  null,
              };
            } catch {
              return null;
            }
          }),
        );

        if (cancelled) {
          return;
        }

        const serviceMap: Record<number, Service> = {};

        results.forEach((result) => {
          if (result?.service) {
            serviceMap[result.id] = {
              id: result.service.id,
              name: result.service.name,
            };
          }
        });

        setServices(serviceMap);
      } catch (err) {
        if (cancelled) {
          return;
        }

        console.error(
          "Failed to load vendor bookings:",
          err,
        );

        setError(
          "Unable to load bookings. Please try again.",
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void initialize();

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

  async function handleStatusUpdate(
    bookingId: number,
    status: VendorActionStatus,
  ) {
    try {
      setUpdatingBookingId(bookingId);
      setError("");

      await updateVendorBookingStatus(
        bookingId,
        {
          status,
        },
      );

      await loadBookings();
    } catch (err) {
      console.error(
        "Failed to update booking status:",
        err,
      );

      setError(
        "Unable to update booking status. Please try again.",
      );
    } finally {
      setUpdatingBookingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">
          Vendor Bookings
        </h1>

        <p className="mt-2 text-gray-600">
          Review incoming requests and manage active event bookings.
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

      {loading && (
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
          <p className="text-gray-600">
            Loading bookings...
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-red-700">
            {error}
          </p>
        </div>
      )}

      {!loading &&
        !error &&
        bookings.length === 0 && (
          <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
            <h2 className="text-xl font-semibold text-gray-900">
              No bookings yet
            </h2>

            <p className="mt-2 text-gray-600">
              Customer booking requests will appear here.
            </p>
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

      {!loading && filteredBookings.length > 0 && (
        <div className="space-y-5">
          {filteredBookings.map((booking) => {
            const startTime = formatTime(
              booking.startTime,
            );

            const endTime = formatTime(
              booking.endTime,
            );

            const isUpdating =
              updatingBookingId === booking.id;

            const isPackageBooking =
              booking.packageId != null;

            const bookingName = isPackageBooking
              ? booking.packageNameSnapshot ||
                `Package #${booking.packageId}`
              : booking.serviceId != null
                ? services[booking.serviceId]?.name ||
                  `Service #${booking.serviceId}`
                : "Service not available";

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
                        {isPackageBooking ? "Package" : "Service"}
                      </span>
                    </div>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                          Event
                        </p>

                        <p className="mt-1 text-sm font-medium text-gray-900">
                          Event #{booking.eventId ?? "N/A"}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                          {isPackageBooking ? "Package" : "Service"}
                        </p>

                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {bookingName}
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
                          Quantity
                        </p>

                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {booking.quantity ?? 1}
                        </p>
                      </div>

                      {(startTime || endTime) && (
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                            Time
                          </p>

                          <p className="mt-1 text-sm font-medium text-gray-900">
                            {startTime ?? "--"} - {endTime ?? "--"}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-gray-100 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0 lg:text-right">
                    <p className="text-sm text-gray-500">
                      Total Amount
                    </p>

                    <p className="mt-1 text-2xl font-bold text-gray-900">
                      {formatPrice(booking.totalAmount)}
                    </p>
                  </div>
                </div>

                {booking.notes && (
                  <div className="mt-5 rounded-lg bg-gray-50 p-4">
                    <p className="text-sm font-medium text-gray-900">
                      Notes
                    </p>

                    <p className="mt-1 text-sm text-gray-600">
                      {booking.notes}
                    </p>
                  </div>
                )}

                {booking.status === "PENDING" && (
                  <div className="mt-5 flex flex-col gap-3 border-t border-gray-100 pt-5 sm:flex-row">
                    <button
                      type="button"
                      onClick={() =>
                        handleStatusUpdate(
                          booking.id,
                          "ACCEPTED",
                        )
                      }
                      disabled={isUpdating}
                      className="rounded-lg bg-green-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isUpdating
                        ? "Updating..."
                        : "Accept Booking"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleStatusUpdate(
                          booking.id,
                          "REJECTED",
                        )
                      }
                      disabled={isUpdating}
                      className="rounded-lg border border-red-300 bg-white px-5 py-2.5 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isUpdating
                        ? "Updating..."
                        : "Reject Booking"}
                    </button>
                  </div>
                )}

                {booking.status === "CONFIRMED" && (
                  <div className="mt-5 flex flex-col gap-3 border-t border-gray-100 pt-5 sm:flex-row">
                    <button
                      type="button"
                      onClick={() =>
                        handleStatusUpdate(
                          booking.id,
                          "IN_PROGRESS",
                        )
                      }
                      disabled={isUpdating}
                      className="rounded-lg bg-purple-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isUpdating
                        ? "Updating..."
                        : "Start Service"}
                    </button>
                  </div>
                )}

                {booking.status === "IN_PROGRESS" && (
                  <div className="mt-5 flex flex-col gap-3 border-t border-gray-100 pt-5 sm:flex-row">
                    <button
                      type="button"
                      onClick={() =>
                        handleStatusUpdate(
                          booking.id,
                          "COMPLETED",
                        )
                      }
                      disabled={isUpdating}
                      className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isUpdating
                        ? "Updating..."
                        : "Mark Completed"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default VendorBookingsPage;