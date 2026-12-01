"use client";

import { useSyncExternalStore } from "react";
import { CheckCircle2, Info } from "lucide-react";

// Avisos breves que sobreviven a la navegación del cliente:
// el estado vive en el módulo y el Toaster está montado en el layout raíz.

type ToastVariant = "success" | "info";

type Toast = {
  id: number;
  message: string;
  variant: ToastVariant;
};

const toastDurationMs = 4000;
let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return toasts;
}

const emptyToasts: Toast[] = [];

function getServerSnapshot() {
  return emptyToasts;
}

function dismissToast(id: number) {
  toasts = toasts.filter((toast) => toast.id !== id);
  emit();
}

export function showToast(message: string, variant: ToastVariant = "success") {
  const id = nextId++;
  toasts = [...toasts, { id, message, variant }];
  emit();
  window.setTimeout(() => dismissToast(id), toastDurationMs);
}

export function Toaster() {
  const currentToasts = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (currentToasts.length === 0) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4">
      {currentToasts.map((toast) => {
        const Icon = toast.variant === "success" ? CheckCircle2 : Info;

        return (
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            onClick={() => dismissToast(toast.id)}
            className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-[0_18px_45px_rgba(2,8,23,0.55)] ${
              toast.variant === "success"
                ? "border-[#83ce00] bg-[#13210a] text-[#d9ff9e]"
                : "border-[#1c5f8d] bg-[#0d1f33] text-[#a9dcff]"
            }`}
          >
            <Icon className="size-5 shrink-0" />
            <span>{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
}
