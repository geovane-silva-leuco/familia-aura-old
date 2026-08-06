import { supabase } from "@/integrations/supabase/client";

// Known bank package names for quick filtering on client side
const BANK_PACKAGES = new Set([
  "com.nu.production",
  "com.itau",
  "com.bradesco",
  "br.com.bb.android",
  "com.santander.app",
  "br.com.gabba.Caixa",
  "br.com.intermedium",
  "com.c6bank.app",
  "br.com.uol.ps.myaccount",
  "com.mercadopago.wallet",
  "com.picpay",
  "com.neon",
  "com.willbank",
  "br.com.sicoob.app",
  "br.com.sicredi.app",
  "com.btg.pactual.banking",
  "com.bradesco.next",
  "br.com.original",
  "com.safra.safraPay",
]);

export function isBankNotification(packageName: string): boolean {
  return BANK_PACKAGES.has(packageName);
}

export async function processNotification(notification: {
  packageName: string;
  title: string;
  text: string;
  timestamp?: number;
}): Promise<{ success: boolean; bank?: string; amount?: number; type?: string; skipped?: boolean; reason?: string }> {
  if (!isBankNotification(notification.packageName)) {
    return { success: false, skipped: true, reason: "Não é notificação bancária" };
  }

  try {
    const { data, error } = await supabase.functions.invoke("process-notification", {
      body: {
        packageName: notification.packageName,
        title: notification.title,
        text: notification.text,
        timestamp: notification.timestamp || Date.now(),
      },
    });

    if (error) throw error;
    return data;
  } catch (err) {
    const error = err as Error;
    console.error("Erro ao processar notificação:", error);
    return { success: false, reason: error.message };
  }
}
