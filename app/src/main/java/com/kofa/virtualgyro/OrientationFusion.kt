package com.kofa.virtualgyro

import android.hardware.Sensor
import android.hardware.SensorManager
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.exp
import kotlin.math.sqrt

/**
 * Результат одного шага фузии.
 *
 * [wx], [wy], [wz] — угловая скорость в системе координат устройства (рад/с),
 * ровно то, что отдаёт настоящий TYPE_GYROSCOPE. [roll], [pitch], [yaw] — углы Эйлера в радианах
 * в той же конвенции, что и SensorManager.getOrientation().
 */
data class FusionResult(
    val wx: Float,
    val wy: Float,
    val wz: Float,
    val roll: Float,
    val pitch: Float,
    val yaw: Float,
    val accelNorm: Float,
    val timestamp: Long,
    val hasMag: Boolean
)

/**
 * «Виртуальный гироскоп»: угловая скорость без физического гироскопа.
 *
 * Схема:
 *  1. По акселерометру (гравитация) и магнитометру (север) строится матрица ориентации
 *     R (устройство → мир), как это делает SensorManager.getRotationMatrix().
 *  2. Матрица превращается в кватернион, который сглаживается nlerp'ом к текущей цели.
 *  3. Угловая скорость = конечная разность ориентации за окно ~120 мс:
 *     dq = q_prev^-1 * q_now (в системе устройства) → ось-угол / время.
 *  4. Результат проходит НЧ-фильтр и «мёртвую зону», чтобы стоящий телефон не шумел.
 *
 * Ограничения физические, а не программные: акселерометр не отличает наклон от линейного
 * ускорения, поэтому при резких рывках возможны выбросы, а задержка составляет ~60–120 мс.
 */
class OrientationFusion {

    /** Окно конечной разности, нс. Больше — мягче, но больше задержка. */
    var diffWindowNs: Long = 120_000_000L

    /** Постоянная времени сглаживания ориентации, с. */
    var smoothTau: Double = 0.06

    /** Постоянная времени НЧ-фильтра угловой скорости, с. */
    var filterTau: Double = 0.08

    /** Всё, что меньше этого значения (рад/с), считается шумом. */
    var deadband: Float = 0.03f

    private var initialized = false
    private var q = identity()
    private var accel: FloatArray? = null
    private var mag: FloatArray? = null
    private var lastTs = 0L

    private val history = ArrayDeque<Pair<Long, FloatArray>>()
    private val wFiltered = FloatArray(3)
    private val r = FloatArray(9)
    private val incl = FloatArray(9)

    init {
        reset()
    }

    fun reset() {
        initialized = false
        q = identity()
        lastTs = 0L
        history.clear()
        wFiltered.fill(0f)
    }

