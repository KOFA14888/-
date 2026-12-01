package com.kofa.virtualgyro.xposed

import de.robv.android.xposed.XposedBridge

/**
 * Снятие ограничений hidden API в процессе приложения — без этого рефлексия в скрытые
 * поля android.hardware.Sensor и конструктор SensorEvent блокируется системой.
 * Сначала пробуем библиотеку HiddenApiBypass, затем классическую мета-рефлексию.
 */
object HiddenApi {
    private var done = false

    @Synchronized
    fun exemptAll() {
        if (done) return
        done = true
        try {
            org.lsposed.hiddenapibypass.HiddenApiBypass.addHiddenApiExemptions("L")
            XposedBridge.log("[VirtualGyro] hidden API exemptions set via HiddenApiBypass")
            return
        } catch (t: Throwable) {
            XposedBridge.log("[VirtualGyro] HiddenApiBypass failed: $t")
        }
        try {
            val forName = Class::class.java.getDeclaredMethod("forName", String::class.java)
            val getDeclaredMethod = Class::class.java.getDeclaredMethod(
                "getDeclaredMethod", String::class.java, Array<Class<*>>::class.java
            )
            val vmRuntimeClass = forName.invoke(null, "dalvik.system.VMRuntime") as Class<*>
            val getRuntime = getDeclaredMethod.invoke(vmRuntimeClass, "getRuntime", null) as java.lang.reflect.Method
            val setExemptions = getDeclaredMethod.invoke(
                vmRuntimeClass, "setHiddenApiExemptions", arrayOf(Array<String>::class.java)
            ) as java.lang.reflect.Method
            val vmRuntime = getRuntime.invoke(null)
            setExemptions.invoke(vmRuntime, arrayOf("L"))
            XposedBridge.log("[VirtualGyro] hidden API exemptions set via meta-reflection")
        } catch (t: Throwable) {
            XposedBridge.log("[VirtualGyro] meta-reflection exemption failed: $t")
        }
    }
}
