"use client";

import { forwardRef, useId, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

export type ComboOption = { value: string; label: string; hint?: string | null };

/**
 * Searchable dropdown. Typing a letter while the trigger is focused opens the
 * list with that letter as the search, which keeps bill entry fast on keyboards.
 */
export const ItemCombobox = forwardRef<
  HTMLButtonElement,
  {
    value: string;
    options: ComboOption[];
    onChange: (value: string) => void;
    placeholder?: string;
    invalid?: boolean;
    className?: string;
    onKeyDownCapture?: React.KeyboardEventHandler<HTMLButtonElement>;
    "data-entry-row"?: number;
    "data-entry-col"?: number;
    "aria-label"?: string;
  }
>(function ItemCombobox({ value, options, onChange, placeholder = "Select…", invalid, className, ...rest }, ref) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const [search, setSearch] = useState("");
  const selected = options.find((o) => o.value === value);

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          ref={ref}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-invalid={invalid || undefined}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-1 rounded-md border border-input bg-white px-2.5 text-left text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 aria-invalid:border-destructive",
            !selected && "text-muted-foreground",
            className,
          )}
          onKeyDown={(e) => {
            if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
              e.preventDefault();
              setSearch(e.key);
              setOpen(true);
            } else if (e.key === "ArrowDown" && e.altKey) {
              e.preventDefault();
              setOpen(true);
            }
          }}
          {...rest}
        >
          <span className="truncate">{selected?.label ?? placeholder}</span>
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent id={listId} className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <Command>
          <CommandInput placeholder="Search item…" value={search} onValueChange={setSearch} autoFocus />
          <CommandList>
            <CommandEmpty>No item found.</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem
                  key={o.value}
                  value={`${o.label} ${o.hint ?? ""} ${o.value}`}
                  onSelect={() => {
                    onChange(o.value);
                    setOpen(false);
                    setSearch("");
                  }}
                >
                  <Check className={cn("size-4", o.value === value ? "opacity-100" : "opacity-0")} />
                  <span className="truncate">{o.label}</span>
                  {o.hint && <span className="ml-auto text-xs text-muted-foreground">{o.hint}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
});
