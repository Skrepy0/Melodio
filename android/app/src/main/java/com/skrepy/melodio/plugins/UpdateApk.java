package com.skrepy.melodio.plugins;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import java.io.File;
import java.io.FileInputStream;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;

final class UpdateApk {
    private UpdateApk() {}
    static long code(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }
    static int flags() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }
    static PackageInfo installed(Context context) throws Exception {
        return context.getPackageManager().getPackageInfo(context.getPackageName(), flags());
    }
    private static Set<String> signers(PackageInfo info) throws Exception {
        Signature[] signatures = Build.VERSION.SDK_INT >= 28 ?
            (info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners()) : info.signatures;
        if (signatures == null || signatures.length == 0) throw new Exception("SIGNATURE_MISMATCH");
        Set<String> result = new HashSet<>();
        for (Signature signature : signatures) result.add(hex(MessageDigest.getInstance("SHA-256").digest(signature.toByteArray())));
        return result;
    }
    static String hex(byte[] bytes) {
        StringBuilder value = new StringBuilder();
        for (byte b : bytes) value.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
        return value.toString();
    }
    static void verify(Context context, File file, UpdateRelease release) throws Exception {
        if (!file.isFile() || file.length() != release.size) throw new Exception("CHECKSUM_MISMATCH");
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (var input = new FileInputStream(file)) {
            byte[] buffer = new byte[65536];
            int count;
            while ((count = input.read(buffer)) != -1) digest.update(buffer, 0, count);
        }
        if (!hex(digest.digest()).equals(release.hash)) throw new Exception("CHECKSUM_MISMATCH");
        PackageInfo current = installed(context);
        PackageInfo archive = context.getPackageManager().getPackageArchiveInfo(file.getAbsolutePath(), flags());
        if (archive == null || !context.getPackageName().equals(archive.packageName) ||
            code(archive) != release.code || code(archive) <= code(current) ||
            !release.version.equals(archive.versionName)) throw new Exception("INVALID_APK");
        if (archive.applicationInfo == null || archive.applicationInfo.minSdkVersion > Build.VERSION.SDK_INT ||
            archive.applicationInfo.minSdkVersion != release.minSdk) throw new Exception("UNSUPPORTED_ANDROID");
        if (!signers(current).equals(signers(archive))) throw new Exception("SIGNATURE_MISMATCH");
    }
}
