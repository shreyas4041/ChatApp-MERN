import api from "../api";

const PREF_KEY = "orbit_desktop_notifications";

export const isDesktopNotificationsEnabled = () => {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  const saved = localStorage.getItem(PREF_KEY);
  return Notification.permission === "granted" && saved !== "false";
};

export const setDesktopNotificationsPref = (enabled) => {
  localStorage.setItem(PREF_KEY, enabled ? "true" : "false");
};

const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
};

export const enableDesktopAndPushNotifications = async () => {
  if (!("Notification" in window)) {
    throw new Error("Desktop notifications are not supported in this browser.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notification permission was denied.");
  }
  setDesktopNotificationsPref(true);

  if ("serviceWorker" in navigator && "PushManager" in window) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const { data } = await api.get("/notifications/vapid-public-key");
      if (data?.publicKey) {
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(data.publicKey),
          });
        }
        const json = sub.toJSON();
        await api.post("/notifications/push-subscribe", {
          endpoint: json.endpoint,
          keys: json.keys,
        });
        return { desktop: true, push: true };
      }
    } catch (_err) {
      // Desktop notifications still work even if PushManager fails (e.g. insecure origin).
    }
  }
  return { desktop: true, push: false };
};

export const disableDesktopAndPushNotifications = async () => {
  setDesktopNotificationsPref(false);
  if ("serviceWorker" in navigator && "PushManager" in window) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api.delete("/notifications/push-subscribe", { data: { endpoint: sub.endpoint } });
        await sub.unsubscribe();
      }
    } catch (_err) {
      // Ignore cleanup errors.
    }
  }
};

export const showDesktopNotification = (title, body, onClick) => {
  if (!isDesktopNotificationsEnabled()) return;
  try {
    const n = new Notification(title, {
      body,
      icon: "/logo192.png",
      badge: "/logo192.png",
      tag: title,
    });
    n.onclick = () => {
      window.focus();
      onClick?.();
      n.close();
    };
  } catch (_err) {
    // Some mobile browsers require ServiceWorkerRegistration.showNotification instead.
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title, { body, icon: "/logo192.png" }))
        .catch(() => { });
    }
  }
};
