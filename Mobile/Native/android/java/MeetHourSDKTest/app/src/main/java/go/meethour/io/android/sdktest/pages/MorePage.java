package go.meethour.io.android.sdktest.pages;

import android.content.res.ColorStateList;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;

import java.util.Collections;
import java.util.function.Supplier;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.ui.Page;

/** More: every other page of the web examples, grouped as in the web sidebar. */
public class MorePage extends Page {
    public MorePage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "More";
    }

    @Override
    public String subtitle() {
        return "People, content, insights, webinars, your account and developer tools.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_more_horiz;
    }

    @Override
    protected boolean needsConnection() {
        return false;
    }

    @Override
    protected void build(LinearLayout body) {
        group(body, "People",
                item(R.drawable.ic_people, "Contacts", "People you can invite to meetings.", () -> new ContactsPage(activity)),
                item(R.drawable.ic_person, "Hosts", "Licensed hosts and what they may do.", () -> new HostsPage(activity)));
        group(body, "Content",
                item(R.drawable.ic_video_library, "Recordings", "Cloud recordings of your meetings.", () -> new RecordingsPage(activity)),
                item(R.drawable.ic_description, "Transcriptions", "Meeting transcripts and your quota.", () -> new TranscriptionsPage(activity)));
        group(body, "Insights",
                item(R.drawable.ic_bar_chart, "Analytics", "How your meetings are used.", () -> new AnalyticsPage(activity)));
        group(body, "Webinars",
                item(R.drawable.ic_live_tv, "Webinars", "Registration, panelists and an audience.", () -> new WebinarsPage(activity)));
        group(body, "Account",
                item(R.drawable.ic_credit_card, "Subscription", "Your plan, licences and billing.", () -> new SubscriptionPage(activity)),
                item(R.drawable.ic_notifications, "Notifications", "What Meet Hour has told you.", () -> new NotificationsPage(activity)));
        group(body, "Developer",
                item(R.drawable.ic_swap_horiz, "Webhooks", "Events Meet Hour sends to your backend.", () -> new WebhooksPage(activity)),
                item(R.drawable.ic_code, "API Explorer", "Call any endpoint, see the raw response.", () -> new ExplorerPage(activity)),
                item(R.drawable.ic_settings, "Settings", "Your token backend.", () -> new SettingsPage(activity)));
    }

    private static final class Item {
        final int icon;
        final String title;
        final String subtitle;
        final Supplier<Page> page;

        Item(int icon, String title, String subtitle, Supplier<Page> page) {
            this.icon = icon;
            this.title = title;
            this.subtitle = subtitle;
            this.page = page;
        }
    }

    private Item item(int icon, String title, String subtitle, Supplier<Page> page) {
        return new Item(icon, title, subtitle, page);
    }

    private void group(LinearLayout body, String label, Item... items) {
        ui.label(body, label.toUpperCase(java.util.Locale.ROOT)).setPadding(ui.dp(4), 0, 0, ui.dp(6));
        LinearLayout list = ui.listCard(body);
        for (Item it : items) {
            FrameLayout chip = new FrameLayout(activity);
            chip.setBackground(roundedSoft());
            ImageView iv = new ImageView(activity);
            iv.setImageResource(it.icon);
            iv.setImageTintList(ColorStateList.valueOf(ui.color(R.color.mh_primary)));
            chip.addView(iv, new FrameLayout.LayoutParams(ui.dp(22), ui.dp(22), android.view.Gravity.CENTER));
            chip.setLayoutParams(new LinearLayout.LayoutParams(ui.dp(40), ui.dp(40)));
            ImageView chevron = new ImageView(activity);
            chevron.setImageResource(R.drawable.ic_chevron_right);
            chevron.setImageTintList(ColorStateList.valueOf(ui.color(R.color.mh_placeholder)));
            LinearLayout row = ui.listRow(list, chip, it.title, it.subtitle, null, Collections.singletonList(chevron));
            row.setOnClickListener(v -> activity.open(it.page.get()));
        }
    }

    private android.graphics.drawable.GradientDrawable roundedSoft() {
        android.graphics.drawable.GradientDrawable d = new android.graphics.drawable.GradientDrawable();
        d.setColor(ui.color(R.color.mh_primary_soft));
        d.setCornerRadius(ui.dp(10));
        return d;
    }
}
