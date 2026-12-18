package com.skrepy.melodio.plugins;

import androidx.annotation.NonNull;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SearchCredentials")
public class SearchCredentialsPlugin extends Plugin {

    private SearchCredentialStore credentialStore;

    @Override
    public void load() {
        credentialStore = new SearchCredentialStore(getContext());
    }

    @PluginMethod
    public void saveCustomSecret(@NonNull PluginCall call) {
        String secret = call.getString("secret");
        if (secret == null || secret.trim().isEmpty()) {
            call.reject("Secret is required");
            return;
        }

        try {
            String secretRef = credentialStore.saveCustomSecret(secret);
            JSObject result = new JSObject();
            result.put("secretRef", secretRef);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Unable to save search credential", error);
        }
    }

    @PluginMethod
    public void clearSecret(@NonNull PluginCall call) {
        String secretRef = call.getString("secretRef");
        if (secretRef == null || secretRef.trim().isEmpty()) {
            call.reject("Missing secretRef");
            return;
        }

        try {
            credentialStore.clearSecret(secretRef);
            call.resolve();
        } catch (Exception error) {
            call.reject("Unable to clear search credential", error);
        }
    }

    @Override
    protected void handleOnDestroy() {
        credentialStore = null;
        super.handleOnDestroy();
    }
}
