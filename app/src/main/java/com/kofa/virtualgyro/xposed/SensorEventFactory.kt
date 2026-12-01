package com.kofa.virtualgyro.xposed

import android.hardware.Sensor
import android.hardware.SensorEvent
import de.robv.android.xposed.XposedBridge
import java.lang.reflect.Constructor
import java.lang.reflect.Field

/**
 * Создание объектов SensorEvent (скрытый конструктор) для доставки вычисленных значений
 * в SensorEventListener приложения.
 */
object SensorEventFactory {
    private const val TAG = "[VirtualGyro] "

    private val fullConstructor: Constructor<*>? by lazy {
        try {
            SensorEvent::class.java.getDeclaredConstructor(
                Sensor::class.java, Int::class.javaPrimitiveType, Long::class.javaPrimitiveType, FloatArray::class.java
            ).also { it.isAccessible = true }
        } catch (t: Throwable) {
            XposedBridge.log(TAG + "SensorEvent(Sensor,int,long,float[]) not available: $t")
            null
        }
    }

    private val sizeConstructor: Constructor<*>? by lazy {
        try {
            SensorEvent::class.java.getDeclaredConstructor(Int::class.javaPrimitiveType).also { it.isAccessible = true }
        } catch (t: Throwable) {
            null
        }
    }

    fun create(sensor: Sensor, accuracy: Int, timestamp: Long, values: FloatArray): SensorEvent? {
        fullConstructor?.let { c ->
            try {
                return c.newInstance(sensor, accuracy, timestamp, values) as SensorEvent
            } catch (t: Throwable) {
                XposedBridge.log(TAG + "full SensorEvent constructor failed: $t")
            }
        }
        val c = sizeConstructor ?: return null
        return try {
            val event = c.newInstance(values.size) as SensorEvent
            setFinal(event, "sensor", sensor)
            setFinal(event, "accuracy", accuracy)
            setFinal(event, "timestamp", timestamp)
            setFinal(event, "values", values)
            event
        } catch (t: Throwable) {
            XposedBridge.log(TAG + "fallback SensorEvent construction failed: $t")
            null
        }
    }

    private fun setFinal(event: SensorEvent, name: String, value: Any?) {
        val f: Field = SensorEvent::class.java.getDeclaredField(name)
        f.isAccessible = true
        f.set(event, value)
    }
}
