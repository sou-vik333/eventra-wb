import { z } from "zod";

export const updateVendorGovernanceSchema = z.object({
  status: z
    .enum(["PENDING", "ACTIVE", "SUSPENDED", "REJECTED"])
    .optional(),
  isVerified: z.boolean().optional(),
  reason: z.string().trim().max(500).optional(),
});

export const moderateReviewSchema = z.object({
  status: z.enum(["PENDING", "PUBLISHED", "HIDDEN", "REJECTED"]),
  reason: z.string().trim().max(500).optional(),
});

export const toggleUserStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().max(500).optional(),
});

export type UpdateVendorGovernanceInput = z.infer<
  typeof updateVendorGovernanceSchema
>;
export type ModerateReviewInput = z.infer<
  typeof moderateReviewSchema
>;
export type ToggleUserStatusInput = z.infer<
  typeof toggleUserStatusSchema
>;