package cu.flordeloto.clientas.sync

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import cu.flordeloto.clientas.data.BookingApi
import cu.flordeloto.clientas.data.ClientasDatabase
import cu.flordeloto.clientas.data.LocalCrypto
import cu.flordeloto.clientas.data.PermanentBookingException

class BookingSyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val dao = ClientasDatabase.get(applicationContext).dao()
        return try {
            for (item in dao.pendingBookings()) {
                try {
                    BookingApi.send(LocalCrypto.decrypt(item.encryptedPayload))
                    dao.updateBooking(item.id, "sent", null)
                } catch (e: PermanentBookingException) {
                    dao.updateBooking(item.id, "rejected", e.message)
                }
            }
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }
}

object BookingSync {
    fun enqueue(context: Context) {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val request = OneTimeWorkRequestBuilder<BookingSyncWorker>()
            .setConstraints(constraints)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            "fl-clientas-booking-sync",
            ExistingWorkPolicy.APPEND_OR_REPLACE,
            request
        )
    }
}
