# Configuração do Plugin Nativo Android - Leitura de Notificações Bancárias

## Arquivos gerados

Os arquivos em `android-plugin/` contêm o código Java do plugin Capacitor nativo:

- **BankNotificationListenerPlugin.java** — Plugin Capacitor que expõe métodos JS (`isListening`, `requestPermission`) e recebe eventos do Service
- **BankNotificationService.java** — `NotificationListenerService` que intercepta notificações de 19 bancos brasileiros

---

## Passo a passo para gerar o APK

### 1. Exportar e clonar o projeto

1. No Lovable, clique em **"Export to GitHub"**
2. No seu computador: `git clone <url-do-repo>` e `cd <pasta>`
3. `npm install`

### 2. Adicionar plataforma Android

```bash
npx cap add android
npx cap sync
```

### 3. Copiar os arquivos do plugin nativo

Copie os arquivos Java para o projeto Android:

```bash
mkdir -p android/app/src/main/java/app/lovable/plugins/

cp android-plugin/BankNotificationListenerPlugin.java \
   android/app/src/main/java/app/lovable/plugins/

cp android-plugin/BankNotificationService.java \
   android/app/src/main/java/app/lovable/plugins/
```

### 4. Registrar o Service no AndroidManifest.xml

Abra `android/app/src/main/AndroidManifest.xml` e adicione dentro de `<application>`:

```xml
<service
    android:name="app.lovable.plugins.BankNotificationService"
    android:label="Aura Bank Notifications"
    android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"
    android:exported="false">
    <intent-filter>
        <action android:name="android.service.notification.NotificationListenerService" />
    </intent-filter>
</service>
```

### 5. Registrar o Plugin no MainActivity

Abra `android/app/src/main/java/.../MainActivity.java` e adicione:

```java
import app.lovable.plugins.BankNotificationListenerPlugin;
import app.lovable.plugins.BankNotificationService;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Registrar o plugin
        registerPlugin(BankNotificationListenerPlugin.class);
        super.onCreate(savedInstanceState);

        // Conectar o Service ao Plugin
        BankNotificationService.setPluginInstance(
            (BankNotificationListenerPlugin) bridge.getPlugin("BankNotificationListener").getInstance()
        );
    }
}
```

### 6. Build e rodar

```bash
npx cap sync
npx cap run android
```

Ou abra o Android Studio:
```bash
npx cap open android
```

### 7. No celular

Quando o app abrir pela primeira vez:
1. O app vai pedir para você ir nas **Configurações > Acesso a notificações**
2. Ative o **"Aura Bank Notifications"**
3. Pronto! Toda notificação de banco será automaticamente registrada como lançamento

---

## Como funciona o fluxo completo

```
📱 Notificação do Banco (ex: Nubank)
    ↓
🔔 BankNotificationService.java intercepta
    ↓
🌐 Envia para WebView via CustomEvent('bankNotification')
    ↓
📋 capacitorNotifications.ts captura o evento
    ↓
☁️ Chama Edge Function process-notification
    ↓
🏦 Identifica banco na tabela bank_notification_patterns
    ↓
💰 Cria transação automática (com dedup de 2 min)
    ↓
🔔 Toast: "Nubank: R$ 45,90 (saída) - Lançamento registrado"
```

## Bancos suportados (19)

| Banco | Package Android |
|-------|----------------|
| Nubank | com.nu.production |
| Itaú | com.itau |
| Bradesco | com.bradesco |
| Banco do Brasil | br.com.bb.android |
| Santander | com.santander.app |
| Caixa Econômica | br.com.gabba.Caixa |
| Banco Inter | br.com.intermedium |
| C6 Bank | com.c6bank.app |
| PagBank | br.com.uol.ps.myaccount |
| Mercado Pago | com.mercadopago.wallet |
| PicPay | com.picpay |
| Neon | com.neon |
| Will Bank | com.willbank |
| Sicoob | br.com.sicoob.app |
| Sicredi | br.com.sicredi.app |
| BTG Pactual | com.btg.pactual.banking |
| Next | com.bradesco.next |
| Banco Original | br.com.original |
| Banco Safra | com.safra.safraPay |
