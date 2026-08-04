import { signal } from '@preact/signals';

interface ToastItem {
  id: number;
  msg: string;
}

export const toastStore = signal<ToastItem[]>([]);
let toastId = 0;

// 显示 toast(队列,最多 2 条,U8 修复)
export function showToast(msg: string, duration = 1800): void {
  const id = ++toastId;
  toastStore.value = [...toastStore.value, { id, msg }].slice(-2);
  setTimeout(() => {
    toastStore.value = toastStore.value.filter(t => t.id !== id);
  }, duration);
}

export function ToastContainer() {
  return (
    <div class="wa-toast-container" aria-live="polite">
      {toastStore.value.map(t => (
        <div key={t.id} class="wa-toast">{t.msg}</div>
      ))}
    </div>
  );
}
