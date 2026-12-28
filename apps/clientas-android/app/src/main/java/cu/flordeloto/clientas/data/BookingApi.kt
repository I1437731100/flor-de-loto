package cu.flordeloto.clientas.data

import cu.flordeloto.clientas.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

data class BookingPayload(
    val id: String,
    val customerName: String,
    val phone: String,
    val email: String,
    val serviceId: String,
    val preferredDate: String,
    val preferredTime: String,
    val notes: String,
    val consent: Boolean
) {
    fun toJson() = JSONObject().apply {
        put("client_request_id", id)
        put("customer_name", customerName)
        put("phone", phone)
        put("email", email)
        put("service_id", serviceId)
        put("preferred_date", preferredDate)
        put("preferred_time", preferredTime)
        put("notes", notes)
        put("consent", consent)
    }
}

object BookingApi {
    private val base = BuildConfig.FL_API_BASE.trimEnd('/')

    suspend fun loadServices(): List<ServiceEntity> = withContext(Dispatchers.IO) {
        val connection = open("/public/services", "GET")
        try {
            val code = connection.responseCode
            val body = read(connection, code)
            if (code !in 200..299) throw IOException("No se pudo cargar el catálogo (HTTP $code)")
            val rows = JSONObject(body).optJSONArray("services") ?: JSONArray()
            buildList {
                for (i in 0 until rows.length()) {
                    val row = rows.getJSONObject(i)
                    val activeValue = row.opt("active")
                    val active = when (activeValue) {
                        is Boolean -> activeValue
                        is Number -> activeValue.toInt() != 0
                        else -> true
                    }
                    if (active) {
                        val id = row.optString("id")
                        val name = row.optString("name")
                        if (id.isNotBlank() && name.isNotBlank()) add(ServiceEntity(id, name))
                    }
                }
            }
        } finally {
            connection.disconnect()
        }
    }

    suspend fun send(payload: String) = withContext(Dispatchers.IO) {
        val connection = open("/public/booking-requests", "POST")
        try {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            connection.setRequestProperty("Accept", "application/json")
            connection.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val body = read(connection, code)
            when {
                code in 200..299 -> Unit
                code == 429 || code >= 500 -> throw IOException("El servidor está temporalmente ocupado (HTTP $code)")
                else -> throw PermanentBookingException("El servidor rechazó la solicitud (HTTP $code): $body")
            }
        } finally {
            connection.disconnect()
        }
    }

    private fun open(path: String, method: String): HttpURLConnection {
        val connection = URL(base + path).openConnection() as HttpURLConnection
        connection.requestMethod = method
        connection.connectTimeout = 12_000
        connection.readTimeout = 15_000
        connection.setRequestProperty("Accept", "application/json")
        return connection
    }

    private fun read(connection: HttpURLConnection, code: Int): String {
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        return stream?.bufferedReader()?.use { it.readText() }.orEmpty()
    }
}

class PermanentBookingException(message: String) : Exception(message)
