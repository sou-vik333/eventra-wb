import { db } from "../prisma/db.js";

import {
  findPaymentByRazorpayOrderId,
  findTransactionByGatewayId,
  createTransaction,
  updatePayment,
  updateTransactionStatus,
} from "../repositories/payment.repository.js";

import {
  findBookingById,
  updateBookingStatus,
} from "../repositories/booking.repository.js";

type RazorpayPaymentData = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
};

export async function processRazorpayPaymentCaptured(
  paymentData: RazorpayPaymentData,
) {
  const updatedPayment = await db.transaction(
    async (tx) => {
      const payment =
        await findPaymentByRazorpayOrderId(
          paymentData.order_id,
          tx.orm,
        );

      if (!payment) {
        throw new Error(
          "Eventra payment not found for Razorpay order",
        );
      }

      const expectedAmount =
        Math.round(Number(payment.amount) * 100);

      if (paymentData.amount !== expectedAmount) {
        throw new Error(
          "Razorpay payment amount does not match Eventra payment",
        );
      }

      if (paymentData.currency !== "INR") {
        throw new Error(
          "Razorpay payment currency does not match INR",
        );
      }

      if (paymentData.status !== "captured") {
        throw new Error(
          "Razorpay payment is not captured",
        );
      }

      if (payment.status === "REFUNDED") {
        throw new Error(
          "Refunded payment cannot be marked as successful",
        );
      }

      if (
        payment.status === "SUCCESS" &&
        payment.transactionId &&
        payment.transactionId !== paymentData.id
      ) {
        throw new Error(
          "Payment has already been completed with another transaction",
        );
      }

      const booking = await findBookingById(
        payment.bookingId,
      );

      if (!booking) {
        throw new Error(
          "Eventra booking not found for payment",
        );
      }

      if (
        booking.status !== "PAYMENT_PENDING" &&
        booking.status !== "CONFIRMED"
      ) {
        throw new Error(
          `Booking cannot be confirmed from ${booking.status} status`,
        );
      }

      let currentPayment = payment;

      if (payment.status !== "SUCCESS") {
        const result = await updatePayment(
          payment.id,
          {
            status: "SUCCESS",
            method: "RAZORPAY",
            transactionId: paymentData.id,
            paidAt: new Date(),
          },
          tx.orm,
        );

        if (!result) {
          throw new Error(
            "Unable to update Eventra payment",
          );
        }

        currentPayment = result;
      }

      if (booking.status !== "CONFIRMED") {
        const updatedBooking =
          await updateBookingStatus(
            payment.bookingId,
            "CONFIRMED",
            tx.orm,
          );

        if (!updatedBooking) {
          throw new Error(
            "Unable to confirm Eventra booking",
          );
        }
      }

      return currentPayment;
    },
  );

  let existingTransaction =
    await findTransactionByGatewayId(
      paymentData.id,
    );

  let transaction;

  if (!existingTransaction) {
    try {
      transaction = await createTransaction({
        paymentId: updatedPayment.id,
        gateway: "RAZORPAY",
        gatewayId: paymentData.id,
        amount: Number(updatedPayment.amount),
        status: "SUCCESS",
        metadata: JSON.stringify({
          razorpayOrderId: paymentData.order_id,
        }),
      });
    } catch (error) {
      existingTransaction =
        await findTransactionByGatewayId(
          paymentData.id,
        );

      if (!existingTransaction) {
        throw error;
      }
    }
  }

  if (existingTransaction) {
    if (
      existingTransaction.status !== "SUCCESS"
    ) {
      transaction =
        await updateTransactionStatus(
          existingTransaction.id,
          {
            status: "SUCCESS",
            gatewayId: paymentData.id,
            metadata: JSON.stringify({
              razorpayOrderId: paymentData.order_id,
            }),
          },
        );
    } else {
      transaction = existingTransaction;
    }
  }

  return {
    payment: updatedPayment,
    transaction,
  };
}

export async function processRazorpayPaymentFailed(
  paymentData: RazorpayPaymentData,
) {
  const result = await db.transaction(
    async (tx) => {
      const payment =
        await findPaymentByRazorpayOrderId(
          paymentData.order_id,
          tx.orm,
        );

      if (!payment) {
        throw new Error(
          "Eventra payment not found for Razorpay order",
        );
      }

      if (
        payment.status === "SUCCESS" ||
        payment.status === "REFUNDED"
      ) {
        return {
          payment,
          skipped: true,
        };
      }

      const expectedAmount =
        Math.round(Number(payment.amount) * 100);

      if (paymentData.amount !== expectedAmount) {
        throw new Error(
          "Razorpay payment amount does not match Eventra payment",
        );
      }

      if (paymentData.currency !== "INR") {
        throw new Error(
          "Razorpay payment currency does not match INR",
        );
      }

      if (paymentData.status !== "failed") {
        throw new Error(
          "Razorpay payment status is not failed",
        );
      }

      const updatedPayment = await updatePayment(
        payment.id,
        {
          status: "FAILED",
          method: "RAZORPAY",
          transactionId: paymentData.id,
        },
        tx.orm,
      );

      if (!updatedPayment) {
        throw new Error(
          "Unable to update Eventra payment",
        );
      }

      return {
        payment: updatedPayment,
        skipped: false,
      };
    },
  );

  if (result.skipped) {
    const existingTransaction =
      await findTransactionByGatewayId(
        paymentData.id,
      );

    return {
      payment: result.payment,
      transaction: existingTransaction ?? null,
    };
  }

  let existingTransaction =
    await findTransactionByGatewayId(
      paymentData.id,
    );

  let transaction;

  if (!existingTransaction) {
    try {
      transaction = await createTransaction({
        paymentId: result.payment.id,
        gateway: "RAZORPAY",
        gatewayId: paymentData.id,
        amount: Number(result.payment.amount),
        status: "FAILED",
        metadata: JSON.stringify({
          razorpayOrderId: paymentData.order_id,
        }),
      });
    } catch (error) {
      existingTransaction =
        await findTransactionByGatewayId(
          paymentData.id,
        );

      if (!existingTransaction) {
        throw error;
      }
    }
  }

  if (existingTransaction) {
    if (
      existingTransaction.status !== "FAILED"
    ) {
      transaction =
        await updateTransactionStatus(
          existingTransaction.id,
          {
            status: "FAILED",
            gatewayId: paymentData.id,
            metadata: JSON.stringify({
              razorpayOrderId: paymentData.order_id,
            }),
          },
        );
    } else {
      transaction = existingTransaction;
    }
  }

  return {
    payment: result.payment,
    transaction,
  };
}