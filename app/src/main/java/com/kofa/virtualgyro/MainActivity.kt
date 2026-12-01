package com.kofa.virtualgyro

import android.Manifest
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorManager
import android.os.Build
import android.os.Bundle
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.kofa.virtualgyro.databinding.ActivityMainBinding
import kotlin.math.roundToInt

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var sensorManager: SensorManager
    private var engine: VirtualGyroEngine? = null

    // События движка приходят на главном потоке (Handler(mainLooper) у сенсоров).
    private val stateListener = GyroState.Listener { data -> render(data) }

    private val notifPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) {
            startBackgroundService()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)
        setSupportActionBar(binding.toolbar)

        sensorManager = getSystemService(SensorManager::class.java)

        showDeviceInfo()
        showSensorList()
        runDiagnostics()

        binding.btnService.setOnClickListener {
            if (GyroService.isRunning) stopBackgroundService() else requestNotifAndStart()
        }
        binding.btnReset.setOnClickListener {
            engine?.reset()
            GyroState.publish(GyroData())
        }
    }

    override fun onStart() {
        super.onStart()
        GyroState.addListener(stateListener)
        render(GyroState.data)
        if (!GyroService.isRunning) ensureLocalEngine()
        updateServiceButton()
    }

    override fun onStop() {
        super.onStop()
        GyroState.removeListener(stateListener)
        engine?.stop()
        engine = null
    }

    override fun onResume() {
        super.onResume()
        binding.root.postDelayed({ updateServiceButton() }, 600)
    }

    // ------------------------------------------------------------------ UI

    private fun render(d: GyroData) {
        binding.tvOmega.text = getString(R.string.fmt_omega, d.wx, d.wy, d.wz)
        binding.tvAngles.text = getString(
            R.string.fmt_angles,
            Math.toDegrees(d.roll.toDouble()),
            Math.toDegrees(d.pitch.toDouble()),
            Math.toDegrees(d.yaw.toDouble())
        )
        binding.tvAccel.text = getString(R.string.fmt_accel, d.accelNorm)
        binding.tvMag.text = magStatusText(d)
        binding.tvSource.text = getString(R.string.fmt_source, d.source)
    }

    private fun magStatusText(d: GyroData): String = when {
        !d.hasMag -> getString(R.string.mag_absent)
        d.magAccuracy == SensorManager.SENSOR_STATUS_ACCURACY_HIGH -> getString(R.string.mag_high)
        d.magAccuracy == SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM -> getString(R.string.mag_medium)
        d.magAccuracy == SensorManager.SENSOR_STATUS_ACCURACY_LOW -> getString(R.string.mag_low)
        else -> getString(R.string.mag_unreliable)
    }

    private fun showDeviceInfo() {
        val gyro = sensorManager.getDefaultSensor(Sensor.TYPE_GYROSCOPE)
        val accel = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
        val mag = sensorManager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)

        binding.tvDevice.text = getString(
            R.string.fmt_device,
            Build.MANUFACTURER, Build.MODEL, Build.VERSION.RELEASE, Build.VERSION.SDK_INT
        )
        binding.tvGyroStatus.text = if (gyro != null) {
            getString(R.string.status_gyro_present, gyro.name)
        } else {
            getString(
                R.string.status_gyro_absent,
                if (accel != null) getString(R.string.yes) else getString(R.string.no),
                if (mag != null) getString(R.string.yes) else getString(R.string.no)
            )
        }
    }

    private fun showSensorList() {
        val sensors = sensorManager.getSensorList(Sensor.TYPE_ALL)
        binding.sensorsList.removeAllViews()
        val pad = (4 * resources.displayMetrics.density).roundToInt()
        for (s in sensors) {
            val tv = TextView(this)
            tv.text = getString(R.string.fmt_sensor_item, s.name, s.vendor, SensorNames.typeName(s.type))
            tv.textSize = 13f
            tv.setPadding(0, pad, 0, pad)
            tv.setTextIsSelectable(true)
            binding.sensorsList.addView(tv)
        }
        binding.tvSensorCount.text = getString(R.string.fmt_sensor_count, sensors.size)
    }

    private fun runDiagnostics() {
        binding.tvRootStatus.setText(R.string.status_checking)
        binding.tvLsposedStatus.setText(R.string.status_checking)
        binding.tvModuleStatus.setText(
            if (Diagnostics.moduleActiveInThisProcess()) R.string.status_module_active
            else R.string.status_module_inactive
        )
        Thread {
            val root = Diagnostics.hasRoot()
            val lsposed = if (root) Diagnostics.lsposedInstalled() else false
            runOnUiThread {
                binding.tvRootStatus.setText(if (root) R.string.status_root_yes else R.string.status_root_no)
                binding.tvLsposedStatus.setText(if (lsposed) R.string.status_lsposed_yes else R.string.status_lsposed_no)
            }
        }.start()
    }

    private fun updateServiceButton() {
        binding.btnService.setText(
            if (GyroService.isRunning) R.string.btn_service_stop else R.string.btn_service_start
        )
    }

    // ------------------------------------------------------------- движок

    private fun ensureLocalEngine() {
        if (engine != null) return
        val e = VirtualGyroEngine(sensorManager, getString(R.string.source_activity))
        e.onResult = GyroState::publish
        if (e.start()) {
            engine = e
        } else {
            binding.tvSource.setText(R.string.error_no_accel)
        }
    }

    private fun requestNotifAndStart() {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            startBackgroundService()
        }
    }

    private fun startBackgroundService() {
        engine?.stop()
        engine = null
        GyroService.start(this)
        binding.root.postDelayed({ updateServiceButton() }, 800)
    }

    private fun stopBackgroundService() {
        GyroService.stop(this)
        binding.root.postDelayed({
            updateServiceButton()
            if (!GyroService.isRunning) ensureLocalEngine()
        }, 800)
    }
}
