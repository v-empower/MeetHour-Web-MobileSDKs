package go.meethour.io.android.sdktest.ui;

import android.app.DatePickerDialog;
import android.app.TimePickerDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.PopupMenu;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.ColorRes;
import androidx.annotation.DrawableRes;
import androidx.appcompat.app.AlertDialog;
import androidx.core.content.ContextCompat;

import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.checkbox.MaterialCheckBox;
import com.google.android.material.chip.Chip;
import com.google.android.material.chip.ChipGroup;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.android.material.materialswitch.MaterialSwitch;
import com.google.android.material.progressindicator.CircularProgressIndicator;
import com.google.android.material.tabs.TabLayout;
import com.google.android.material.textfield.MaterialAutoCompleteTextView;
import com.google.android.material.textfield.TextInputEditText;
import com.google.android.material.textfield.TextInputLayout;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import go.meethour.io.android.sdktest.R;

/**
 * Builds the Meet Hour components in code: header cards, cards, badges, alerts, key/value rows, fields, tabs. Every
 * page uses these, so the pages read as a list of what they show.
 */
public final class Ui {
    public enum Kind { PRIMARY, SUCCESS, WARNING, DANGER, VIOLET, INFO, MUTED }

    public enum Style { FILLED, OUTLINED, TEXT, DANGER }

    private final Context context;
    private final float density;

    public Ui(Context context) {
        this.context = context;
        this.density = context.getResources().getDisplayMetrics().density;
    }

    public Context context() {
        return context;
    }

    public int dp(int value) {
        return Math.round(value * density);
    }

    public int color(@ColorRes int res) {
        return ContextCompat.getColor(context, res);
    }