    /**
     * Подача сырых данных датчиков. Новый результат возвращается только на событиях
     * акселерометра (магнитометр просто обновляет опорное поле).
     */
    fun update(type: Int, values: FloatArray, timestamp: Long): FusionResult? {
        if (values.size < 3) return null
        when (type) {
            Sensor.TYPE_ACCELEROMETER -> accel = floatArrayOf(values[0], values[1], values[2])
            Sensor.TYPE_MAGNETIC_FIELD -> {
                mag = floatArrayOf(values[0], values[1], values[2])
                return null
            }
            else -> return null
        }

        val a = accel ?: return null
        val norm = sqrt((a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).toDouble()).toFloat()
        val target = computeTarget(a, mag) ?: return null
        val ts = if (timestamp > 0L) timestamp else System.nanoTime()

        if (!initialized) {
            q = target
            initialized = true
            lastTs = ts
            history.clear()
            history.addLast(Pair(ts, q.copyOf()))
            wFiltered.fill(0f)
            return buildResult(0f, 0f, 0f, norm, ts)
        }

        val dt = (ts - lastTs).coerceIn(1_000_000L, 500_000_000L) / 1e9
        lastTs = ts

        // Сглаживание: тянем кватернион к измеренной ориентации (с учётом полусферы).
        val dot = q[0] * target[0] + q[1] * target[1] + q[2] * target[2] + q[3] * target[3]
        val sign = if (dot < 0f) -1f else 1f
        val alpha = (1.0 - exp(-dt / smoothTau)).toFloat()
        val nq = FloatArray(4) { k -> q[k] + alpha * (sign * target[k] - q[k]) }
        normalize(nq)
        q = nq

        // Конечная разность за окно diffWindowNs.
        history.addLast(Pair(ts, q.copyOf()))
        while (history.size > 2 && ts - history[1].first >= diffWindowNs) history.removeFirst()
        val ref = history.first()
        val span = (ts - ref.first).coerceAtLeast(1_000_000L) / 1e9

        val dq = multiply(conjugate(ref.second), q)
        var dw = dq[0]
        var dx = dq[1]
        var dy = dq[2]
        var dz = dq[3]
        if (dw < 0f) {
            dw = -dw; dx = -dx; dy = -dy; dz = -dz
        }
        val vn = sqrt((dx * dx + dy * dy + dz * dz).toDouble())
        val factor = if (vn < 1e-7) 2.0 else 2.0 * atan2(vn, dw.toDouble()) / vn
        val rawX = (dx * factor / span).toFloat()
        val rawY = (dy * factor / span).toFloat()
        val rawZ = (dz * factor / span).toFloat()

        val beta = (1.0 - exp(-dt / filterTau)).toFloat()
        return buildResult(
            lowPass(0, rawX, beta),
            lowPass(1, rawY, beta),
            lowPass(2, rawZ, beta),
            norm,
            ts
        )
    }

    private fun lowPass(index: Int, raw: Float, beta: Float): Float {
        wFiltered[index] += beta * (raw - wFiltered[index])
        val v = wFiltered[index]
        return if (abs(v) < deadband) 0f else v
    }

    private fun buildResult(wx: Float, wy: Float, wz: Float, accelNorm: Float, ts: Long): FusionResult {
        val m = matrixFromQuaternion(q)
        // Те же формулы, что SensorManager.getOrientation() для 3x3 матрицы.
        val yaw = atan2(m[1].toDouble(), m[4].toDouble()).toFloat()
        val pitch = asin((-m[7].toDouble()).coerceIn(-1.0, 1.0)).toFloat()
        val roll = atan2((-m[6]).toDouble(), m[8].toDouble()).toFloat()
        return FusionResult(wx, wy, wz, roll, pitch, yaw, accelNorm, ts, mag != null)
    }

    private fun computeTarget(a: FloatArray, m: FloatArray?): FloatArray? {
        var ok = false
        if (m != null) {
            val mn = sqrt((m[0] * m[0] + m[1] * m[1] + m[2] * m[2]).toDouble())
            if (mn > 0.5) {
                ok = try {
                    SensorManager.getRotationMatrix(r, incl, a, m)
                } catch (t: Throwable) {
                    false
                }
            }
        }
        if (!ok) ok = gravityOnlyMatrix(r, a)
        if (!ok) return null
        return matrixToQuaternion(r)
    }

    /**
     * Ориентация только по гравитации (магнитометра нет): «север» условно совпадает с
     * проекцией оси Y устройства на горизонтальную плоскость. Строки R — оси мира в координатах
     * устройства (та же конвенция, что у SensorManager.getRotationMatrix()).
     */
    private fun gravityOnlyMatrix(r: FloatArray, a: FloatArray): Boolean {
        val an = sqrt((a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).toDouble()).toFloat()
        if (an < 1e-6f) return false

        val zx = a[0] / an
        val zy = a[1] / an
        val zz = a[2] / an

        var yx = -zy * zx
        var yy = 1f - zy * zy
        var yz = -zy * zz
        var yn = sqrt((yx * yx + yy * yy + yz * yz).toDouble()).toFloat()
        if (yn < 1e-3f) {
            yx = 1f - zx * zx
            yy = -zx * zy
            yz = -zx * zz
            yn = sqrt((yx * yx + yy * yy + yz * yz).toDouble()).toFloat()
            if (yn < 1e-3f) return false
        }
        yx /= yn; yy /= yn; yz /= yn

        // X = Y × Z
        val xx = yy * zz - yz * zy
        val xy = yz * zx - yx * zz
        val xz = yx * zy - yy * zx

        r[0] = xx; r[1] = xy; r[2] = xz
        r[3] = yx; r[4] = yy; r[5] = yz
        r[6] = zx; r[7] = zy; r[8] = zz
        return true
    }

