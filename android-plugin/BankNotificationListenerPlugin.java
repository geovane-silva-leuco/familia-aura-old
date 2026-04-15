package app.lovable.plugins;

import android.content.ComponentName;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BankNotificationListener")
public class BankNotificationListenerPlugin extends Plugin {

    @PluginMethod
    public void isListening(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("enabled", isNotificationListenerEnabled());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (!isNotificationListenerEnabled()) {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            getActivity().startActivity(intent);
        }
        JSObject ret = new JSObject();
        ret.put("opened", true);
        call.resolve(ret);
    }

    private boolean isNotificationListenerEnabled() {
        ComponentName cn = new ComponentName(getContext(), BankNotificationService.class);
        String flat = Settings.Secure.getString(getContext().getContentResolver(),
                "enabled_notification_listeners");
        return flat != null && flat.contains(cn.flattenToString());
    }

    /**
     * Called by the NotificationListenerService when a bank notification arrives.
     * Forwards the data to the WebView as a JS event.
     */
    public void dispatchBankNotification(String packageName, String title, String text) {
        JSObject data = new JSObject();
        data.put("packageName", packageName);
        data.put("title", title != null ? title : "");
        data.put("text", text != null ? text : "");
        data.put("timestamp", System.currentTimeMillis());

        // Evaluate JS in the WebView to dispatch a CustomEvent
        bridge.eval("window.dispatchEvent(new CustomEvent('bankNotification', { detail: " + data.toString() + " }));", null);
    }
}
