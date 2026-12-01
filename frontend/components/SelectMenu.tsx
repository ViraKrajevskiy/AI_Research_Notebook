"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./ui";

export type SelectOption = { value: string; label: string; disabled?: boolean };

export default function SelectMenu({ value, options, onChange, ariaLabel, className = "" }: {
  value: string; options: SelectOption[]; onChange: (value: string) => void; ariaLabel: string; className?: string;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(Math.max(0, options.findIndex((item) => item.value === value)));
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({ visibility: "hidden" });
  const current = options.find((item) => item.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    list.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !list.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const placeMenu = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const margin = 8;
      const width = Math.min(Math.max(rect.width + 32, 160), window.innerWidth - margin * 2);
      const left = Math.min(Math.max(margin, rect.left), window.innerWidth - width - margin);
      const below = window.innerHeight - rect.bottom - margin;
      const above = rect.top - margin;
      const placeAbove = below < 180 && above > below;
      setMenuStyle({
        position: "fixed", left, width, zIndex: 1000,
        ...(placeAbove
          ? { bottom: window.innerHeight - rect.top + 6, maxHeight: Math.max(120, above - 6) }
          : { top: rect.bottom + 6, maxHeight: Math.max(120, below - 6) }),
      });
    };
    placeMenu();
    window.addEventListener("resize", placeMenu);
    window.addEventListener("scroll", placeMenu, true);
    return () => {
      window.removeEventListener("resize", placeMenu);
      window.removeEventListener("scroll", placeMenu, true);
    };
  }, [open]);

  const move = (start: number, direction: number) => {
    for (let step = 1; step <= options.length; step += 1) {
      const index = (start + direction * step + options.length) % options.length;
      if (!options[index].disabled) { setActive(index); return; }
    }
  };
  const choose = (option: SelectOption) => {
    if (option.disabled) return;
    onChange(option.value);
    setOpen(false);
    trigger.current?.focus();
  };
  const openMenu = () => {
    setActive(Math.max(0, options.findIndex((item) => item.value === value)));
    setOpen(true);
  };

  return (
    <div ref={root} className={`relative min-w-0 ${className}`}>
      <button ref={trigger} type="button" className="select-trigger" aria-label={ariaLabel} aria-haspopup="listbox"
        aria-expanded={open} aria-controls={`${id}-list`} onClick={() => { if (open) setOpen(false); else openMenu(); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) openMenu(); else move(active, event.key === "ArrowDown" ? 1 : -1);
          } else if (event.key === "Escape" && open) { event.preventDefault(); setOpen(false); }
        }}>
        <span className="min-w-0 flex-1 truncate text-left">{current?.label ?? ""}</span>
        <Icon n="chevron" size={16} className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && typeof document !== "undefined" && createPortal(<div ref={list} id={`${id}-list`} role="listbox" aria-label={ariaLabel} aria-activedescendant={`${id}-option-${active}`} tabIndex={0} style={menuStyle} className="select-menu"
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault(); move(active, event.key === "ArrowDown" ? 1 : -1);
          } else if (event.key === "Home" || event.key === "End") {
            event.preventDefault();
            let index = options.findIndex((item) => !item.disabled);
            if (event.key === "End") {
              index = -1;
              for (let i = options.length - 1; i >= 0; i -= 1) if (!options[i].disabled) { index = i; break; }
            }
            if (index >= 0) setActive(index);
          } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault(); if (options[active]) choose(options[active]);
          } else if (event.key === "Escape") {
            event.preventDefault(); setOpen(false); trigger.current?.focus();
          }
        }}>
        {options.map((option, index) => <div id={`${id}-option-${index}`} key={option.value} role="option"
          aria-selected={option.value === value} aria-disabled={option.disabled || undefined}
          className={`select-option ${index === active ? "is-active" : ""} ${option.disabled ? "is-disabled" : ""}`}
          onMouseEnter={() => setActive(index)} onClick={() => choose(option)}>
          <span className="truncate">{option.label}</span>
          {option.value === value && <span aria-hidden="true" className="text-accent">✓</span>}
        </div>)}
      </div>, document.body)}
    </div>
  );
}
