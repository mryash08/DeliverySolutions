import { z } from "zod";
import { optionalText, uuid } from "./common";

export const COMPANY_TYPES = ["WINDOW_MAKER", "SUPPLIER", "COLOUR_PARTY"] as const;
export const COMPANY_STATUSES = ["PENDING", "ACTIVE", "SUSPENDED"] as const;
export const MEMBER_ROLES = ["OWNER", "MANAGER", "STAFF", "DRIVER"] as const;

export const companyProfileSchema = z.object({
  name: z.string().trim().min(2, "Enter the company name").max(200),
  contact_person: optionalText(120),
  phone: optionalText(20),
  email: z
    .email("Enter a valid e-mail")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  address_line: optionalText(300),
  city: optionalText(100),
  state: optionalText(100),
  pincode: optionalText(12),
  gst_number: optionalText(20),
});

export const adminCompanySchema = companyProfileSchema.extend({
  id: uuid.optional(),
  company_type: z.enum(COMPANY_TYPES),
  status: z.enum(COMPANY_STATUSES).default("ACTIVE"),
  notes: optionalText(1000),
});

export const companyStatusSchema = z.object({
  companyId: uuid,
  status: z.enum(COMPANY_STATUSES),
  remarks: optionalText(500),
});

export const createUserSchema = z.object({
  email: z.email("Enter a valid e-mail"),
  fullName: z.string().trim().min(2, "Enter the name").max(120),
  phone: optionalText(20),
  password: z.string().min(8, "Use at least 8 characters").max(72),
  companyId: uuid.optional().or(z.literal("").transform(() => undefined)),
  role: z.enum(MEMBER_ROLES).default("STAFF"),
  isSuperAdmin: z.boolean().default(false),
});

export const assignMemberSchema = z.object({
  userId: uuid,
  companyId: uuid.nullable(),
  role: z.enum(MEMBER_ROLES),
  active: z.boolean().default(true),
});

export const userFlagsSchema = z.object({
  userId: uuid,
  isActive: z.boolean().optional(),
  isSuperAdmin: z.boolean().optional(),
});

export const sectionSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "Enter the item name").max(120),
  code: optionalText(40),
  description: optionalText(500),
  sort_order: z.coerce.number().int().min(0).max(100000).default(0),
  is_active: z.boolean().default(true),
});

export const sizeSchema = z.object({
  id: uuid.optional(),
  size_mm: z.coerce.number().positive("Size must be more than 0").max(10000),
  label: optionalText(60),
  sort_order: z.coerce.number().int().min(0).max(100000).default(0),
  is_active: z.boolean().default(true),
});

export const mappingSchema = z.object({
  sectionId: uuid,
  sizeId: uuid,
  enabled: z.boolean(),
});

export const broadcastSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(200),
  body: optionalText(2000),
  companyId: uuid.optional().or(z.literal("").transform(() => undefined)),
  companyType: z
    .enum(COMPANY_TYPES)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});
