import { z } from "zod";

export const uuid = z.uuid({ message: "Invalid identifier" });
export const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters`)
    .optional()
    .transform((v) => (v ? v : undefined));
export const requiredText = (label: string, max = 500) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} must be at most ${max} characters`);
export const pieces = z.coerce
  .number({ message: "Enter a number" })
  .int("Pieces must be a whole number")
  .min(0, "Cannot be negative")
  .max(100000, "Too large");
export const positivePieces = pieces.refine((v) => v > 0, "Must be at least 1");
export const idempotencyKey = z.string().min(8).max(100).optional();
export const reasonSchema = z.object({
  id: uuid,
  reason: requiredText("Reason", 500),
});
