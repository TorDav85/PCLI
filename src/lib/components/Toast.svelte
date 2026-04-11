<script lang="ts">
  import { CheckCircle, XCircle, AlertTriangle, Info, X } from "lucide-svelte";

  type ToastType = "success" | "error" | "warning" | "info";

  interface Toast {
    id: string;
    type: ToastType;
    message: string;
  }

  let toasts = $state<Toast[]>([]);

  const icons = {
    success: CheckCircle,
    error: XCircle,
    warning: AlertTriangle,
    info: Info,
  };

  const colors = {
    success: "border-l-[var(--color-success)] bg-[var(--color-surface)]",
    error: "border-l-[var(--color-danger)] bg-[var(--color-surface)]",
    warning: "border-l-[var(--color-warning)] bg-[var(--color-surface)]",
    info: "border-l-[var(--color-primary)] bg-[var(--color-surface)]",
  };

  const iconColors = {
    success: "text-[var(--color-success)]",
    error: "text-[var(--color-danger)]",
    warning: "text-[var(--color-warning)]",
    info: "text-[var(--color-primary)]",
  };

  export function show(message: string, type: ToastType = "info") {
    const id = crypto.randomUUID();
    toasts = [...toasts, { id, type, message }];
    setTimeout(() => dismiss(id), 3000);
  }

  function dismiss(id: string) {
    toasts = toasts.filter((t) => t.id !== id);
  }
</script>

<div
  class="fixed bottom-4 right-4 z-50 flex flex-col gap-2"
  role="region"
  aria-label="Notifications"
>
  {#each toasts as toast (toast.id)}
    {@const Icon = icons[toast.type]}
    <div
      class="flex items-center gap-3 px-4 py-3 rounded-lg border-l-4 shadow-lg
             text-[var(--color-text)] min-w-[280px] max-w-[400px]
             animate-in fade-in slide-in-from-right-4 duration-200
             {colors[toast.type]}"
      role="alert"
    >
      <Icon class="shrink-0 {iconColors[toast.type]}" size={18} />
      <p class="flex-1 text-sm leading-snug">{toast.message}</p>
      <button
        onclick={() => dismiss(toast.id)}
        class="shrink-0 text-[var(--color-muted)] hover:text-[var(--color-text)]
               transition-colors focus-visible:outline-none focus-visible:ring-2
               focus-visible:ring-[var(--color-primary)] rounded"
        aria-label="Fermer"
      >
        <X size={14} />
      </button>
    </div>
  {/each}
</div>
