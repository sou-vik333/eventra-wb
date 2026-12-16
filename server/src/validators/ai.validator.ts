import { z } from "zod";

const eventTypes = [
  "WEDDING",
  "RECEPTION",
  "BIRTHDAY",
  "ANNAPRASHAN",
  "RICE_CEREMONY",
  "BABY_SHOWER",
  "ENGAGEMENT",
  "ANNIVERSARY",
  "HOUSEWARMING",
  "PUJA",
  "CULTURAL_PROGRAM",
  "CORPORATE_EVENT",
  "COLLEGE_EVENT",
  "PARTY",
  "FUNERAL",
  "OTHER",
] as const;

export const generateEventPlanSchema = z.object({
  conversationId: z.number().int().positive().optional(),

  message: z.string().min(3).max(2000),

  eventType: z.enum(eventTypes).optional(),

  city: z.string().min(2).max(100).optional(),

  district: z.string().min(2).max(100).optional(),

  guestCount: z.number().int().positive().optional(),

  budget: z.number().positive().optional(),

  eventDate: z.string().optional(),
});

export type GenerateEventPlanInput = z.infer<typeof generateEventPlanSchema>;