package app.lovable.plugins;

import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.os.Bundle;
import android.util.Log;

import java.util.HashSet;
import java.util.Set;

/**
 * Android NotificationListenerService that intercepts bank notifications
 * and forwards them to the Capacitor WebView.
 *
 * Requires the user to grant Notification Access permission in Android Settings.
 */
public class BankNotificationService extends NotificationListenerService {

    private static final String TAG = "BankNotificationSvc";

    // Package names of Brazilian bank apps
    private static final Set<String> BANK_PACKAGES = new HashSet<>();
    static {
        BANK_PACKAGES.add("com.nu.production");          // Nubank
        BANK_PACKAGES.add("com.itau");                    // Itaú
        BANK_PACKAGES.add("com.bradesco");                // Bradesco
        BANK_PACKAGES.add("br.com.bb.android");           // Banco do Brasil
        BANK_PACKAGES.add("com.santander.app");           // Santander
        BANK_PACKAGES.add("br.com.gabba.Caixa");          // Caixa Econômica
        BANK_PACKAGES.add("br.com.intermedium");           // Banco Inter
        BANK_PACKAGES.add("com.c6bank.app");              // C6 Bank
        BANK_PACKAGES.add("br.com.uol.ps.myaccount");     // PagBank
        BANK_PACKAGES.add("com.mercadopago.wallet");       // Mercado Pago
        BANK_PACKAGES.add("com.picpay");                   // PicPay
        BANK_PACKAGES.add("com.neon");                     // Neon
        BANK_PACKAGES.add("com.willbank");                 // Will Bank
        BANK_PACKAGES.add("br.com.sicoob.app");            // Sicoob
        BANK_PACKAGES.add("br.com.sicredi.app");           // Sicredi
        BANK_PACKAGES.add("com.btg.pactual.banking");      // BTG Pactual
        BANK_PACKAGES.add("com.bradesco.next");            // Next
        BANK_PACKAGES.add("br.com.original");              // Banco Original
        BANK_PACKAGES.add("com.safra.safraPay");           // Banco Safra
    }

    // Static reference to forward notifications to the plugin
    private static BankNotificationListenerPlugin pluginInstance;

    public static void setPluginInstance(BankNotificationListenerPlugin plugin) {
        pluginInstance = plugin;
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        String packageName = sbn.getPackageName();

        if (!BANK_PACKAGES.contains(packageName)) {
            return; // Not a bank app, ignore
        }

        Bundle extras = sbn.getNotification().extras;
        String title = extras.getCharSequence("android.title", "").toString();
        String text = extras.getCharSequence("android.text", "").toString();

        if (text.isEmpty()) {
            return; // No useful content
        }

        Log.d(TAG, "Bank notification from " + packageName + ": " + title + " - " + text);

        if (pluginInstance != null) {
            pluginInstance.dispatchBankNotification(packageName, title, text);
        }
    }

    @Override
    public void onNotificationRemoved(StatusBarNotification sbn) {
        // No action needed
    }
}
