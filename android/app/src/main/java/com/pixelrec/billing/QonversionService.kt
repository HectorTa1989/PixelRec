package com.pixelrec.billing

import android.app.Activity
import android.app.Application
import com.qonversion.android.sdk.Qonversion
import com.qonversion.android.sdk.QonversionConfig
import com.qonversion.android.sdk.dto.QLaunchMode
import com.qonversion.android.sdk.dto.QPurchaseModel
import com.qonversion.android.sdk.dto.entitlements.QEntitlement
import com.qonversion.android.sdk.dto.products.QProduct
import com.qonversion.android.sdk.listeners.QonversionEntitlementsCallback
import com.qonversion.android.sdk.listeners.QonversionProductsCallback
import com.qonversion.android.sdk.dto.QonversionError
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.suspendCancellableCoroutine
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

// -- Entitlement IDs (must match Qonversion Dashboard) ------------------------
object QEntitlementId {
    const val CREATOR    = "creator"
    const val TEAMS      = "teams"
    const val SALES      = "sales"
    const val ENTERPRISE = "enterprise"
}

// -- Product IDs (must match Google Play Console) ------------------------------
object QProductId {
    const val CREATOR_MONTHLY = "pixelrec_creator_monthly"
    const val CREATOR_ANNUAL  = "pixelrec_creator_annual"
    const val TEAMS_MONTHLY   = "pixelrec_teams_monthly"
    const val TEAMS_ANNUAL    = "pixelrec_teams_annual"
    const val SALES_MONTHLY   = "pixelrec_sales_monthly"
    const val SALES_ANNUAL    = "pixelrec_sales_annual"
}

@Singleton
class QonversionService @Inject constructor() {

    companion object {
        // TODO: replace with your Qonversion Project Key from the dashboard
        private const val PROJECT_KEY = "raMFfEKIzXQs4RtFRWGLtTG_1D_DLEoM"

        /** Call once from Application.onCreate() before any Activity launches. */
        fun launch(app: Application) {
            val config = QonversionConfig.Builder(
                app,
                PROJECT_KEY,
                QLaunchMode.SubscriptionManagement
            ).build()
            Qonversion.initialize(config)
        }
    }

    // -- Entitlements ----------------------------------------------------------

    suspend fun checkEntitlements(): Map<String, QEntitlement> =
        suspendCancellableCoroutine { cont ->
            Qonversion.shared.checkEntitlements(object : QonversionEntitlementsCallback {
                override fun onSuccess(entitlements: Map<String, QEntitlement>) =
                    cont.resume(entitlements)
                override fun onError(error: QonversionError) =
                    cont.resumeWithException(Exception(error.additionalMessage ?: error.description))
            })
        }

    suspend fun activeEntitlementIds(): Set<String> =
        checkEntitlements()
            .filterValues { it.isActive }
            .keys

    /** Returns the highest active plan tier as a PixelRec plan string */
    suspend fun activePlan(): String {
        val active = activeEntitlementIds()
        return when {
            QEntitlementId.ENTERPRISE in active -> "enterprise"
            QEntitlementId.SALES      in active -> "sales"
            QEntitlementId.TEAMS      in active -> "teams"
            QEntitlementId.CREATOR    in active -> "creator"
            else                                -> "free"
        }
    }

    fun isActive(entitlementId: String, callback: (Boolean) -> Unit) {
        Qonversion.shared.checkEntitlements(object : QonversionEntitlementsCallback {
            override fun onSuccess(entitlements: Map<String, QEntitlement>) =
                callback(entitlements[entitlementId]?.isActive == true)
            override fun onError(error: QonversionError) = callback(false)
        })
    }

    // -- Products --------------------------------------------------------------

    suspend fun fetchProducts(): Map<String, QProduct> =
        suspendCancellableCoroutine { cont ->
            Qonversion.shared.products(object : QonversionProductsCallback {
                override fun onSuccess(products: Map<String, QProduct>) =
                    cont.resume(products)
                override fun onError(error: QonversionError) =
                    cont.resumeWithException(Exception(error.additionalMessage ?: error.description))
            })
        }

    // -- Purchase --------------------------------------------------------------

    suspend fun purchase(activity: Activity, productId: String): Map<String, QEntitlement> =
        suspendCancellableCoroutine { cont ->
            Qonversion.shared.products(object : QonversionProductsCallback {
                override fun onSuccess(products: Map<String, QProduct>) {
                    val product = products.values.firstOrNull {
                        it.storeID == productId || it.qonversionID == productId
                    }
                    if (product == null) {
                        cont.resumeWithException(Exception("Product $productId is not available from Qonversion"))
                        return
                    }
                    Qonversion.shared.purchase(
                        activity,
                        product.toPurchaseModel(),
                        object : QonversionEntitlementsCallback {
                            override fun onSuccess(entitlements: Map<String, QEntitlement>) = cont.resume(entitlements)
                            override fun onError(error: QonversionError) =
                                cont.resumeWithException(Exception(error.additionalMessage ?: error.description))
                        }
                    )
                }
                override fun onError(error: QonversionError) =
                    cont.resumeWithException(Exception(error.additionalMessage ?: error.description))
            })
        }

    // -- Restore ---------------------------------------------------------------

    suspend fun restore(): Map<String, QEntitlement> =
        suspendCancellableCoroutine { cont ->
            Qonversion.shared.restore(object : QonversionEntitlementsCallback {
                override fun onSuccess(entitlements: Map<String, QEntitlement>) =
                    cont.resume(entitlements)
                override fun onError(error: QonversionError) =
                    cont.resumeWithException(Exception(error.additionalMessage ?: error.description))
            })
        }

    // -- Identity --------------------------------------------------------------

    fun identify(userId: String) {
        Qonversion.shared.identify(userId)
    }

    fun logout() {
        Qonversion.shared.logout()
    }
}
