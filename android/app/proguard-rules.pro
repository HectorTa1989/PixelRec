# Add project specific ProGuard rules here.

# -- Qonversion ----------------------------------------------------------------
# Keep all Qonversion SDK classes from being obfuscated/stripped.
-keep class com.qonversion.** { *; }
-keepnames class com.qonversion.** { *; }
-dontwarn com.qonversion.**

# -- Moshi (used by Qonversion internally) ------------------------------------
-keepclassmembers class ** {
    @com.squareup.moshi.FromJson *;
    @com.squareup.moshi.ToJson *;
}

# -- Retrofit + OkHttp --------------------------------------------------------
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn retrofit2.**
-keep class retrofit2.** { *; }

# -- Hilt ---------------------------------------------------------------------
-keep class dagger.hilt.** { *; }
-keepnames class * extends androidx.lifecycle.ViewModel

# -- PixelRec data models (must not be obfuscated for Moshi JSON mapping) -----
-keep class com.pixelrec.data.api.models.** { *; }
-keep class com.pixelrec.billing.** { *; }
