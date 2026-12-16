let deferredPrompt = null;
const listeners = new Set();

const notifyListeners = () => {
  listeners.forEach((fn) => fn(Boolean(deferredPrompt)));
};

export const initPwaSupport = () => {
  if (typeof window === "undefined") return;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    notifyListeners();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notifyListeners();
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      if (process.env.NODE_ENV === "production") {
        navigator.serviceWorker.register("/sw.js").catch(() => {});
      } else {
        // In development, unregister any cached SW so Webpack HMR hot-update.json never loops on stale chunks.
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((r) => r.unregister().catch(() => {}));
        }).catch(() => {});
        if ("caches" in window) {
          caches.keys().then((keys) => {
            keys.filter((k) => k.startsWith("vynora-")).forEach((k) => caches.delete(k));
          }).catch(() => {});
        }
      }
    });
  }
};

export const subscribeInstallPrompt = (fn) => {
  listeners.add(fn);
  fn(Boolean(deferredPrompt));
  return () => listeners.delete(fn);
};

export const promptInstallApp = async () => {
  if (!deferredPrompt) return false;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  notifyListeners();
  return outcome === "accepted";
};
