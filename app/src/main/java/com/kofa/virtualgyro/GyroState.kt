package com.kofa.virtualgyro

import java.util.concurrent.CopyOnWriteArrayList

/** Снимок «показаний» виртуального гироскопа. */
data class GyroData(
    val wx: Float = 0f,
    val wy: Float = 0f,
    val wz: Float = 0f,
    val roll: Float = 0f,
    val pitch: Float = 0f,
    val yaw: Float = 0f,
    val accelNorm: Float = 0f,
    val magAccuracy: Int = 0,
    val hasMag: Boolean = true,
    val timestamp: Long = 0L,
    val source: String = ""
)

/** Общее состояние между движком (активность или служба) и интерфейсом. */
object GyroState {

    fun interface Listener {
        fun onData(data: GyroData)
    }

    @Volatile
    var data: GyroData = GyroData()
        private set

    private val listeners = CopyOnWriteArrayList<Listener>()

    fun publish(data: GyroData) {
        this.data = data
        for (listener in listeners) {
            try {
                listener.onData(data)
            } catch (t: Throwable) {
                // слушатель интерфейса не должен ронять движок
            }
        }
    }

    fun addListener(listener: Listener) {
        if (!listeners.contains(listener)) listeners.add(listener)
    }

    fun removeListener(listener: Listener) {
        listeners.remove(listener)
    }
}