    private static LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private GradientDrawable rounded(int fill, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(radiusDp));
        return d;
    }

    public LinearLayout column() {
        LinearLayout l = new LinearLayout(context);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    public LinearLayout row() {
        LinearLayout l = new LinearLayout(context);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    /** Adds a view with match_parent width, top margin in dp. */
    public <T extends View> T add(ViewGroup parent, T view, int topMarginDp) {
        LinearLayout.LayoutParams lp = matchWrap();
        lp.topMargin = dp(topMarginDp);
        parent.addView(view, lp);
        return view;
    }

    // ---- text ----

    public TextView text(ViewGroup parent, CharSequence value) {
        TextView t = new TextView(context);
        t.setText(value);
        t.setTextColor(color(R.color.mh_text));
        t.setTextSize(15);
        t.setLineSpacing(0, 1.15f);
        if (parent != null) {
            add(parent, t, 0);
        }
        return t;
    }

    public TextView muted(ViewGroup parent, CharSequence value) {
        TextView t = text(parent, value);
        t.setTextColor(color(R.color.mh_muted));
        t.setTextSize(14);
        return t;
    }

    public TextView title(ViewGroup parent, CharSequence value) {
        TextView t = text(parent, value);
        t.setTextSize(18);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setAccessibilityHeading(true);
        ((ViewGroup.MarginLayoutParams) t.getLayoutParams()).bottomMargin = dp(8);
        return t;
    }

    public TextView label(ViewGroup parent, CharSequence value) {
        TextView t = text(parent, value);
        t.setTextSize(13);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(color(R.color.mh_muted));
        ((ViewGroup.MarginLayoutParams) t.getLayoutParams()).topMargin = dp(12);
        return t;
    }

    // ---- cards ----

    /** A white card; returns its body, where the content goes. */
    public LinearLayout card(ViewGroup parent, String title) {
        MaterialCardView card = new MaterialCardView(context, null, com.google.android.material.R.attr.materialCardViewOutlinedStyle);
        card.setRadius(dp(16));
        card.setCardBackgroundColor(color(R.color.mh_card));
        card.setStrokeColor(color(R.color.mh_border));
        card.setStrokeWidth(dp(1));
        card.setCardElevation(0);
        LinearLayout body = column();
        body.setPadding(dp(16), dp(16), dp(16), dp(16));
        card.addView(body, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        LinearLayout.LayoutParams lp = matchWrap();
        lp.bottomMargin = dp(16);
        parent.addView(card, lp);
        if (title != null && !title.isEmpty()) {
            title(body, title);
        }
        return body;
    }

    /** A card with no padding, for lists whose rows run edge to edge. */
    public LinearLayout listCard(ViewGroup parent) {
        LinearLayout body = card(parent, null);
        body.setPadding(0, dp(4), 0, dp(4));
        return body;
    }

    /** The white header card every page starts with: a 48 dp primary chip with the icon, title and subtitle. */
    public View headerCard(ViewGroup parent, @DrawableRes int icon, String title, String subtitle) {
        LinearLayout body = card(parent, null);
        LinearLayout r = row();
        body.addView(r, matchWrap());
        FrameLayout chip = new FrameLayout(context);
        chip.setBackground(rounded(color(R.color.mh_primary), 12));
        ImageView iv = new ImageView(context);
        iv.setImageResource(icon);
        iv.setImageTintList(ColorStateList.valueOf(0xFFFFFFFF));
        FrameLayout.LayoutParams ilp = new FrameLayout.LayoutParams(dp(26), dp(26), Gravity.CENTER);
        chip.addView(iv, ilp);
        r.addView(chip, new LinearLayout.LayoutParams(dp(48), dp(48)));
        LinearLayout texts = column();
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        tlp.leftMargin = dp(14);
        r.addView(texts, tlp);
        TextView t = text(texts, title);
        t.setTextSize(22);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setAccessibilityHeading(true);
        muted(texts, subtitle).setPadding(0, dp(2), 0, 0);
        return body;
    }

    /** Numbered section title of the Schedule form: "1  Basics". */
    public void section(ViewGroup parent, int number, String title) {
        LinearLayout r = row();
        add(parent, r, 0);
        TextView n = new TextView(context);
        n.setText(String.valueOf(number));
        n.setTextColor(0xFFFFFFFF);
        n.setTypeface(Typeface.DEFAULT_BOLD);
        n.setGravity(Gravity.CENTER);
        n.setBackground(rounded(color(R.color.mh_primary), 14));
        r.addView(n, new LinearLayout.LayoutParams(dp(28), dp(28)));
        TextView t = new TextView(context);
        t.setText(title);
        t.setTextSize(18);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(color(R.color.mh_text));
        t.setAccessibilityHeading(true);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.leftMargin = dp(10);
        r.addView(t, lp);
    }

    // ---- badges and alerts ----

    private int[] kindColors(Kind kind) {
        switch (kind) {
            case SUCCESS:
                return new int[] {color(R.color.mh_success_soft), color(R.color.mh_success)};
            case WARNING:
                return new int[] {color(R.color.mh_warning_soft), color(R.color.mh_warning)};
            case DANGER:
                return new int[] {color(R.color.mh_danger_soft), color(R.color.mh_danger)};
            case VIOLET:
                return new int[] {color(R.color.mh_violet_soft), color(R.color.mh_violet)};
            case MUTED:
                return new int[] {color(R.color.mh_divider), color(R.color.mh_muted)};
            case INFO:
                return new int[] {color(R.color.mh_light), color(R.color.mh_deep)};
            default:
                return new int[] {color(R.color.mh_primary_soft), color(R.color.mh_primary)};
        }
    }

    public TextView badge(String label, Kind kind) {
        int[] c = kindColors(kind);
        TextView t = new TextView(context);
        t.setText(label);
        t.setTextSize(12);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(c[1]);
        t.setBackground(rounded(c[0], 999));
        t.setPadding(dp(8), dp(3), dp(8), dp(3));
        t.setSingleLine(true);
        return t;
    }

    /** The API's message in a coloured box: danger for errors, warning for plan limits, info notices in primarySoft. */
    public LinearLayout alert(ViewGroup parent, String message, Kind kind) {
        int bg;
        int fg;
        switch (kind) {
            case WARNING:
                bg = color(R.color.mh_warning_soft);
                fg = color(R.color.mh_warning);
                break;
            case SUCCESS:
                bg = color(R.color.mh_success_soft);
                fg = color(R.color.mh_success);
                break;
            case INFO:
            case PRIMARY:
                bg = color(R.color.mh_primary_soft);
                fg = color(R.color.mh_primary);
                break;
            default:
                bg = color(R.color.mh_danger_soft);
                fg = color(R.color.mh_danger);
        }
        LinearLayout box = column();
        box.setBackground(rounded(bg, 10));
        box.setPadding(dp(12), dp(12), dp(12), dp(12));
        TextView t = text(box, message);
        t.setTextColor(fg);
        t.setTextIsSelectable(true);
        LinearLayout.LayoutParams lp = matchWrap();
        lp.bottomMargin = dp(16);
        parent.addView(box, lp);
        return box;
    }

    // ---- flows of buttons, badges and chips ----

    /** A wrapping row (buttons, badges, chips). */
    public ChipGroup flow(ViewGroup parent) {
        ChipGroup g = new ChipGroup(context);
        g.setChipSpacingHorizontal(dp(8));
        g.setChipSpacingVertical(dp(8));
        if (parent != null) {
            add(parent, g, 8);
        }
        return g;
    }

    public MaterialButton button(ViewGroup parent, String label, Style style, View.OnClickListener onClick) {
        MaterialButton b;
        switch (style) {
            case OUTLINED:
                b = new MaterialButton(context, null, com.google.android.material.R.attr.materialButtonOutlinedStyle);
                break;
            case TEXT:
                b = new MaterialButton(context, null, androidx.appcompat.R.attr.borderlessButtonStyle);
                break;
            case DANGER:
                b = new MaterialButton(context, null, com.google.android.material.R.attr.materialButtonOutlinedStyle);
                b.setTextColor(color(R.color.mh_danger));
                b.setStrokeColor(ColorStateList.valueOf(color(R.color.mh_danger_soft)));
                break;
            default:
                b = new MaterialButton(context);
                b.setBackgroundTintList(ColorStateList.valueOf(color(R.color.mh_primary)));
        }
        b.setText(label);
        b.setCornerRadius(dp(10));
        b.setAllCaps(false);
        b.setOnClickListener(onClick);
        if (parent instanceof ChipGroup) {
            parent.addView(b, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        } else if (parent != null) {
            add(parent, b, 8);
        }
        return b;
    }

    /** A filter chip (meeting tools, options). */
    public Chip chip(ChipGroup parent, String label, boolean checked, @ColorRes int soft, @ColorRes int strong) {
        Chip c = new Chip(context, null, com.google.android.material.R.attr.chipStyle);
        c.setText(label);
        c.setCheckable(true);
        c.setChecked(checked);
        c.setChipMinHeight(dp(32));
        int[][] states = {{android.R.attr.state_checked}, {}};
        c.setChipBackgroundColor(new ColorStateList(states, new int[] {color(soft), color(R.color.mh_card)}));
        c.setTextColor(new ColorStateList(states, new int[] {color(strong), color(R.color.mh_muted)}));
        c.setChipStrokeColor(new ColorStateList(states, new int[] {color(strong), color(R.color.mh_border)}));
        c.setChipStrokeWidth(dp(1));
        c.setCheckedIconTint(ColorStateList.valueOf(color(strong)));
        parent.addView(c);
        return c;
    }

    // ---- key / value ----

    /** A label / value row like .mh-kv. Long-press copies the value. */
    public void kv(ViewGroup parent, String label, String value) {
        LinearLayout r = row();
        r.setGravity(Gravity.TOP);
        // Without this the value aligns its baseline with a Copy button and is pushed out of the row.
        r.setBaselineAligned(false);
        r.setPadding(0, dp(6), 0, dp(6));
        add(parent, r, 0);
        TextView l = new TextView(context);
        l.setText(label);
        l.setTextSize(14);
        l.setTextColor(color(R.color.mh_muted));
        r.addView(l, new LinearLayout.LayoutParams(dp(130), ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView v = new TextView(context);
        v.setText(value == null || value.isEmpty() ? "—" : value);
        v.setTextSize(14);
        v.setTextColor(color(R.color.mh_text));
        v.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        v.setTextIsSelectable(true);
        // Long links have no spaces: let them break anywhere.
        v.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_SIMPLE);
        r.addView(v, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
    }

    /** A key / value row with a Copy button. */
    public void kvCopy(ViewGroup parent, String label, String value) {
        kv(parent, label, value);
        if (value != null && !value.isEmpty()) {
            LinearLayout r = (LinearLayout) parent.getChildAt(parent.getChildCount() - 1);
            MaterialButton copy = button(null, "Copy", Style.TEXT, v -> copy(label, value));
            copy.setMinWidth(0);
            copy.setMinimumWidth(0);
            copy.setPadding(dp(8), 0, dp(8), 0);
            r.addView(copy, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(36)));
        }
    }

    public void copy(String label, String value) {
        ClipboardManager cm = (ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE);
        cm.setPrimaryClip(ClipData.newPlainText(label, value));
        toast("Copied");
    }

    // ---- lists ----

    /**
     * A list row: optional leading view, title, subtitle, a line of badges and trailing actions. Returns the row so
     * callers can add a click listener.
     */
    public LinearLayout listRow(ViewGroup parent, View leading, String title, String subtitle, List<View> badges, List<View> trailing) {
        LinearLayout r = row();
        r.setPadding(dp(16), dp(12), dp(8), dp(12));
        r.setMinimumHeight(dp(56));
        r.setBackgroundResource(outValue(android.R.attr.selectableItemBackground));
        if (leading != null) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.rightMargin = dp(12);
            r.addView(leading, lp);
        }
        LinearLayout texts = column();
        r.addView(texts, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        TextView t = text(texts, title);
        t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        if (subtitle != null && !subtitle.isEmpty()) {
            TextView s = muted(texts, subtitle);
            s.setMaxLines(3);
            s.setEllipsize(TextUtils.TruncateAt.END);
        }
        if (badges != null && !badges.isEmpty()) {
            ChipGroup g = flow(texts);
            ((ViewGroup.MarginLayoutParams) g.getLayoutParams()).topMargin = dp(4);
            g.setChipSpacingVertical(dp(4));
            for (View b : badges) {
                g.addView(b);
            }
        }
        if (trailing != null) {
            for (View v : trailing) {
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.leftMargin = dp(4);
                r.addView(v, lp);
            }
        }
        // A hairline between consecutive rows.
        if (parent.getChildCount() > 0 && "row".equals(parent.getChildAt(parent.getChildCount() - 1).getTag())) {
            divider(parent);
        }
        r.setTag("row");
        parent.addView(r, matchWrap());
        return r;
    }

    private int outValue(int attr) {
        android.util.TypedValue tv = new android.util.TypedValue();
        context.getTheme().resolveAttribute(attr, tv, true);
        return tv.resourceId;
    }

    public void divider(ViewGroup parent) {
        View d = new View(context);
        d.setBackgroundColor(color(R.color.mh_divider));
        parent.addView(d, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1))));
    }

    /** A round avatar with initials. */
    public TextView avatar(String initials) {
        TextView t = new TextView(context);
        t.setText(initials);
        t.setGravity(Gravity.CENTER);
        t.setTextColor(color(R.color.mh_primary));
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setBackground(rounded(color(R.color.mh_primary_soft), 20));
        t.setLayoutParams(new LinearLayout.LayoutParams(dp(40), dp(40)));
        t.setWidth(dp(40));
        t.setHeight(dp(40));
        return t;
    }

    /** "⋮" button opening a menu of actions. Each item is {label, Runnable}; labels starting with "!" are destructive. */
    public View menuButton(String description, Object... items) {
        MaterialButton b = new MaterialButton(context, null, androidx.appcompat.R.attr.borderlessButtonStyle);
        b.setIconResource(R.drawable.ic_more_vert);
        b.setIconTint(ColorStateList.valueOf(color(R.color.mh_muted)));
        b.setIconPadding(0);
        b.setPadding(dp(8), 0, dp(8), 0);
        b.setMinWidth(dp(40));
        b.setMinimumWidth(dp(40));
        b.setContentDescription(description);
        b.setOnClickListener(v -> {
            PopupMenu menu = new PopupMenu(context, v);
            for (int i = 0; i + 1 < items.length; i += 2) {
                String label = (String) items[i];
                menu.getMenu().add(0, i, i, label.startsWith("!") ? label.substring(1) : label);
            }
            menu.setOnMenuItemClickListener(item -> {
                ((Runnable) items[item.getItemId() + 1]).run();
                return true;
            });
            menu.show();
        });
        return b;
    }

    public void empty(ViewGroup parent, String message) {
        TextView t = muted(parent, message);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(16), dp(28), dp(16), dp(28));
    }

    public void loading(ViewGroup parent) {
        FrameLayout f = new FrameLayout(context);
        CircularProgressIndicator p = new CircularProgressIndicator(context);
        p.setIndeterminate(true);
        p.setContentDescription("Loading");
        f.addView(p, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        f.setPadding(0, dp(24), 0, dp(24));
        add(parent, f, 0);
    }

    /** Monospace text on the dark code background. */
    public TextView code(ViewGroup parent, String text) {
        TextView t = new TextView(context);
        t.setText(text == null || text.isEmpty() ? "—" : text);
        t.setTypeface(Typeface.MONOSPACE);
        t.setTextSize(12);
        t.setTextColor(color(R.color.mh_code_text));
        t.setTextIsSelectable(true);
        t.setBackground(rounded(color(R.color.mh_code_background), 8));
        t.setPadding(dp(10), dp(10), dp(10), dp(10));
        t.setMaxLines(60);
        t.setEllipsize(TextUtils.TruncateAt.END);
        add(parent, t, 4);
        return t;
    }

    /** Stat tiles side by side: {label, value} pairs. */
    public void stats(ViewGroup parent, String... labelValue) {
        LinearLayout r = row();
        r.setGravity(Gravity.TOP);
        LinearLayout.LayoutParams rlp = matchWrap();
        rlp.bottomMargin = dp(16);
        parent.addView(r, rlp);
        for (int i = 0; i + 1 < labelValue.length; i += 2) {
            MaterialCardView card = new MaterialCardView(context, null, com.google.android.material.R.attr.materialCardViewOutlinedStyle);
            card.setRadius(dp(14));
            card.setStrokeColor(color(R.color.mh_border));
            card.setStrokeWidth(dp(1));
            card.setCardBackgroundColor(color(R.color.mh_card));
            LinearLayout body = column();
            body.setPadding(dp(12), dp(12), dp(12), dp(12));
            card.addView(body);
            TextView v = text(body, labelValue[i + 1] == null || labelValue[i + 1].isEmpty() ? "—" : labelValue[i + 1]);
            v.setTypeface(Typeface.DEFAULT_BOLD);
            v.setTextColor(color(R.color.mh_primary));
            // Numbers stay large; a word such as a plan name gets a smaller size so it doesn't break mid-word.
            v.setTextSize(v.getText().length() > 5 ? 16 : 22);
            v.setMaxLines(2);
            v.setEllipsize(TextUtils.TruncateAt.END);
            TextView l = muted(body, labelValue[i]);
            l.setTextSize(12);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1);
            if (i > 0) {
                lp.leftMargin = dp(8);
            }
            r.addView(card, lp);
        }
    }

    // ---- inputs ----

    public TextInputEditText field(ViewGroup parent, String hint, String value, int inputType) {
        TextInputLayout layout = (TextInputLayout) LayoutInflater.from(context).inflate(R.layout.field_text, parent, false);
        layout.setHint(hint);
        TextInputEditText input = layout.findViewById(R.id.input);
        input.setInputType(inputType);
        if ((inputType & InputType.TYPE_TEXT_FLAG_MULTI_LINE) != 0) {
            input.setMinLines(3);
            input.setGravity(Gravity.TOP | Gravity.START);
        }
        input.setText(value);
        parent.addView(layout);
        return input;
    }

    public TextInputEditText field(ViewGroup parent, String hint, String value) {
        return field(parent, hint, value, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
    }

    public static String value(TextView input) {
        return input.getText() == null ? "" : input.getText().toString().trim();
    }

    /** Keeps a page field in step with what is typed, so a redraw doesn't lose it. */
    public static <T extends TextView> T onText(T input, java.util.function.Consumer<String> setter) {
        input.addTextChangedListener(new android.text.TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {
            }

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
            }

            @Override
            public void afterTextChanged(android.text.Editable s) {
                setter.accept(s.toString().trim());
            }
        });
        return input;
    }

    /** A choice from a list: labels shown, values returned. */
    public static final class Dropdown {
        public final MaterialAutoCompleteTextView input;
        private final List<String> values;
        private final List<String> labels;
        private int selected;

        Dropdown(MaterialAutoCompleteTextView input, List<String> values, List<String> labels, int selected) {
            this.input = input;
            this.values = values;
            this.labels = labels;
            this.selected = selected;
        }

        public String value() {
            return selected >= 0 && selected < values.size() ? values.get(selected) : "";
        }

        public void select(String value) {
            int i = values.indexOf(value);
            if (i >= 0) {
                selected = i;
                input.setText(labels.get(i), false);
            }
        }

        public void setOnChange(Runnable r) {
            input.setOnItemClickListener((p, v, position, id) -> {
                selected = position;
                r.run();
            });
        }
    }

    public Dropdown dropdown(ViewGroup parent, String hint, List<String> values, List<String> labels, String selectedValue) {
        TextInputLayout layout = (TextInputLayout) LayoutInflater.from(context).inflate(R.layout.field_dropdown, parent, false);
        layout.setHint(hint);
        MaterialAutoCompleteTextView input = layout.findViewById(R.id.input);
        input.setAdapter(new ArrayAdapter<>(context, android.R.layout.simple_list_item_1, labels));
        int sel = Math.max(0, values.indexOf(selectedValue));
        if (!labels.isEmpty()) {
            input.setText(labels.get(sel), false);
        }
        Dropdown d = new Dropdown(input, values, labels, labels.isEmpty() ? -1 : sel);
        input.setOnItemClickListener((p, v, position, id) -> d.selected = position);
        parent.addView(layout);
        return d;
    }

    /** Dropdown whose values are its labels' keys: {"value", "Label", ...}. */
    public Dropdown dropdown(ViewGroup parent, String hint, String selected, String... valueLabel) {
        java.util.List<String> values = new java.util.ArrayList<>();
        java.util.List<String> labels = new java.util.ArrayList<>();
        for (int i = 0; i + 1 < valueLabel.length; i += 2) {
            values.add(valueLabel[i]);
            labels.add(valueLabel[i + 1]);
        }
        return dropdown(parent, hint, values, labels, selected);
    }

    public MaterialSwitch switchRow(ViewGroup parent, String label, boolean checked) {
        MaterialSwitch s = new MaterialSwitch(context);
        s.setText(label);
        s.setChecked(checked);
        s.setTextColor(color(R.color.mh_text));
        add(parent, s, 0);
        return s;
    }

    public MaterialCheckBox checkbox(ViewGroup parent, String label, boolean checked) {
        MaterialCheckBox c = new MaterialCheckBox(context);
        c.setText(label);
        c.setChecked(checked);
        c.setTextColor(color(R.color.mh_text));
        if (parent != null) {
            add(parent, c, 0);
        }
        return c;
    }

    /** Segmented tabs like .mh-tabs. */
    public TabLayout tabs(ViewGroup parent, String[] labels, int selected, java.util.function.IntConsumer onSelect) {
        TabLayout tabs = new TabLayout(context);
        tabs.setTabMode(TabLayout.MODE_SCROLLABLE);
        tabs.setBackground(rounded(color(R.color.mh_card), 12));
        tabs.setSelectedTabIndicatorColor(color(R.color.mh_primary));
        tabs.setTabTextColors(color(R.color.mh_muted), color(R.color.mh_primary));
        tabs.setTabRippleColor(ColorStateList.valueOf(color(R.color.mh_primary_soft)));
        for (String l : labels) {
            tabs.addTab(tabs.newTab().setText(l), false);
        }
        TabLayout.Tab tab = tabs.getTabAt(selected);
        if (tab != null) {
            tab.select();
            // A redraw builds a new strip: keep the selected tab in view.
            tabs.post(() -> tabs.setScrollPosition(selected, 0f, true));
        }
        tabs.addOnTabSelectedListener(new TabLayout.OnTabSelectedListener() {
            @Override
            public void onTabSelected(TabLayout.Tab t) {
                onSelect.accept(t.getPosition());
            }

            @Override
            public void onTabUnselected(TabLayout.Tab t) {
            }

            @Override
            public void onTabReselected(TabLayout.Tab t) {
            }
        });
        LinearLayout.LayoutParams lp = matchWrap();
        lp.bottomMargin = dp(16);
        parent.addView(tabs, lp);
        return tabs;
    }

    // ---- dialogs ----

    public void toast(String message) {
        Toast.makeText(context, message, Toast.LENGTH_LONG).show();
    }

    /** A confirm dialog that says what will happen. */
    public void confirm(String title, String message, String confirmLabel, boolean destructive, Runnable onConfirm) {
        AlertDialog d = new MaterialAlertDialogBuilder(context)
                .setTitle(title)
                .setMessage(message)
                .setNegativeButton("Cancel", null)
                .setPositiveButton(confirmLabel, (dialog, which) -> onConfirm.run())
                .show();
        if (destructive) {
            d.getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(color(R.color.mh_danger));
        }
    }

    /** A dialog holding a form; onSave returns false to keep it open. */
    public AlertDialog formDialog(String title, View content, String saveLabel, java.util.function.BooleanSupplier onSave) {
        android.widget.ScrollView scroll = new android.widget.ScrollView(context);
        content.setPadding(dp(20), dp(8), dp(20), 0);
        scroll.addView(content);
        AlertDialog d = new MaterialAlertDialogBuilder(context)
                .setTitle(title)
                .setView(scroll)
                .setNegativeButton("Cancel", null)
                .setPositiveButton(saveLabel, null)
                .create();
        d.setOnShowListener(x -> d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            if (onSave.getAsBoolean()) {
                d.dismiss();
            }
        }));
        d.show();
        return d;
    }

    public void pickDate(LocalDate initial, java.util.function.Consumer<LocalDate> onPick) {
        new DatePickerDialog(context, (view, y, m, d) -> onPick.accept(LocalDate.of(y, m + 1, d)),
                initial.getYear(), initial.getMonthValue() - 1, initial.getDayOfMonth()).show();
    }

    public void pickTime(LocalTime initial, java.util.function.Consumer<LocalTime> onPick) {
        new TimePickerDialog(context, (view, h, m) -> onPick.accept(LocalTime.of(h, m)),
                initial.getHour(), initial.getMinute(), false).show();
    }

    /** A read-only field that opens a picker when tapped. */
    public TextInputEditText pickerField(ViewGroup parent, String hint, String value, View.OnClickListener onClick) {
        TextInputEditText f = field(parent, hint, value, InputType.TYPE_NULL);
        f.setFocusable(false);
        f.setCursorVisible(false);
        f.setOnClickListener(onClick);
        return f;
    }
}
