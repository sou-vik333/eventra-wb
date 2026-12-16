import { Temporal } from "@js-temporal/polyfill";

import { db } from "../prisma/db.js";

import {
  createBooking,
  findBookingForCustomer,
  findBookingForVendor,
  findEventById,
  getBookingsByEventId,
  getBookingsByCustomerId,
  getBookingsByVendorId,
  updateBookingStatus,
} from "../repositories/booking.repository.js";

import {
  findPaymentByBookingId,
  updatePayment,
} from "../repositories/payment.repository.js";

import {
  findVendorById,
  findVendorByUserId,
} from "../repositories/vendor.repository.js";

import { findServiceById } from "../repositories/service.repository.js";

import {
  findActivePackageById,
  findPackageById,
  getPackageServices,
} from "../repositories/package.repository.js";

import type {
  CreateBookingInput,
  UpdateBookingStatusInput,
} from "../validators/booking.validator.js";

type BookingStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "PAYMENT_PENDING"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

const allowedTransitions: Record<
  BookingStatus,
  BookingStatus[]
> = {
  PENDING: ["ACCEPTED", "REJECTED", "CANCELLED"],
  ACCEPTED: ["PAYMENT_PENDING", "CANCELLED"],
  REJECTED: [],
  PAYMENT_PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

const customerCancellableStatuses: BookingStatus[] = [
  "PENDING",
  "ACCEPTED",
  "PAYMENT_PENDING",
];

function validateStatusTransition(
  currentStatus: BookingStatus,
  nextStatus: BookingStatus,
) {
  if (!allowedTransitions[currentStatus].includes(nextStatus)) {
    throw new Error(
      `Invalid booking status transition from ${currentStatus} to ${nextStatus}`,
    );
  }
}

function temporalInstantToDate(
  value: Temporal.Instant | null,
) {
  if (!value) {
    return null;
  }

  return new Date(value.epochMilliseconds);
}

export async function createCustomerBooking(
  userId: number,
  data: CreateBookingInput,
) {
  const event = await findEventById(data.eventId);

  if (!event) {
    throw new Error("Event not found");
  }

  if (event.userId !== userId) {
    throw new Error(
      "You do not have permission to book for this event",
    );
  }

  if (
    event.status === "CANCELLED" ||
    event.status === "COMPLETED"
  ) {
    throw new Error(
      "Cannot create a booking for a cancelled or completed event",
    );
  }

  const vendor = await findVendorById(data.vendorId);

  if (!vendor) {
    throw new Error("Vendor not found");
  }

  if (vendor.status !== "ACTIVE") {
    throw new Error("Vendor is not currently active");
  }

  if (!vendor.isVerified) {
    throw new Error("Vendor is not verified");
  }

  const quantity = data.quantity ?? 1;

  if (data.serviceId !== undefined) {
    const service = await findServiceById(data.serviceId);

    if (!service) {
      throw new Error("Service not found");
    }

    if (!service.isActive) {
      throw new Error("Service is not currently active");
    }

    if (service.vendorId !== vendor.id) {
      throw new Error(
        "Selected service does not belong to this vendor",
      );
    }

    const basePrice = Number(service.basePrice);

    if (!Number.isFinite(basePrice) || basePrice <= 0) {
      throw new Error("Invalid service price");
    }

    return createBooking({
      eventId: data.eventId,
      vendorId: data.vendorId,
      serviceId: data.serviceId,
      eventDate:
        data.eventDate ??
        temporalInstantToDate(event.eventDate),
      startTime: data.startTime ?? null,
      endTime: data.endTime ?? null,
      quantity,
      totalAmount: basePrice * quantity,
      notes: data.notes ?? null,
    });
  }

  if (data.packageId !== undefined) {
    const packageRecord = await findActivePackageById(
      data.packageId,
    );

    if (!packageRecord) {
      throw new Error("Package not found or inactive");
    }

    if (packageRecord.vendorId !== vendor.id) {
      throw new Error(
        "Selected package does not belong to this vendor",
      );
    }

    const packageServices = await getPackageServices(
      packageRecord.id,
    );

    if (packageServices.length === 0) {
      throw new Error("This package has no services");
    }

    const packageServicesSnapshot = [];

    for (const packageService of packageServices) {
      const service = await findServiceById(
        packageService.serviceId,
      );

      if (!service) {
        throw new Error(
          `Package service ${packageService.serviceId} not found`,
        );
      }

      if (!service.isActive) {
        throw new Error(
          `Package service ${packageService.serviceId} is inactive`,
        );
      }

      if (service.vendorId !== vendor.id) {
        throw new Error(
          `Package service ${packageService.serviceId} does not belong to this vendor`,
        );
      }

      packageServicesSnapshot.push({
        serviceId: service.id,
        name: service.name,
        description: service.description,
        quantity: packageService.quantity,
      });
    }

    const packagePrice = Number(packageRecord.price);

    if (
      !Number.isFinite(packagePrice) ||
      packagePrice <= 0
    ) {
      throw new Error("Invalid package price");
    }

    return createBooking({
      eventId: data.eventId,
      vendorId: data.vendorId,
      packageId: packageRecord.id,
      packageNameSnapshot: packageRecord.name,
      packageServicesSnapshot: JSON.stringify(
        packageServicesSnapshot,
      ),
      eventDate:
        data.eventDate ??
        temporalInstantToDate(event.eventDate),
      startTime: data.startTime ?? null,
      endTime: data.endTime ?? null,
      quantity,
      totalAmount: packagePrice * quantity,
      notes: data.notes ?? null,
    });
  }

  throw new Error("Either serviceId or packageId is required");
}

export async function getCustomerBooking(
  bookingId: number,
  userId: number,
) {
  const bookingData = await findBookingForCustomer(
    bookingId,
    userId,
  );

  if (!bookingData) {
    throw new Error(
      "Booking not found or you do not have permission to access it",
    );
  }

  const vendor = await findVendorById(
    bookingData.booking.vendorId,
  );

  if (!vendor) {
    throw new Error("Vendor not found");
  }

  const baseResponse = {
    ...bookingData.booking,
    event: bookingData.event,
    vendor: {
      id: vendor.id,
      businessName: vendor.businessName,
      description: vendor.description,
      phone: vendor.phone,
      email: vendor.email,
      status: vendor.status,
      isVerified: vendor.isVerified,
    },
  };

  if (bookingData.booking.serviceId !== null) {
    const service = await findServiceById(
      bookingData.booking.serviceId,
    );

    if (!service) {
      throw new Error("Service not found");
    }

    return {
      ...baseResponse,
      service: {
        id: service.id,
        categoryId: service.categoryId,
        name: service.name,
        description: service.description,
        basePrice: service.basePrice,
        durationMinutes: service.durationMinutes,
        isActive: service.isActive,
      },
      package: null,
      packageServices: [],
    };
  }

  if (bookingData.booking.packageId !== null) {
    const packageRecord = await findPackageById(
      bookingData.booking.packageId,
    );

    if (!packageRecord) {
      throw new Error("Package not found");
    }

    const packageServices = await getPackageServices(
      packageRecord.id,
    );

    const services = await Promise.all(
      packageServices.map(async (packageService) => {
        const service = await findServiceById(
          packageService.serviceId,
        );

        return {
          serviceId: packageService.serviceId,
          quantity: packageService.quantity,
          service: service
            ? {
                id: service.id,
                categoryId: service.categoryId,
                name: service.name,
                description: service.description,
                basePrice: service.basePrice,
                durationMinutes: service.durationMinutes,
                isActive: service.isActive,
              }
            : null,
        };
      }),
    );

    return {
      ...baseResponse,
      service: null,
      package: {
        id: packageRecord.id,
        name:
          bookingData.booking.packageNameSnapshot ??
          packageRecord.name,
        description: packageRecord.description,
        price: packageRecord.price,
      },
      packageServices:
        bookingData.booking.packageServicesSnapshot
          ? JSON.parse(
              bookingData.booking.packageServicesSnapshot,
            )
          : services,
    };
  }

  throw new Error("Booking has no valid service or package");
}

export async function getCustomerEventBookings(
  eventId: number,
  userId: number,
) {
  const event = await findEventById(eventId);

  if (!event) {
    throw new Error("Event not found");
  }

  if (event.userId !== userId) {
    throw new Error(
      "You do not have permission to access this event",
    );
  }

  return getBookingsByEventId(eventId);
}

export async function getCustomerBookings(userId: number) {
  const bookings = await getBookingsByCustomerId(userId);

  const bookingDetails = await Promise.all(
    bookings.map(async (booking) => {
      const [event, vendor] = await Promise.all([
        findEventById(booking.eventId),
        findVendorById(booking.vendorId),
      ]);

      if (!event || !vendor) {
        return null;
      }

      let itemName = "Unknown";

      if (booking.packageId !== null) {
        itemName =
          booking.packageNameSnapshot ??
          `Package #${booking.packageId}`;
      } else if (booking.serviceId !== null) {
        const service = await findServiceById(
          booking.serviceId,
        );

        itemName =
          service?.name ?? `Service #${booking.serviceId}`;
      }

      return {
        ...booking,
        itemName,
        bookingType:
          booking.packageId !== null ? "PACKAGE" : "SERVICE",
        event: {
          id: event.id,
          name: event.name,
          type: event.type,
        },
        vendor: {
          id: vendor.id,
          businessName: vendor.businessName,
        },
      };
    }),
  );

  return bookingDetails.filter(
    (booking) => booking !== null,
  );
}

export async function getVendorBookings(userId: number) {
  const vendor = await findVendorByUserId(userId);

  if (!vendor) {
    throw new Error("Vendor profile not found");
  }

  return getBookingsByVendorId(vendor.id);
}

export async function updateVendorBookingStatus(
  userId: number,
  bookingId: number,
  data: UpdateBookingStatusInput,
) {
  const vendor = await findVendorByUserId(userId);

  if (!vendor) {
    throw new Error("Vendor profile not found");
  }

  const booking = await findBookingForVendor(
    bookingId,
    vendor.id,
  );

  if (!booking) {
    throw new Error(
      "Booking not found or you do not have permission to modify it",
    );
  }

  validateStatusTransition(
    booking.status,
    data.status,
  );

  return updateBookingStatus(
    bookingId,
    data.status,
  );
}

export async function moveBookingToPaymentPending(
  userId: number,
  bookingId: number,
) {
  const bookingData = await findBookingForCustomer(
    bookingId,
    userId,
  );

  if (!bookingData) {
    throw new Error(
      "Booking not found or you do not have permission to modify it",
    );
  }

  validateStatusTransition(
    bookingData.booking.status,
    "PAYMENT_PENDING",
  );

  return updateBookingStatus(
    bookingId,
    "PAYMENT_PENDING",
  );
}

export async function cancelCustomerBooking(
  userId: number,
  bookingId: number,
) {
  const bookingData = await findBookingForCustomer(
    bookingId,
    userId,
  );

  if (!bookingData) {
    throw new Error(
      "Booking not found or you do not have permission to cancel it",
    );
  }

  const currentStatus = bookingData.booking.status;

  if (
    !customerCancellableStatuses.includes(
      currentStatus,
    )
  ) {
    throw new Error(
      `Booking cannot be cancelled while in ${currentStatus} status`,
    );
  }

  validateStatusTransition(
    currentStatus,
    "CANCELLED",
  );

  return db.transaction(async (tx) => {
    const existingPayment =
      await findPaymentByBookingId(
        bookingId,
        tx.orm,
      );

    if (existingPayment) {
      if (
        existingPayment.status === "SUCCESS" ||
        existingPayment.status === "REFUNDED"
      ) {
        throw new Error(
          "Cannot cancel a booking with a completed payment",
        );
      }

      if (
        existingPayment.status === "PENDING" ||
        existingPayment.status === "PROCESSING"
      ) {
        await updatePayment(
          existingPayment.id,
          {
            status: "FAILED",
          },
          tx.orm,
        );
      }
    }

    const cancelledBooking =
      await updateBookingStatus(
        bookingId,
        "CANCELLED",
        tx.orm,
      );

    if (!cancelledBooking) {
      throw new Error(
        "Unable to cancel booking",
      );
    }

    return cancelledBooking;
  });
}