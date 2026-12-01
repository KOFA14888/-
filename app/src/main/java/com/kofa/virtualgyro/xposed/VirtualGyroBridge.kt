package com.kofa.virtualgyro.xposed

import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.Looper
import com.kofa.virtualgyro.OrientationFusion
import de.robv.android.xposed.XposedBridge
import java.util.concurrent.ConcurrentHashMap

/**
 * Реестр «клиентов» виртуального гироскопа внутри процесса приложения.
 *
 * Когда приложение вызывает registerListener(listener, fakeGyro, ...), мы не идём в систему,
 * а запоминаем клиента и сами слушаем реальные акселерометр/магнитометр. Каждое новое значение
 * угловой скорости рассылается клиентам как SensorEvent(fakeGyro, …, [wx, wy, wz]).
 */
object VirtualGyroBridge {
    private const val TAG = "[VirtualGyro] "

    private class Client(val listener: SensorEventListener, val sensor: Sensor)

    private val clients = ConcurrentHashMap<SensorEventListener, Client>()
    private var engine: Engine? = null

    @Synchronized
    fun register(sm: SensorManager, listener: SensorEventListener, sensor: Sensor) {
        clients[listener] = Client(listener, sensor)
        val e = engine ?: Engine(sm).also { engine = it }
        e.start()
        try {
            listener.onAccuracyChanged(sensor, SensorManager.SENSOR_STATUS_ACCURACY_HIGH)
        } catch (t: Throwable) {
            XposedBridge.log(t)
        }
        XposedBridge.log(TAG + "gyroscope listener registered (${listener.javaClass.name}), clients=${clients.size}")
    }

    @Synchronized
    fun unregister(listener: SensorEventListener) {
        if (clients.remove(listener) == null) return
        if (clients.isEmpty()) engine?.stop()
        XposedBridge.log(TAG + "gyroscope listener unregistered, clients=${clients.size}")
    }

    private fun dispatch(wx: Float, wy: Float, wz: Float, timestamp: Long) {
        if (clients.isEmpty()) return
        for (c in clients.values) {
            val event = SensorEventFactory.create(
                c.sensor, SensorManager.SENSOR_STATUS_ACCURACY_HIGH, timestamp, floatArrayOf(wx, wy, wz)
            ) ?: continue
            try {
                c.listener.onSensorChanged(event)
            } catch (t: Throwable) {
                XposedBridge.log(t)
            }
        }
    }

    /** Общий на процесс движок: реальные датчики → OrientationFusion → dispatch(). */
    class Engine(private val sm: SensorManager) : SensorEventListener {
        private val fusion = OrientationFusion()
        private val handler = Handler(Looper.getMainLooper())
        private val accelSensor: Sensor? = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
        private val magSensor: Sensor? = sm.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)
        private var started = false

        fun start(): Boolean {
            if (started) return true
            val accel = accelSensor ?: run {
                XposedBridge.log(TAG + "no accelerometer in this device, virtual gyro impossible")
                return false
            }
            started = true
            // Это обычные вызовы: хук registerListener пропускает всё, что не наш «датчик».
            sm.registerListener(this, accel, SensorManager.SENSOR_DELAY_GAME, handler)
            magSensor?.let { sm.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME, handler) }
            XposedBridge.log(TAG + "engine started (accel=${accel.name}, mag=${magSensor?.name})")
            return true
        }

        fun stop() {
            if (!started) return
            started = false
            sm.unregisterListener(this)
            fusion.reset()
        }

        override fun onAccuracyChanged(sensor: Sensor, accuracy: Int) { /* not used */ }

        override fun onSensorChanged(event: SensorEvent) {
            val sensor = event.sensor
            val result = fusion.update(sensor.type, event.values, event.timestamp) ?: return
            dispatch(result.wx, result.wy, result.wz, result.timestamp)
        }
    }
}
