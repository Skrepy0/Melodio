package com.skrepy.melodio.plugins;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

public final class SearchCredentialStore {

    public static final String CUSTOM_SECRET_REF = "custom-search-secret-v1";

    private static final String KEYSTORE_NAME = "AndroidKeyStore";
    private static final String KEY_ALIAS = "melodio-search-credentials-v1";
    private static final String PREFS_NAME = "melodio_search_credentials_v1";
    private static final String VALUE_SEPARATOR = ":";
    private static final int GCM_TAG_LENGTH_BITS = 128;
    private static final int IV_LENGTH_BYTES = 12;

    private final SharedPreferences preferences;
    private final SecureRandom secureRandom = new SecureRandom();

    public SearchCredentialStore(Context context) {
        preferences = context.getApplicationContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public synchronized String saveCustomSecret(String secret) throws Exception {
        if (secret == null || secret.trim().isEmpty()) {
            throw new IllegalArgumentException("Secret is required");
        }

        byte[] iv = new byte[IV_LENGTH_BYTES];
        secureRandom.nextBytes(iv);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv));
        byte[] ciphertext = cipher.doFinal(secret.getBytes(StandardCharsets.UTF_8));

        String payload = Base64.encodeToString(iv, Base64.NO_WRAP)
                + VALUE_SEPARATOR
                + Base64.encodeToString(ciphertext, Base64.NO_WRAP);
        preferences.edit().putString(CUSTOM_SECRET_REF, payload).apply();
        return CUSTOM_SECRET_REF;
    }

    public synchronized String readSecret(String secretRef) throws Exception {
        if (!CUSTOM_SECRET_REF.equals(secretRef)) {
            throw new IllegalArgumentException("Unknown secret reference");
        }

        String payload = preferences.getString(secretRef, null);
        if (payload == null) return null;
        String[] parts = payload.split(VALUE_SEPARATOR, 2);
        if (parts.length != 2) {
            throw new IllegalStateException("Stored credential is malformed");
        }

        byte[] iv = Base64.decode(parts[0], Base64.NO_WRAP);
        byte[] ciphertext = Base64.decode(parts[1], Base64.NO_WRAP);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv));
        return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
    }

    public synchronized void clearSecret(String secretRef) {
        if (!CUSTOM_SECRET_REF.equals(secretRef)) {
            throw new IllegalArgumentException("Unknown secret reference");
        }
        preferences.edit().remove(secretRef).apply();
    }

    private SecretKey getOrCreateKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance(KEYSTORE_NAME);
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) keyStore.getEntry(KEY_ALIAS, null)).getSecretKey();
        }

        KeyGenerator generator = KeyGenerator.getInstance(
                android.security.keystore.KeyProperties.KEY_ALGORITHM_AES,
                KEYSTORE_NAME
        );
        generator.init(new android.security.keystore.KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                android.security.keystore.KeyProperties.PURPOSE_ENCRYPT
                        | android.security.keystore.KeyProperties.PURPOSE_DECRYPT
        )
                .setBlockModes(android.security.keystore.KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(android.security.keystore.KeyProperties.ENCRYPTION_PADDING_NONE)
                .build());
        return generator.generateKey();
    }
}
