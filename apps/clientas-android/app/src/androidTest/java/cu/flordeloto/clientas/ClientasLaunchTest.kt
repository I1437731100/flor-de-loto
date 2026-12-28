package cu.flordeloto.clientas

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.rule.ActivityTestRule
import androidx.test.platform.app.InstrumentationRegistry
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.onNodeWithText
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ClientasLaunchTest {
    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    @Test
    fun nativeHomeAndBookingFormAreVisible() {
        composeRule.onNodeWithText("Mi Flor de Loto").assertIsDisplayed()
        composeRule.onNodeWithText("Solicitar cita").assertIsDisplayed()
        composeRule.onNodeWithText("Sala VIP").assertIsDisplayed()
    }
}
