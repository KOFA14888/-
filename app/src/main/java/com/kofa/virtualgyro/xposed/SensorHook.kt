package com.kofa.virtualgyro.xposed

import android.hardware.Sensor
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge
import de.robv.android.xposed.callbacks.XC_LoadPackage
import java.lang.reflect.Method

/**
 * Хуки SensorManager (и PackageManager.hasSystemFeature) в процессе приложения.
 *
 *  - getDefaultSensor(TYPE_GYROSCOPE)       → если система вернула null, отдаём наш «датчик»
 *  - getSensorList(TYPE_GYROSCOPE / ALL)    → добавляем наш «датчик», если настоящего нет
 *  - registerListener(listener, нашSensor,…) → не идём в систему, а подключаем клиента к движку
 *  - unregisterListener(...)                 → отключаем клиента
 *  - PackageManager.hasSystemFeature("android.hardware.sensor.gyroscope") → true
 *
 * Если в устройстве есть настоящий гироскоп, все хуки ничего не меняют.
 */
object SensorHook {
    private const val TAG = "[VirtualGyro] "
    private const val FEATURE_GYROSCOPE = "android.hardware.sensor.gyroscope"

    @Volatile
    private var getDefaultSensorMethod: Method? = null

    fun install(lpparam: XC_LoadPackage.LoadPackageParam) {
        var count = 0
        for (method in SensorManager::class.java.declaredMethods) {
            val callback: XC_MethodHook? = when (method.name) {
                "getDefaultSensor" -> {
                    if (method.parameterTypes.size == 1) getDefaultSensorMethod = method
                    DefaultSensorHook()
                }
                "getSensorList" -> SensorListHook()
                "registerListener" -> RegisterHook()
                "unregisterListener" -> UnregisterHook()
                else -> null
            }
            if (callback != null && hookSafely(method, callback)) count++
        }

        try {
            val pmClass = Class.forName("android.app.ApplicationPackageManager", false, lpparam.classLoader)
            for (method in pmClass.declaredMethods) {
                if (method.name == "hasSystemFeature" && hookSafely(method, FeatureHook())) count++
            }
        } catch (t: Throwable) {
            XposedBridge.log(TAG + "PackageManager hook skipped: $t")
        }

        XposedBridge.log(TAG + "installed $count hooks in ${lpparam.packageName} (${lpparam.processName})")
    }

    private fun hookSafely(method: Method, callback: XC_MethodHook): Boolean = try {
        XposedBridge.hookMethod(method, callback)
        true
    } catch (t: Throwable) {
        XposedBridge.log(TAG + "cannot hook ${method.name}: $t")
        false
    }

    /** Реальный акселерометр как «образец» для копирования скрытых полей Sensor. */
    private fun templateSensor(sm: SensorManager): Sensor? {
        val m = getDefaultSensorMethod ?: return null
        return try {
            XposedBridge.invokeOriginalMethod(m, sm, arrayOf<Any>(Sensor.TYPE_ACCELEROMETER)) as? Sensor
        } catch (t: Throwable) {
            XposedBridge.log(t)
            null
        }
    }

    private class DefaultSensorHook : XC_MethodHook() {
        override fun afterHookedMethod(param: MethodHookParam) {
            if (param.hasThrowable()) return
            val type = param.args?.getOrNull(0) as? Int ?: return
            if (type != Sensor.TYPE_GYROSCOPE) return
            val real = param.getResult() as? Sensor
            if (real != null) return // настоящий гироскоп есть — не вмешиваемся
            val sm = param.thisObject as? SensorManager ?: return
            val fake = FakeSensor.get(templateSensor(sm)) ?: return
            param.setResult(fake)
        }
    }

    private class SensorListHook : XC_MethodHook() {
        override fun afterHookedMethod(param: MethodHookParam) {
            if (param.hasThrowable()) return
            val type = param.args?.getOrNull(0) as? Int ?: return
            @Suppress("UNCHECKED_CAST")
            val list = param.getResult() as? List<Sensor> ?: return
            if (list.any { it.type == Sensor.TYPE_GYROSCOPE }) return
            val sm = param.thisObject as? SensorManager ?: return
            val template = templateSensor(sm) ?: list.firstOrNull { it.type == Sensor.TYPE_ACCELEROMETER }
            val fake = FakeSensor.get(template) ?: return
            when (type) {
                Sensor.TYPE_GYROSCOPE -> param.setResult(listOf(fake))
                Sensor.TYPE_ALL -> param.setResult(ArrayList<Sensor>(list).apply { add(fake) })
            }
        }
    }

    private class RegisterHook : XC_MethodHook() {
        override fun beforeHookedMethod(param: MethodHookParam) {
            val args = param.args ?: return
            var listener: SensorEventListener? = null
            var sensor: Sensor? = null
            for (arg in args) {
                if (listener == null && arg is SensorEventListener) listener = arg
                else if (sensor == null && arg is Sensor) sensor = arg
            }
            val l = listener ?: return
            val s = sensor ?: return
            if (!FakeSensor.isFake(s)) return
            val sm = param.thisObject as? SensorManager ?: return
            VirtualGyroBridge.register(sm, l, s)
            param.setResult(true)
        }
    }

    private class UnregisterHook : XC_MethodHook() {
        override fun beforeHookedMethod(param: MethodHookParam) {
            val args = param.args ?: return
            val listener = args.getOrNull(0) as? SensorEventListener ?: return
            VirtualGyroBridge.unregister(listener)
            val sensor = args.getOrNull(1) as? Sensor
            if (sensor != null && FakeSensor.isFake(sensor)) param.setResult(null)
        }
    }

    private class FeatureHook : XC_MethodHook() {
        override fun afterHookedMethod(param: MethodHookParam) {
            if (param.hasThrowable()) return
            val name = param.args?.getOrNull(0) as? String ?: return
            if (name == FEATURE_GYROSCOPE && param.getResult() == false) param.setResult(true)
        }
    }
}
