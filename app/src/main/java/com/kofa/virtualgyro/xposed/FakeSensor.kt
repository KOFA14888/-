package com.kofa.virtualgyro.xposed

import android.hardware.Sensor
import de.robv.android.xposed.XposedBridge
import java.lang.reflect.Modifier

/**
 * «Ложный» объект Sensor типа TYPE_GYROSCOPE для процесса приложения.
 *
 * Копия реального акселерометра (чтобы все скрытые поля были заполнены корректно для данной
 * версии Android), у которой подменяются тип, имя, диапазон и handle. Создаётся один раз на процесс.
 */
object FakeSensor {
    private const val TAG = "[VirtualGyro] "
    const val NAME = "Virtual Gyroscope (accel+mag)"
    const val STRING_TYPE = "android.sensor.gyroscope"

    @Volatile
    private var instance: Sensor? = null

    fun isFake(sensor: Any?): Boolean = sensor != null && sensor === instance

    fun get(template: Sensor?): Sensor? {
        instance?.let { return it }
        if (template == null) return null
        synchronized(this) {
            instance?.let { return it }
            val created = create(template) ?: return null
            instance = created
            XposedBridge.log(TAG + "fake gyroscope sensor created")
            return created
        }
    }

    private fun create(template: Sensor): Sensor? {
        val cls = Sensor::class.java
        val sensor: Sensor = try {
            val ctor = cls.getDeclaredConstructor()
            ctor.isAccessible = true
            ctor.newInstance() as Sensor
        } catch (t: Throwable) {
            try {
                unsafeAllocate(cls) as Sensor
            } catch (t2: Throwable) {
                XposedBridge.log(TAG + "cannot instantiate Sensor: $t / $t2")
                return null
            }
        }

        try {
            for (f in cls.declaredFields) {
                if (Modifier.isStatic(f.modifiers)) continue
                f.isAccessible = true
                f.set(sensor, f.get(template))
            }
        } catch (t: Throwable) {
            XposedBridge.log(TAG + "field copy failed: $t")
        }

        setInt(cls, sensor, "mType", Sensor.TYPE_GYROSCOPE)
        setString(cls, sensor, "mName", NAME)
        setString(cls, sensor, "mStringType", STRING_TYPE)
        setString(cls, sensor, "mVendor", "KOFA14888")
        setString(cls, sensor, "mRequiredPermission", null)
        setFloat(cls, sensor, "mMaxRange", 34.9066f)   // ±2000 °/s в рад/с
        setFloat(cls, sensor, "mResolution", 0.0001f)
        setFloat(cls, sensor, "mPower", 0.1f)
        setInt(cls, sensor, "mMinDelay", 10000)
        setInt(cls, sensor, "mMaxDelay", 100000000)
        setInt(cls, sensor, "mFifoReservedEventCount", 0)
        setInt(cls, sensor, "mFifoMaxEventCount", 0)
        setInt(cls, sensor, "mFlags", 0)                 // continuous, не wake-up

        // Уникальный handle, чтобы unregisterListener(listener, fake) не задел акселерометр.
        try {
            val hf = cls.getDeclaredField("mHandle")
            hf.isAccessible = true
            val templateHandle = hf.getInt(template)
            hf.setInt(sensor, templateHandle + 1000)
        } catch (t: Throwable) {
            XposedBridge.log(TAG + "mHandle adjust skipped: $t")
        }
        return sensor
    }

    private fun setInt(cls: Class<*>, obj: Any, name: String, value: Int) {
        try {
            val f = cls.getDeclaredField(name); f.isAccessible = true; f.setInt(obj, value)
        } catch (t: Throwable) { XposedBridge.log("[VirtualGyro] setInt($name) skipped") }
    }

    private fun setFloat(cls: Class<*>, obj: Any, name: String, value: Float) {
        try {
            val f = cls.getDeclaredField(name); f.isAccessible = true; f.setFloat(obj, value)
        } catch (t: Throwable) { XposedBridge.log("[VirtualGyro] setFloat($name) skipped") }
    }

    private fun setString(cls: Class<*>, obj: Any, name: String, value: String?) {
        try {
            val f = cls.getDeclaredField(name); f.isAccessible = true; f.set(obj, value)
        } catch (t: Throwable) { XposedBridge.log("[VirtualGyro] setString($name) skipped") }
    }

    private fun unsafeAllocate(cls: Class<*>): Any {
        val unsafeClass = Class.forName("sun.misc.Unsafe")
        val field = try {
            unsafeClass.getDeclaredField("THE_ONE")
        } catch (e: Throwable) {
            unsafeClass.getDeclaredField("theUnsafe")
        }
        field.isAccessible = true
        val unsafe = field.get(null)
        val allocate = unsafeClass.getMethod("allocateInstance", Class::class.java)
        return allocate.invoke(unsafe, cls)
    }
}