    private fun identity(): FloatArray = floatArrayOf(1f, 0f, 0f, 0f)

    private fun normalize(v: FloatArray) {
        var n = sqrt((v[0] * v[0] + v[1] * v[1] + v[2] * v[2] + v[3] * v[3]).toDouble()).toFloat()
        if (n < 1e-9f) {
            v[0] = 1f; v[1] = 0f; v[2] = 0f; v[3] = 0f
            return
        }
        n = 1f / n
        v[0] *= n; v[1] *= n; v[2] *= n; v[3] *= n
    }

    private fun conjugate(q: FloatArray): FloatArray = floatArrayOf(q[0], -q[1], -q[2], -q[3])

    /** Гамильтоново произведение a ⊗ b (w, x, y, z). */
    private fun multiply(a: FloatArray, b: FloatArray): FloatArray {
        val aw = a[0]; val ax = a[1]; val ay = a[2]; val az = a[3]
        val bw = b[0]; val bx = b[1]; val by = b[2]; val bz = b[3]
        return floatArrayOf(
            aw * bw - ax * bx - ay * by - az * bz,
            aw * bx + ax * bw + ay * bz - az * by,
            aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw
        )
    }

    /** Матрица поворота (row-major, 3x3, устройство → мир) → кватернион (w, x, y, z). */
    private fun matrixToQuaternion(m: FloatArray): FloatArray {
        val m00 = m[0]; val m01 = m[1]; val m02 = m[2]
        val m10 = m[3]; val m11 = m[4]; val m12 = m[5]
        val m20 = m[6]; val m21 = m[7]; val m22 = m[8]
        val trace = m00 + m11 + m22
        val q = FloatArray(4)
        if (trace > 0f) {
            val s = sqrt(trace + 1f) * 2f
            q[0] = 0.25f * s
            q[1] = (m21 - m12) / s
            q[2] = (m02 - m20) / s
            q[3] = (m10 - m01) / s
        } else if (m00 > m11 && m00 > m22) {
            val s = sqrt(1f + m00 - m11 - m22) * 2f
            q[0] = (m21 - m12) / s
            q[1] = 0.25f * s
            q[2] = (m01 + m10) / s
            q[3] = (m02 + m20) / s
        } else if (m11 > m22) {
            val s = sqrt(1f + m11 - m00 - m22) * 2f
            q[0] = (m02 - m20) / s
            q[1] = (m01 + m10) / s
            q[2] = 0.25f * s
            q[3] = (m12 + m21) / s
        } else {
            val s = sqrt(1f + m22 - m00 - m11) * 2f
            q[0] = (m10 - m01) / s
            q[1] = (m02 + m20) / s
            q[2] = (m12 + m21) / s
            q[3] = 0.25f * s
        }
        normalize(q)
        return q
    }

    /** Кватернион (w, x, y, z) → матрица поворота (row-major, 3x3, устройство → мир). */
    private fun matrixFromQuaternion(q: FloatArray): FloatArray {
        val w = q[0]; val x = q[1]; val y = q[2]; val z = q[3]
        return floatArrayOf(
            1f - 2f * (y * y + z * z), 2f * (x * y - w * z), 2f * (x * z + w * y),
            2f * (x * y + w * z), 1f - 2f * (x * x + z * z), 2f * (y * z - w * x),
            2f * (x * z - w * y), 2f * (y * z + w * x), 1f - 2f * (x * x + y * y)
        )
    }
}
