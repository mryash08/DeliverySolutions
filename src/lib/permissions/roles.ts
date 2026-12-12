import type { Database } from "@/types/database";

export type CompanyType = Database["public"]["Enums"]["company_type"];
export type AppRole = "ADMIN" | CompanyType;

export const ROLE_HOME: Record<AppRole, string> = {
  ADMIN: "/admin",
  WINDOW_MAKER: "/window-maker",
  SUPPLIER: "/supplier",
  COLOUR_PARTY: "/colour-party",
};

export const ROLE_LABEL: Record<AppRole, string> = {
  ADMIN: "Super Admin",
  WINDOW_MAKER: "Window Maker",
  SUPPLIER: "Aluminium Supplier",
  COLOUR_PARTY: "Colour / Anodizing Party",
};

export const COMPANY_TYPE_LABEL: Record<CompanyType, string> = {
  WINDOW_MAKER: "Window Maker",
  SUPPLIER: "Aluminium Supplier",
  COLOUR_PARTY: "Colour / Anodizing Party",
};
