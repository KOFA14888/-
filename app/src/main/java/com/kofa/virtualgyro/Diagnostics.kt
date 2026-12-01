package com.kofa.virtualgyro

import java.util.concurrent.TimeUnit

/** Проверки через root (su). Все вызовы могут блокироваться на окне запроса Magisk —
 *  вызывать только из фонового потока. */
object Diagnostics {

    private const val TIMEOUT_SECONDS = 15L

    fun hasRoot(): Boolean = runSu("id")?.contains("uid=0") == true

    fun lsposedInstalled(): Boolean {
        val out = runSu(
            "( [ -d /data/adb/modules/zygisk_lsposed ] || [ -d /data/adb/modules/riru_lsposed ] " +
                "|| [ -d /data/adb/lspd ] ) && echo LSPD_FOUND"
        ) ?: return false
        return out.contains("LSPD_FOUND")
    }

    /** Класс XposedBridge доступен в процессе только если LSPosed внедрил в него модули. */
    fun moduleActiveInThisProcess(): Boolean = try {
        Class.forName("de.robv.android.xposed.XposedBridge")
        true
    } catch (t: Throwable) {
        false
    }

    private fun runSu(command: String): String? = try {
        val process = ProcessBuilder("su", "-c", command).redirectErrorStream(true).start()
        val output = process.inputStream.bufferedReader().use { it.readText() }
        val finished = process.waitFor(TIMEOUT_SECONDS, TimeUnit.SECONDS)
        if (finished && process.exitValue() == 0) output else null
    } catch (t: Throwable) {
        null
    }
}
