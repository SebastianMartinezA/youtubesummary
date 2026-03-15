export interface ToastController {
  show(message: string): void;
}

export function ensureToast(root: ShadowRoot, container: HTMLElement): ToastController {
  let toast = root.querySelector<HTMLParagraphElement>('.yt-summary-toast');

  if (!toast) {
    toast = document.createElement('p');
    toast.className = 'yt-summary-toast';
    toast.dataset.visible = 'false';
    container.append(toast);
  }

  let timeoutId: number | undefined;

  return {
    show(message: string) {
      toast.textContent = message;
      toast.dataset.visible = 'true';

      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }

      timeoutId = window.setTimeout(() => {
        toast.dataset.visible = 'false';
      }, 2200);
    }
  };
}
