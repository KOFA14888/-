package com.kofa.virtualgyro.xposed

import de.robv.android.xposed.IXposedHookLoadPackage
import de.robv.android.xposed.XposedBridge
import de.robv.android.xposed.callbacks.XC_LoadPackage

/**
 * Точка входа модуля LSPosed/Xposed (assets/xposed_init).
 *
 * Для каждого приложения из области действия (scope) подменяет android.hardware.SensorManager
 * так, чтобы приложение увидело «датчик» TYPE_GYROSCOPE, данные которого вычисляются из
 * акселерометра и магнитометра. Если настоящий гироскоп в устройстве есть — ничего не меняет.
 */
class XposedInit : IXposedHookLoadPackage {

    override fun handleLoadPackage(lpparam: XC_LoadPackage.LoadPackageParam) {
        val packageName = lpparam.packageName
        if (packageName == OWN_PACKAGE || packageName == "android") return

        try {
            HiddenApi.exemptAll()
        } catch (t: Throwable) {
            XposedBridge.log("[VirtualGyro] hidden api bypass failed: $t")
        }

        try {
            SensorHook.install(lpparam)
        } catch (t: Throwable) {
            XposedBridge.log("[VirtualGyro] failed to install hooks into $packageName")
            XposedBridge.log(t)
        }
    }

    companion object {
        const val OWN_PACKAGE = "com.kofa.virtualgyro"
    }
}
