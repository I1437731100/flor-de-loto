package cu.flordeloto.clientas.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "booking_queue")
data class BookingEntity(
    @PrimaryKey val id: String,
    val encryptedPayload: String,
    val state: String = "pending",
    val createdAt: Long = System.currentTimeMillis(),
    val lastError: String? = null
)

@Entity(tableName = "public_services")
data class ServiceEntity(
    @PrimaryKey val id: String,
    val name: String,
    val active: Boolean = true
)

@Dao
interface ClientasDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun putBooking(item: BookingEntity)

    @Query("SELECT * FROM booking_queue WHERE state = 'pending' ORDER BY createdAt")
    suspend fun pendingBookings(): List<BookingEntity>

    @Query("SELECT * FROM booking_queue ORDER BY createdAt DESC")
    fun observeBookings(): Flow<List<BookingEntity>>

    @Query("UPDATE booking_queue SET state = :state, lastError = :error WHERE id = :id")
    suspend fun updateBooking(id: String, state: String, error: String? = null)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun putServices(items: List<ServiceEntity>)

    @Query("SELECT * FROM public_services WHERE active = 1 ORDER BY name")
    fun observeServices(): Flow<List<ServiceEntity>>

    @Query("DELETE FROM public_services")
    suspend fun clearServices()
}

@Database(entities = [BookingEntity::class, ServiceEntity::class], version = 1, exportSchema = true)
abstract class ClientasDatabase : RoomDatabase() {
    abstract fun dao(): ClientasDao

    companion object {
        @Volatile private var instance: ClientasDatabase? = null
        fun get(context: Context): ClientasDatabase =
            instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    ClientasDatabase::class.java,
                    "flor-loto-clientas.db"
                ).build().also { instance = it }
            }
    }
}
