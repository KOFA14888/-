package com.kofa.virtualgyro

import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.Looper

/**
 * Движок виртуального гироскопа для самого приложения: слушает реальные акселерометр и
 * магнитометр и публикует вычисленную угловую скорость через [onResult].
 */
class VirtualGyroEngine(
    private val sensorManager: SensorManager,
    private val source: String
) : SensorEventListener {

    private val fusion = OrientationFusion()
    private val handler = Handler(Looper.getMainLooper())
    private val accelSensor: Sensor? = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    private val magSensor: Sensor? = sensorManager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)

    @Volatile
    var magAccuracy: Int = SensorManager.SENSOR_STATUS_UNRELIABLE
        private set

    var onResult: ((GyroData) -> Unit)? = null

    val hasAccelerometer: Boolean get() = accelSensor != null
    val hasMagnetometer: Boolean get() = magSensor != null

    /** @return false, если акселерометра нет и работать не от чего. */
    fun start(): Boolean {
        val accel = accelSensor ?: return false
        sensorManager.registerListener(this, accel, SensorManager.SENSOR_DELAY_GAME, handler)
        magSensor?.let {
            sensorManager.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME, handler)
        }
        return true
    }

    fun stop() {
        sensorManager.unregisterListener(this)
    }

    fun reset() {
        fusion.reset()
    }

    override fun onAccuracyChanged(sensor: Sensor, accuracy: Int) {
        if (sensor.type == Sensor.TYPE_MAGNETIC_FIELD) magAccuracy = accuracy
    }

    override fun onSensorChanged(event: SensorEvent) {
        val sensor = event.sensor
        val result = fusion.update(sensor.type, event.values, event.timestamp) ?: return
        onResult?.invoke(
            GyroData(
                wx = result.wx,
                wy = result.wy,
                wz = result.wz,
                roll = result.roll,
                pitch = result.pitch,
                yaw = result.yaw,
                accelNorm = result.accelNorm,
                magAccuracy = magAccuracy,
                hasMag = result.hasMag,
                timestamp = result.timestamp,
                source = source
            )
        )
    }
}
