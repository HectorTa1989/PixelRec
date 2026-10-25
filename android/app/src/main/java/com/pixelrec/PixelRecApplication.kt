package com.pixelrec

import android.app.Application
import com.pixelrec.billing.QonversionService
import dagger.hilt.android.HiltAndroidApp

@HiltAndroidApp
class PixelRecApplication : Application() {

    override fun onCreate() {
        super.onCreate()
        // Initialise Qonversion before any Activity or ViewModel launches.
        // Replace the project key in QonversionService.kt.
        QonversionService.launch(this)
    }
}
