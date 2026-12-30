package go.meethour.io.sdktest.pages

import android.content.res.ColorStateList
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import androidx.annotation.DrawableRes
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.ui.Page
import java.util.Locale

/** More: every other page of the web examples, grouped as in the web sidebar. */
class MorePage(activity: MainActivity) : Page(activity) {
    override val title get() = "More"
    override val subtitle get() = "People, content, insights, webinars, your account and developer tools."
    override val icon get() = R.drawable.ic_more_horiz
    override val needsConnection get() = false

    override fun build(body: LinearLayout) {
        group(
            body, "People",
            Item(R.drawable.ic_people, "Contacts", "People you can invite to meetings.") { ContactsPage(activity) },
            Item(R.drawable.ic_person, "Hosts", "Licensed hosts and what they may do.") { HostsPage(activity) },
        )
        group(
            body, "Content",
            Item(R.drawable.ic_video_library, "Recordings", "Cloud recordings of your meetings.") { RecordingsPage(activity) },
            Item(R.drawable.ic_description, "Transcriptions", "Meeting transcripts and your quota.") { TranscriptionsPage(activity) },
        )
        group(
            body, "Insights",
            Item(R.drawable.ic_bar_chart, "Analytics", "How your meetings are used.") { AnalyticsPage(activity) },
        )
        group(
            body, "Webinars",
            Item(R.drawable.ic_live_tv, "Webinars", "Registration, panelists and an audience.") { WebinarsPage(activity) },
        )
        group(
            body, "Account",
            Item(R.drawable.ic_credit_card, "Subscription", "Your plan, licences and billing.") { SubscriptionPage(activity) },
            Item(R.drawable.ic_notifications, "Notifications", "What Meet Hour has told you.") { NotificationsPage(activity) },
        )
        group(
            body, "Developer",
            Item(R.drawable.ic_swap_horiz, "Webhooks", "Events Meet Hour sends to your backend.") { WebhooksPage(activity) },
            Item(R.drawable.ic_code, "API Explorer", "Call any endpoint, see the raw response.") { ExplorerPage(activity) },
            Item(R.drawable.ic_settings, "Settings", "Your token backend.") { SettingsPage(activity) },
        )
    }

    private class Item(@param:DrawableRes val icon: Int, val title: String, val subtitle: String, val page: () -> Page)

    private fun group(body: LinearLayout, label: String, vararg items: Item) {
        ui.label(body, label.uppercase(Locale.ROOT)).setPadding(ui.dp(4), 0, 0, ui.dp(6))
        val list = ui.listCard(body)
        for (it in items) {
            val chip = FrameLayout(activity)
            chip.background = roundedSoft()
            val iv = ImageView(activity)
            iv.setImageResource(it.icon)
            iv.imageTintList = ColorStateList.valueOf(ui.color(R.color.mh_primary))
            chip.addView(iv, FrameLayout.LayoutParams(ui.dp(22), ui.dp(22), Gravity.CENTER))
            chip.layoutParams = LinearLayout.LayoutParams(ui.dp(40), ui.dp(40))
            val chevron = ImageView(activity)
            chevron.setImageResource(R.drawable.ic_chevron_right)
            chevron.imageTintList = ColorStateList.valueOf(ui.color(R.color.mh_placeholder))
            val row = ui.listRow(list, chip, it.title, it.subtitle, null, listOf(chevron))
            row.setOnClickListener { _ -> activity.open(it.page()) }
        }
    }

    private fun roundedSoft() = GradientDrawable().apply {
        setColor(ui.color(R.color.mh_primary_soft))
        cornerRadius = ui.dp(10).toFloat()
    }
}
