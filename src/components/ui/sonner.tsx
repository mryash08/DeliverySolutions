"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

function Toaster(props: ToasterProps) {
  return <Sonner position="top-right" richColors closeButton className="toaster group" {...props} />;
}

export { Toaster };
