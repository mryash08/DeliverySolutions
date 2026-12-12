import { z } from "zod";

export const loginSchema = z.object({
  email: z.email("Enter a valid e-mail address"),
  password: z.string().min(1, "Enter your password"),
});

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120),
  email: z.email("Enter a valid e-mail address"),
  phone: z.string().trim().max(20).optional(),
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .max(72)
    .regex(/[A-Za-z]/, "Include a letter")
    .regex(/[0-9]/, "Include a number"),
  companyName: z.string().trim().min(2, "Enter the company name").max(200),
  companyType: z.enum(["WINDOW_MAKER", "SUPPLIER", "COLOUR_PARTY"], { message: "Select the company type" }),
  city: z.string().trim().max(100).optional(),
  addressLine: z.string().trim().max(300).optional(),
});

export const forgotPasswordSchema = z.object({ email: z.email("Enter a valid e-mail address") });

export const resetPasswordSchema = z
  .object({
    password: signupSchema.shape.password,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
