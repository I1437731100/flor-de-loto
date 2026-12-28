package cu.flordeloto.clientas

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.flordeloto.clientas.data.BookingApi
import cu.flordeloto.clientas.data.BookingPayload
import cu.flordeloto.clientas.data.BookingEntity
import cu.flordeloto.clientas.data.ClientasDatabase
import cu.flordeloto.clientas.data.LocalCrypto
import cu.flordeloto.clientas.sync.BookingSync
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.UUID

private val Ink = Color(0xFF0B0710)
private val Panel = Color(0xFF21152D)
private val Gold = Color(0xFFD4AF6A)
private val Cream = Color(0xFFF5E6C8)
private val Muted = Color(0xFFB7A3C9)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(
                background = Ink,
                surface = Panel,
                primary = Gold,
                onPrimary = Ink,
                onBackground = Cream,
                onSurface = Cream,
                secondary = Muted
            )) {
                Surface(modifier = Modifier.fillMaxSize(), color = Ink) {
                    ClientasScreen()
                }
            }
        }
    }
}

@Composable
private fun ClientasScreen() {
    val context = LocalContext.current
    val dao = remember { ClientasDatabase.get(context).dao() }
    val scope = rememberCoroutineScope()
    val services by dao.observeServices().collectAsState(initial = emptyList())
    val bookings by dao.observeBookings().collectAsState(initial = emptyList())

    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var date by remember { mutableStateOf("") }
    var time by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf("") }
    var serviceId by remember { mutableStateOf("") }
    var serviceName by remember { mutableStateOf("Selecciona un servicio") }
    var serviceMenu by remember { mutableStateOf(false) }
    var consent by remember { mutableStateOf(false) }
    var loadingServices by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        loadingServices = true
        try {
            val latest = BookingApi.loadServices()
            dao.clearServices()
            dao.putServices(latest)
        } catch (_: Exception) {
            message = "No se pudo actualizar el catálogo. Se muestran los servicios guardados en este teléfono."
        } finally {
            loadingServices = false
        }
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("FLOR DE LOTO", color = Gold, fontSize = 12.sp, letterSpacing = 3.sp, fontWeight = FontWeight.Bold)
            Text("Mi Flor de Loto", color = Cream, fontSize = 30.sp, fontWeight = FontWeight.SemiBold)
            Text("Servicios y reservas", color = Muted, fontSize = 15.sp)
        }

        Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(18.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Web pública", color = Cream, fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
                Text("Consulta información, servicios y novedades del salón.", color = Muted)
                Button(
                    onClick = {
                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://flor-de-loto-d0q.pages.dev/")))
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Gold, contentColor = Ink)
                ) { Text("Abrir Flor de Loto") }
            }
        }

        Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(18.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Solicitar cita", color = Cream, fontWeight = FontWeight.SemiBold, fontSize = 20.sp)
                Text("La solicitud no confirma una cita. El salón debe revisar y aprobar la disponibilidad.", color = Muted, fontSize = 13.sp)
                OutlinedTextField(name, { name = it }, Modifier.fillMaxWidth(), label = { Text("Nombre y apellidos") }, singleLine = true)
                OutlinedTextField(phone, { phone = it }, Modifier.fillMaxWidth(), label = { Text("Teléfono") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), singleLine = true)
                OutlinedTextField(email, { email = it }, Modifier.fillMaxWidth(), label = { Text("Correo (opcional)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), singleLine = true)

                Box {
                    OutlinedButton(onClick = { serviceMenu = true }, modifier = Modifier.fillMaxWidth()) {
                        Text(if (serviceId.isBlank()) serviceName else serviceName, color = Cream)
                    }
                    DropdownMenu(expanded = serviceMenu, onDismissRequest = { serviceMenu = false }) {
                        services.forEach { service ->
                            DropdownMenuItem(
                                text = { Text(service.name) },
                                onClick = {
                                    serviceId = service.id
                                    serviceName = service.name
                                    serviceMenu = false
                                }
                            )
                        }
                    }
                }
                if (loadingServices) Row(verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(modifier = Modifier.height(18.dp), strokeWidth = 2.dp)
                    Text(" Actualizando servicios…", color = Muted, fontSize = 12.sp)
                }
                OutlinedTextField(date, { date = it }, Modifier.fillMaxWidth(), label = { Text("Fecha preferida (AAAA-MM-DD)") }, singleLine = true)
                OutlinedTextField(time, { time = it }, Modifier.fillMaxWidth(), label = { Text("Hora preferida (HH:MM, opcional)") }, singleLine = true)
                OutlinedTextField(notes, { notes = it }, Modifier.fillMaxWidth(), label = { Text("Notas (opcional)") }, minLines = 2)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = consent, onCheckedChange = { consent = it })
                    Text("Acepto el uso de mis datos para gestionar la solicitud.", color = Muted, fontSize = 12.sp)
                }
                Button(
                    onClick = {
                        if (name.isBlank() || phone.isBlank() || serviceId.isBlank() || date.isBlank() || !consent) {
                            message = "Completa nombre, teléfono, servicio, fecha y consentimiento."
                        } else {
                            sending = true
                            message = ""
                            scope.launch {
                                try {
                                    val id = UUID.randomUUID().toString()
                                    val payload = BookingPayload(id, name.trim(), phone.trim(), email.trim(), serviceId, date.trim(), time.trim(), notes.trim(), true)
                                    val json = payload.toJson().toString()
                                    withContext(Dispatchers.IO) {
                                        dao.putBooking(BookingEntity(id = id, encryptedPayload = LocalCrypto.encrypt(json)))
                                    }
                                    BookingSync.enqueue(context)
                                    message = "Solicitud guardada de forma segura en este teléfono. Queda pendiente de confirmación del servidor."
                                    name = ""; phone = ""; email = ""; date = ""; time = ""; notes = ""; consent = false
                                    serviceId = ""; serviceName = "Selecciona un servicio"
                                } catch (e: Exception) {
                                    message = "No se pudo guardar la solicitud: ${e.message ?: "error local"}"
                                } finally {
                                    sending = false
                                }
                            }
                        }
                    },
                    enabled = !sending,
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = Gold, contentColor = Ink)
                ) {
                    if (sending) CircularProgressIndicator(modifier = Modifier.height(18.dp), strokeWidth = 2.dp)
                    else Text("Guardar y enviar solicitud")
                }
                if (message.isNotBlank()) Text(message, color = Cream, fontSize = 13.sp)
            }
        }

        Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(18.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Estado de solicitudes", color = Cream, fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
                val pending = bookings.count { it.state == "pending" }
                val sent = bookings.count { it.state == "sent" }
                Text("Pendientes de sincronizar: $pending", color = Muted)
                Text("Recibidas por el servidor: $sent", color = Muted)
                if (pending > 0) {
                    OutlinedButton(onClick = { BookingSync.enqueue(context) }) { Text("Reintentar sincronización") }
                }
            }
        }

        Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(18.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Sala VIP", color = Cream, fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
                Text("El acceso VIP y las ventajas de fidelización continúan pendientes de habilitación y validación. No se solicitan credenciales en esta versión.", color = Muted, fontSize = 13.sp)
            }
        }

        Spacer(Modifier.height(10.dp))
        Text("Flor de Loto · Desarrollo digital por Portela Digital Solutions", color = Muted, fontSize = 11.sp)
    }
}
