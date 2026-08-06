/**
 * Capacitor Notification Listener Bridge
 * 
 * This module provides the bridge between the Android NotificationListenerService
 * and the web app. In a Capacitor app, the native Android plugin sends events
 * to the WebView via `window.dispatchEvent`.
 * 
 * IMPORTANT: This requires a custom Capacitor plugin that implements
 * Android's NotificationListenerService. The plugin must:
 * 1. Request BIND_NOTIFICATION_LISTENER_SERVICE permission
 * 2. Listen for notifications from bank apps
 * 3. Send notification data to the WebView
 */

import { processNotification, isBankNotification } from "./notificationService";
import { toast } from "sonner";

let isListening = false;

interface NativeNotificationEvent extends Event {
  detail?: {
    packageName: string;
    title: string;
    text: string;
    timestamp: number;
  };
}

async function handleNotification(event: NativeNotificationEvent) {
  const data = event.detail;
  if (!data || !isBankNotification(data.packageName)) return;

  const result = await processNotification({
    packageName: data.packageName,
    title: data.title,
    text: data.text,
    timestamp: data.timestamp,
  });

  if (result.success) {
    toast.success(`💰 ${result.bank}: R$ ${result.amount?.toFixed(2)} (${result.type === "income" ? "entrada" : "saída"})`, {
      description: `Lançamento automático registrado`,
      duration: 5000,
    });
  }
}

export function startNotificationListener() {
  if (isListening) return;
  isListening = true;

  // Listen for events dispatched by the native Capacitor plugin
  window.addEventListener("bankNotification", handleNotification as EventListener);
  console.log("[Aura] Notification listener started");
}

export function stopNotificationListener() {
  if (!isListening) return;
  isListening = false;
  window.removeEventListener("bankNotification", handleNotification as EventListener);
  console.log("[Aura] Notification listener stopped");
}

export function isNativeApp(): boolean {
  return !!(window as unknown as { Capacitor: { isNativePlatform: () => boolean } }).Capacitor?.isNativePlatform?.();
}
