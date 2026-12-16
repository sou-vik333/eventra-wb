import { Request, Response } from "express";
import { generateEventPlanSchema } from "../validators/ai.validator.js";
import {
  generateAIEventPlan,
  getUserAIPlanById,
  getUserAIPlans,
} from "../services/ai.service.js";
import {
  sendError,
  sendSuccess,
} from "../utils/apiResponse.js";

export async function generateEventPlanController(
  req: Request,
  res: Response,
) {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return sendError(
        res,
        "Authentication required",
        "UNAUTHORIZED",
        401,
      );
    }

    const parsed = generateEventPlanSchema.safeParse(
      req.body,
    );

    if (!parsed.success) {
      return sendError(
        res,
        parsed.error.issues[0]?.message ||
          "Invalid AI planner request",
        "VALIDATION_ERROR",
        400,
      );
    }

    const result = await generateAIEventPlan(
      userId,
      parsed.data,
    );

    return sendSuccess(
      res,
      "Event plan generated successfully",
      result,
      201,
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "CONVERSATION_NOT_FOUND"
    ) {
      return sendError(
        res,
        "AI conversation not found",
        "NOT_FOUND",
        404,
      );
    }

    console.error("AI event plan error:", error);

    const detail =
      error instanceof Error
        ? error.message
        : "Failed to generate AI event plan";

    return sendError(
      res,
      detail,
      "INTERNAL_SERVER_ERROR",
      500,
    );
  }
}

export async function getAIPlansController(
  req: Request,
  res: Response,
) {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return sendError(
        res,
        "Authentication required",
        "UNAUTHORIZED",
        401,
      );
    }

    const conversations = await getUserAIPlans(userId);

    return sendSuccess(
      res,
      "AI conversations fetched successfully",
      {
        conversations,
      },
    );
  } catch (error) {
    console.error("Fetch AI plans error:", error);

    return sendError(
      res,
      "Failed to fetch AI conversations",
      "INTERNAL_SERVER_ERROR",
      500,
    );
  }
}

export async function getAIPlanByIdController(
  req: Request,
  res: Response,
) {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return sendError(
        res,
        "Authentication required",
        "UNAUTHORIZED",
        401,
      );
    }

    const conversationId = Number(req.params.id);

    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return sendError(
        res,
        "Invalid conversation ID",
        "VALIDATION_ERROR",
        400,
      );
    }

    const conversation = await getUserAIPlanById(
      conversationId,
      userId,
    );

    return sendSuccess(
      res,
      "AI conversation fetched successfully",
      {
        conversation,
      },
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "CONVERSATION_NOT_FOUND"
    ) {
      return sendError(
        res,
        "AI conversation not found",
        "NOT_FOUND",
        404,
      );
    }

    console.error("Fetch AI plan by ID error:", error);

    return sendError(
      res,
      "Failed to fetch AI conversation",
      "INTERNAL_SERVER_ERROR",
      500,
    );
  }
}