
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { createBooking } from "../../services/booking.service";
import { getMyEvents } from "../../services/event.service";
import { getPackageById } from "../../services/package.service";
import { getServiceById } from "../../services/service.service";
import { getVendorById } from "../../services/vendor.service";

type Event = {
  id: number;
  name: string;
  type: string;
  eventDate: string | null;
  status: string;
};

type PackageRecord = {
  id: number;
  vendorId: number;
  name: string;
  description: string | null;
  price: string | number;
  isActive: boolean;
};

type VendorPackage = {
  package: PackageRecord;
  services: {
    packageId: number;
    serviceId: number;
    quantity: number;
  }[];
};

type Vendor = {
  id: number;
  businessName: string;
  isVerified: boolean;
  status: string;
};

function PackageBookingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const packageId = Number(searchParams.get("packageId"));

  const [packageData, setPackageData] =
    useState<VendorPackage | null>(null);

  const [serviceNames, setServiceNames] =
    useState<Record<number, string>>({});

  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");

  const [eventDate, setEventDate] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadBookingData() {
      if (!Number.isInteger(packageId) || packageId <= 0) {
        setError("Invalid package information.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const [packageResponse, eventResponse] =
          await Promise.all([
            getPackageById(packageId),
            getMyEvents(),
          ]);

        const loadedPackage: VendorPackage | null =
          packageResponse?.data?.package
            ? packageResponse.data
            : null;

        if (!loadedPackage?.package?.isActive) {
          throw new Error("Package not found or no longer available.");
        }

        const loadedEvents: Event[] =
          eventResponse?.data?.events ?? [];

        setPackageData(loadedPackage);
        setEvents(loadedEvents);

        const serviceResults = await Promise.all(
          loadedPackage.services.map(async (service) => {
            try {
              const serviceResponse = await getServiceById(
                service.serviceId,
              );

              return {
                id: service.serviceId,
                name:
                  serviceResponse?.data?.service?.name ??
                  `Service #${service.serviceId}`,
              };
            } catch {
              return {
                id: service.serviceId,
                name: `Service #${service.serviceId}`,
              };
            }
          }),
        );

        const names: Record<number, string> = {};

        serviceResults.forEach((service) => {
          names[service.id] = service.name;
        });

        setServiceNames(names);

        const vendorResponse = await getVendorById(
          loadedPackage.package.vendorId,
        );

        const loadedVendor =
          vendorResponse?.data?.vendor ?? null;

        if (!loadedVendor) {
          throw new Error("Vendor information is unavailable.");
        }

        setVendor(loadedVendor);

        const availableEvents = loadedEvents.filter(
          (event) =>
            event.status !== "CANCELLED" &&
            event.status !== "COMPLETED",
        );

        if (availableEvents.length > 0) {
          setSelectedEventId(String(availableEvents[0].id));

          if (availableEvents[0].eventDate) {
            setEventDate(
              availableEvents[0].eventDate.slice(0, 10),
            );
          }
        }
      } catch (loadError) {
        if (loadError instanceof Error) {
          setError(loadError.message);
        } else {
          setError("Failed to load booking information.");
        }
      } finally {
        setLoading(false);
      }
    }

    void loadBookingData();
  }, [packageId]);

  function handleEventChange(eventId: string) {
    setSelectedEventId(eventId);

    const selectedEvent = events.find(
      (event) => event.id === Number(eventId),
    );

    setEventDate(
      selectedEvent?.eventDate
        ? selectedEvent.eventDate.slice(0, 10)
        : "",
    );
  }

  function formatPrice(price: string | number) {
    const numericPrice = Number(price);

    if (!Number.isFinite(numericPrice)) {
      return "Price unavailable";
    }

    return `₹${numericPrice.toLocaleString("en-IN")}`;
  }

  async function handleSubmit(
    submitEvent: React.FormEvent<HTMLFormElement>,
  ) {
    submitEvent.preventDefault();

    if (!packageData || !vendor || !selectedEventId) {
      setError("Please select an event before booking.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const response = await createBooking({
        eventId: Number(selectedEventId),
        vendorId: vendor.id,
        packageId: packageData.package.id,
        eventDate: eventDate
          ? new Date(`${eventDate}T00:00:00`).toISOString()
          : undefined,
        quantity,
        notes: notes.trim() || undefined,
      });

      const bookingId =
        response?.data?.booking?.id ??
        response?.booking?.id;

      if (bookingId) {
        navigate(`/bookings/${bookingId}`);
      } else {
        navigate(`/events/${selectedEventId}`);
      }
    } catch (bookingError) {
      if (bookingError instanceof Error) {
        setError(bookingError.message);
      } else {
        setError("Failed to create booking.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-12">
        <div className="mx-auto max-w-3xl rounded-2xl border bg-white p-8 text-center">
          <p className="text-gray-600">
            Loading package booking information...
          </p>
        </div>
      </div>
    );
  }

  if (error && (!packageData || !vendor)) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-12">
        <div className="mx-auto max-w-3xl rounded-2xl border bg-white p-8 text-center">
          <h1 className="text-xl font-bold text-red-700">
            Unable to create package booking
          </h1>

          <p className="mt-3 text-sm text-red-600">
            {error}
          </p>

          <button
            type="button"
            onClick={() => navigate("/packages")}
            className="mt-6 rounded-lg bg-purple-600 px-5 py-3 font-medium text-white"
          >
            Back to Packages
          </button>
        </div>
      </div>
    );
  }

  if (!packageData || !vendor) {
    return null;
  }

  const currentPackage = packageData.package;

  const availableEvents = events.filter(
    (event) =>
      event.status !== "CANCELLED" &&
      event.status !== "COMPLETED",
  );

  const estimatedTotal =
    Number(currentPackage.price) * quantity;

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <button
          type="button"
          onClick={() => navigate(`/packages/${packageId}`)}
          className="mb-6 text-sm font-medium text-purple-600 hover:text-purple-700"
        >
          ← Back to Package
        </button>

        <div className="mb-6 rounded-2xl border bg-white p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-purple-600">
            Package Booking
          </p>

          <h1 className="mt-3 text-2xl font-bold text-gray-900">
            {currentPackage.name}
          </h1>

          <p className="mt-3 text-sm leading-6 text-gray-600">
            {currentPackage.description ||
              "No description provided."}
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg bg-purple-50 p-4">
              <p className="text-xs text-purple-700">
                Package Price
              </p>

              <p className="mt-1 text-xl font-bold text-gray-900">
                {formatPrice(currentPackage.price)}
              </p>
            </div>

            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-xs text-gray-500">
                Vendor
              </p>

              <p className="mt-1 font-bold text-gray-900">
                {vendor.businessName}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <h2 className="font-semibold text-gray-900">
              Included Services ({packageData.services.length})
            </h2>

            {packageData.services.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">
                No services listed in this package.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {packageData.services.map((service) => (
                  <div
                    key={`${service.packageId}-${service.serviceId}`}
                    className="flex justify-between rounded-lg bg-gray-50 p-3 text-sm"
                  >
                    <span className="text-gray-700">
                      {serviceNames[service.serviceId] ??
                        `Service #${service.serviceId}`}
                    </span>

                    <span className="font-medium text-gray-700">
                      Qty: {service.quantity}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {availableEvents.length === 0 ? (
          <div className="rounded-2xl border bg-white p-8 text-center shadow-sm">
            <h2 className="text-lg font-semibold text-gray-900">
              No Available Events
            </h2>

            <p className="mt-2 text-sm text-gray-600">
              Create an event before booking this package.
            </p>

            <button
              type="button"
              onClick={() => navigate("/events/create")}
              className="mt-6 rounded-lg bg-purple-600 px-5 py-3 font-medium text-white"
            >
              Create Event
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border bg-white p-6 shadow-sm"
          >
            <h2 className="text-xl font-bold text-gray-900">
              Booking Information
            </h2>

            {error && (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
                {error}
              </p>
            )}

            <div className="mt-6">
              <label
                htmlFor="event"
                className="block text-sm font-medium text-gray-700"
              >
                Select Event
              </label>

              <select
                id="event"
                value={selectedEventId}
                onChange={(inputEvent) =>
                  handleEventChange(inputEvent.target.value)
                }
                required
                className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-sm"
              >
                <option value="">Choose an event</option>

                {availableEvents.map((event) => (
                  <option key={event.id} value={event.id}>
                    {event.name} ({event.type.replaceAll("_", " ")})
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="eventDate"
                  className="block text-sm font-medium text-gray-700"
                >
                  Event Date
                </label>

                <input
                  id="eventDate"
                  type="date"
                  value={eventDate}
                  onChange={(inputEvent) =>
                    setEventDate(inputEvent.target.value)
                  }
                  min={new Date().toISOString().slice(0, 10)}
                  required
                  className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="quantity"
                  className="block text-sm font-medium text-gray-700"
                >
                  Package Quantity
                </label>

                <input
                  id="quantity"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(inputEvent) =>
                    setQuantity(
                      Math.max(1, Number(inputEvent.target.value)),
                    )
                  }
                  required
                  className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-sm"
                />
              </div>
            </div>

            <div className="mt-5">
              <label
                htmlFor="notes"
                className="block text-sm font-medium text-gray-700"
              >
                Special Requirements
              </label>

              <textarea
                id="notes"
                value={notes}
                onChange={(inputEvent) =>
                  setNotes(inputEvent.target.value)
                }
                rows={5}
                maxLength={2000}
                placeholder="Add any special requirements or instructions..."
                className="mt-2 w-full resize-none rounded-lg border border-gray-300 px-4 py-3 text-sm"
              />

              <p className="mt-1 text-right text-xs text-gray-400">
                {notes.length}/2000
              </p>
            </div>

            <div className="mt-6 rounded-xl bg-purple-50 p-5">
              <p className="text-sm text-gray-600">
                Estimated Total
              </p>

              <p className="mt-1 text-2xl font-bold text-gray-900">
                {formatPrice(estimatedTotal)}
              </p>

              <p className="mt-1 text-xs text-gray-500">
                {formatPrice(currentPackage.price)} × {quantity}
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedEventId}
              className="mt-6 w-full rounded-lg bg-purple-600 px-5 py-3.5 text-sm font-semibold text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Creating Booking..."
                : "Confirm Package Booking"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default PackageBookingPage;
