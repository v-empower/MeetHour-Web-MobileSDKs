package go.meethour.io.sdktest.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.Editable
import android.text.InputType
import android.text.Layout
import android.text.TextUtils
import android.text.TextWatcher
import android.util.TypedValue
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.PopupMenu
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.annotation.ColorRes
import androidx.annotation.DrawableRes
import androidx.appcompat.app.AlertDialog
import androidx.core.content.ContextCompat
import com.google.android.material.button.MaterialButton
import com.google.android.material.card.MaterialCardView
import com.google.android.material.checkbox.MaterialCheckBox
import com.google.android.material.chip.Chip
import com.google.android.material.chip.ChipGroup
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.materialswitch.MaterialSwitch
import com.google.android.material.progressindicator.CircularProgressIndicator
import com.google.android.material.tabs.TabLayout
import com.google.android.material.textfield.MaterialAutoCompleteTextView
import com.google.android.material.textfield.TextInputEditText
import com.google.android.material.textfield.TextInputLayout
import go.meethour.io.sdktest.R
import java.time.LocalDate
import java.time.LocalTime
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Builds the Meet Hour components in code: header cards, cards, badges, alerts, key/value rows, fields, tabs. Every
 * page uses these, so the pages read as a list of what they show.
 */
class Ui(val context: Context) {
    enum class Kind { PRIMARY, SUCCESS, WARNING, DANGER, VIOLET, INFO, MUTED }

    enum class Style { FILLED, OUTLINED, TEXT, DANGER }

    private val density = context.resources.displayMetrics.density

    fun dp(value: Int): Int = (value * density).roundToInt()

    fun color(@ColorRes res: Int): Int = ContextCompat.getColor(context, res)

    private fun matchWrap() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)

    private fun rounded(fill: Int, radiusDp: Int) = GradientDrawable().apply {
        setColor(fill)
        cornerRadius = dp(radiusDp).toFloat()
    }

    fun column() = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }

    fun row() = LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
    }

    /** Adds a view with match_parent width, top margin in dp. */
    fun <T : View> add(parent: ViewGroup, view: T, topMarginDp: Int): T {
        val lp = matchWrap()
        lp.topMargin = dp(topMarginDp)
        parent.addView(view, lp)
        return view
    }

    // ---- text ----

    fun text(parent: ViewGroup?, value: CharSequence?): TextView {
        val t = TextView(context)
        t.text = value
        t.setTextColor(color(R.color.mh_text))
        t.textSize = 15f
        t.setLineSpacing(0f, 1.15f)
        if (parent != null) {
            add(parent, t, 0)
        }
        return t
    }

    fun muted(parent: ViewGroup?, value: CharSequence?): TextView = text(parent, value).apply {
        setTextColor(color(R.color.mh_muted))
        textSize = 14f
    }

    fun title(parent: ViewGroup, value: CharSequence?): TextView = text(parent, value).apply {
        textSize = 18f
        typeface = Typeface.DEFAULT_BOLD
        isAccessibilityHeading = true
        (layoutParams as ViewGroup.MarginLayoutParams).bottomMargin = dp(8)
    }

    fun label(parent: ViewGroup, value: CharSequence?): TextView = text(parent, value).apply {
        textSize = 13f
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(color(R.color.mh_muted))
        (layoutParams as ViewGroup.MarginLayoutParams).topMargin = dp(12)
    }

    // ---- cards ----

    /** A white card; returns its body, where the content goes. */
    fun card(parent: ViewGroup, title: String?): LinearLayout {
        val card = MaterialCardView(context, null, com.google.android.material.R.attr.materialCardViewOutlinedStyle)
        card.radius = dp(16).toFloat()
        card.setCardBackgroundColor(color(R.color.mh_card))
        card.strokeColor = color(R.color.mh_border)
        card.strokeWidth = dp(1)
        card.cardElevation = 0f
        val body = column()
        body.setPadding(dp(16), dp(16), dp(16), dp(16))
        card.addView(body, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        val lp = matchWrap()
        lp.bottomMargin = dp(16)
        parent.addView(card, lp)
        if (!title.isNullOrEmpty()) {
            title(body, title)
        }
        return body
    }

    /** A card with no padding, for lists whose rows run edge to edge. */
    fun listCard(parent: ViewGroup): LinearLayout = card(parent, null).apply { setPadding(0, dp(4), 0, dp(4)) }

    /** The white header card every page starts with: a 48 dp primary chip with the icon, title and subtitle. */
    fun headerCard(parent: ViewGroup, @DrawableRes icon: Int, title: String, subtitle: String): View {
        val body = card(parent, null)
        val r = row()
        body.addView(r, matchWrap())
        val chip = FrameLayout(context)
        chip.background = rounded(color(R.color.mh_primary), 12)
        val iv = ImageView(context)
        iv.setImageResource(icon)
        iv.imageTintList = ColorStateList.valueOf(0xFFFFFFFF.toInt())
        chip.addView(iv, FrameLayout.LayoutParams(dp(26), dp(26), Gravity.CENTER))
        r.addView(chip, LinearLayout.LayoutParams(dp(48), dp(48)))
        val texts = column()
        val tlp = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        tlp.leftMargin = dp(14)
        r.addView(texts, tlp)
        val t = text(texts, title)
        t.textSize = 22f
        t.typeface = Typeface.DEFAULT_BOLD
        t.isAccessibilityHeading = true
        muted(texts, subtitle).setPadding(0, dp(2), 0, 0)
        return body
    }

    /** Numbered section title of the Schedule form: "1  Basics". */
    fun section(parent: ViewGroup, number: Int, title: String) {
        val r = row()
        add(parent, r, 0)
        val n = TextView(context)
        n.text = number.toString()
        n.setTextColor(0xFFFFFFFF.toInt())
        n.typeface = Typeface.DEFAULT_BOLD
        n.gravity = Gravity.CENTER
        n.background = rounded(color(R.color.mh_primary), 14)
        r.addView(n, LinearLayout.LayoutParams(dp(28), dp(28)))
        val t = TextView(context)
        t.text = title
        t.textSize = 18f
        t.typeface = Typeface.DEFAULT_BOLD
        t.setTextColor(color(R.color.mh_text))
        t.isAccessibilityHeading = true
        val lp = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        lp.leftMargin = dp(10)
        r.addView(t, lp)
    }

    // ---- badges and alerts ----

    /** Soft background and strong text colour of a kind. */
    private fun kindColors(kind: Kind): Pair<Int, Int> = when (kind) {
        Kind.SUCCESS -> color(R.color.mh_success_soft) to color(R.color.mh_success)
        Kind.WARNING -> color(R.color.mh_warning_soft) to color(R.color.mh_warning)
        Kind.DANGER -> color(R.color.mh_danger_soft) to color(R.color.mh_danger)
        Kind.VIOLET -> color(R.color.mh_violet_soft) to color(R.color.mh_violet)
        Kind.MUTED -> color(R.color.mh_divider) to color(R.color.mh_muted)
        Kind.INFO -> color(R.color.mh_light) to color(R.color.mh_deep)
        Kind.PRIMARY -> color(R.color.mh_primary_soft) to color(R.color.mh_primary)
    }

    fun badge(label: String, kind: Kind): TextView {
        val (soft, strong) = kindColors(kind)
        return TextView(context).apply {
            text = label
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(strong)
            background = rounded(soft, 999)
            setPadding(dp(8), dp(3), dp(8), dp(3))
            isSingleLine = true
        }
    }

    /** The API's message in a coloured box: danger for errors, warning for plan limits, info notices in primarySoft. */
    fun alert(parent: ViewGroup, message: String, kind: Kind): LinearLayout {
        val (bg, fg) = when (kind) {
            Kind.WARNING -> color(R.color.mh_warning_soft) to color(R.color.mh_warning)
            Kind.SUCCESS -> color(R.color.mh_success_soft) to color(R.color.mh_success)
            Kind.INFO, Kind.PRIMARY -> color(R.color.mh_primary_soft) to color(R.color.mh_primary)
            else -> color(R.color.mh_danger_soft) to color(R.color.mh_danger)
        }
        val box = column()
        box.background = rounded(bg, 10)
        box.setPadding(dp(12), dp(12), dp(12), dp(12))
        val t = text(box, message)
        t.setTextColor(fg)
        t.setTextIsSelectable(true)
        val lp = matchWrap()
        lp.bottomMargin = dp(16)
        parent.addView(box, lp)
        return box
    }

    // ---- flows of buttons, badges and chips ----

    /** A wrapping row (buttons, badges, chips). */
    fun flow(parent: ViewGroup?): ChipGroup {
        val g = ChipGroup(context)
        g.chipSpacingHorizontal = dp(8)
        g.chipSpacingVertical = dp(8)
        if (parent != null) {
            add(parent, g, 8)
        }
        return g
    }

    fun button(parent: ViewGroup?, label: String, style: Style, onClick: View.OnClickListener?): MaterialButton {
        val b = when (style) {
            Style.OUTLINED -> MaterialButton(context, null, com.google.android.material.R.attr.materialButtonOutlinedStyle)
            Style.TEXT -> MaterialButton(context, null, androidx.appcompat.R.attr.borderlessButtonStyle)
            Style.DANGER -> MaterialButton(context, null, com.google.android.material.R.attr.materialButtonOutlinedStyle).apply {
                setTextColor(color(R.color.mh_danger))
                strokeColor = ColorStateList.valueOf(color(R.color.mh_danger_soft))
            }
            Style.FILLED -> MaterialButton(context).apply {
                backgroundTintList = ColorStateList.valueOf(color(R.color.mh_primary))
            }
        }
        b.text = label
        b.cornerRadius = dp(10)
        b.isAllCaps = false
        b.setOnClickListener(onClick)
        if (parent is ChipGroup) {
            parent.addView(b, ViewGroup.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        } else if (parent != null) {
            add(parent, b, 8)
        }
        return b
    }

    /** A filter chip (meeting tools, options). */
    fun chip(parent: ChipGroup, label: String, checked: Boolean, @ColorRes soft: Int, @ColorRes strong: Int): Chip {
        val c = Chip(context, null, com.google.android.material.R.attr.chipStyle)
        c.text = label
        c.isCheckable = true
        c.isChecked = checked
        c.chipMinHeight = dp(32).toFloat()
        val states = arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf())
        c.chipBackgroundColor = ColorStateList(states, intArrayOf(color(soft), color(R.color.mh_card)))
        c.setTextColor(ColorStateList(states, intArrayOf(color(strong), color(R.color.mh_muted))))
        c.chipStrokeColor = ColorStateList(states, intArrayOf(color(strong), color(R.color.mh_border)))
        c.chipStrokeWidth = dp(1).toFloat()
        c.checkedIconTint = ColorStateList.valueOf(color(strong))
        parent.addView(c)
        return c
    }

    // ---- key / value ----

    /** A label / value row like .mh-kv. Long-press copies the value. */
    fun kv(parent: ViewGroup, label: String, value: String?) {
        val r = row()
        r.gravity = Gravity.TOP
        // Without this the value aligns its baseline with a Copy button and is pushed out of the row.
        r.isBaselineAligned = false
        r.setPadding(0, dp(6), 0, dp(6))
        add(parent, r, 0)
        val l = TextView(context)
        l.text = label
        l.textSize = 14f
        l.setTextColor(color(R.color.mh_muted))
        r.addView(l, LinearLayout.LayoutParams(dp(130), ViewGroup.LayoutParams.WRAP_CONTENT))
        val v = TextView(context)
        v.text = if (value.isNullOrEmpty()) "—" else value
        v.textSize = 14f
        v.setTextColor(color(R.color.mh_text))
        v.typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        v.setTextIsSelectable(true)
        // Long links have no spaces: let them break anywhere.
        v.breakStrategy = Layout.BREAK_STRATEGY_SIMPLE
        r.addView(v, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    }

    /** A key / value row with a Copy button. */
    fun kvCopy(parent: ViewGroup, label: String, value: String?) {
        kv(parent, label, value)
        if (!value.isNullOrEmpty()) {
            val r = parent.getChildAt(parent.childCount - 1) as LinearLayout
            val copy = button(null, "Copy", Style.TEXT) { copy(label, value) }
            copy.minWidth = 0
            copy.minimumWidth = 0
            copy.setPadding(dp(8), 0, dp(8), 0)
            r.addView(copy, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(36)))
        }
    }

    fun copy(label: String, value: String) {
        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText(label, value))
        toast("Copied")
    }

    // ---- lists ----

    /**
     * A list row: optional leading view, title, subtitle, a line of badges and trailing actions. Returns the row so
     * callers can add a click listener.
     */
    fun listRow(
        parent: ViewGroup,
        leading: View?,
        title: String,
        subtitle: String?,
        badges: List<View>?,
        trailing: List<View>?,
    ): LinearLayout {
        val r = row()
        r.setPadding(dp(16), dp(12), dp(8), dp(12))
        r.minimumHeight = dp(56)
        r.setBackgroundResource(outValue(android.R.attr.selectableItemBackground))
        if (leading != null) {
            val lp = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            lp.rightMargin = dp(12)
            r.addView(leading, lp)
        }
        val texts = column()
        r.addView(texts, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        val t = text(texts, title)
        t.typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        if (!subtitle.isNullOrEmpty()) {
            val s = muted(texts, subtitle)
            s.maxLines = 3
            s.ellipsize = TextUtils.TruncateAt.END
        }
        if (!badges.isNullOrEmpty()) {
            val g = flow(texts)
            (g.layoutParams as ViewGroup.MarginLayoutParams).topMargin = dp(4)
            g.chipSpacingVertical = dp(4)
            badges.forEach { g.addView(it) }
        }
        trailing?.forEach { v ->
            val lp = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            lp.leftMargin = dp(4)
            r.addView(v, lp)
        }
        // A hairline between consecutive rows.
        if (parent.childCount > 0 && "row" == parent.getChildAt(parent.childCount - 1).tag) {
            divider(parent)
        }
        r.tag = "row"
        parent.addView(r, matchWrap())
        return r
    }

    private fun outValue(attr: Int): Int {
        val tv = TypedValue()
        context.theme.resolveAttribute(attr, tv, true)
        return tv.resourceId
    }

    fun divider(parent: ViewGroup) {
        val d = View(context)
        d.setBackgroundColor(color(R.color.mh_divider))
        parent.addView(d, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, max(1, dp(1))))
    }

    /** A round avatar with initials. */
    fun avatar(initials: String): TextView = TextView(context).apply {
        text = initials
        gravity = Gravity.CENTER
        setTextColor(color(R.color.mh_primary))
        typeface = Typeface.DEFAULT_BOLD
        background = rounded(color(R.color.mh_primary_soft), 20)
        layoutParams = LinearLayout.LayoutParams(dp(40), dp(40))
        width = dp(40)
        height = dp(40)
    }

    /** "⋮" button opening a menu of actions: label to action; labels starting with "!" are destructive. */
    fun menuButton(description: String, vararg items: Pair<String, () -> Unit>): View {
        val b = MaterialButton(context, null, androidx.appcompat.R.attr.borderlessButtonStyle)
        b.setIconResource(R.drawable.ic_more_vert)
        b.iconTint = ColorStateList.valueOf(color(R.color.mh_muted))
        b.iconPadding = 0
        b.setPadding(dp(8), 0, dp(8), 0)
        b.minWidth = dp(40)
        b.minimumWidth = dp(40)
        b.contentDescription = description
        b.setOnClickListener { v ->
            val menu = PopupMenu(context, v)
            items.forEachIndexed { i, (label, _) ->
                menu.menu.add(0, i, i, label.removePrefix("!"))
            }
            menu.setOnMenuItemClickListener { item ->
                items[item.itemId].second()
                true
            }
            menu.show()
        }
        return b
    }

    fun empty(parent: ViewGroup, message: String) {
        val t = muted(parent, message)
        t.gravity = Gravity.CENTER
        t.setPadding(dp(16), dp(28), dp(16), dp(28))
    }

    fun loading(parent: ViewGroup) {
        val f = FrameLayout(context)
        val p = CircularProgressIndicator(context)
        p.isIndeterminate = true
        p.contentDescription = "Loading"
        f.addView(p, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
        f.setPadding(0, dp(24), 0, dp(24))
        add(parent, f, 0)
    }

    /** Monospace text on the dark code background. */
    fun code(parent: ViewGroup, text: String?): TextView {
        val t = TextView(context)
        t.text = if (text.isNullOrEmpty()) "—" else text
        t.typeface = Typeface.MONOSPACE
        t.textSize = 12f
        t.setTextColor(color(R.color.mh_code_text))
        t.setTextIsSelectable(true)
        t.background = rounded(color(R.color.mh_code_background), 8)
        t.setPadding(dp(10), dp(10), dp(10), dp(10))
        t.maxLines = 60
        t.ellipsize = TextUtils.TruncateAt.END
        add(parent, t, 4)
        return t
    }

    /** Stat tiles side by side: label to value. */
    fun stats(parent: ViewGroup, vararg labelValue: Pair<String, String?>) {
        val r = row()
        r.gravity = Gravity.TOP
        val rlp = matchWrap()
        rlp.bottomMargin = dp(16)
        parent.addView(r, rlp)
        labelValue.forEachIndexed { i, (label, value) ->
            val card = MaterialCardView(context, null, com.google.android.material.R.attr.materialCardViewOutlinedStyle)
            card.radius = dp(14).toFloat()
            card.strokeColor = color(R.color.mh_border)
            card.strokeWidth = dp(1)
            card.setCardBackgroundColor(color(R.color.mh_card))
            val body = column()
            body.setPadding(dp(12), dp(12), dp(12), dp(12))
            card.addView(body)
            val v = text(body, if (value.isNullOrEmpty()) "—" else value)
            v.typeface = Typeface.DEFAULT_BOLD
            v.setTextColor(color(R.color.mh_primary))
            // Numbers stay large; a word such as a plan name gets a smaller size so it doesn't break mid-word.
            v.textSize = if (v.text.length > 5) 16f else 22f
            v.maxLines = 2
            v.ellipsize = TextUtils.TruncateAt.END
            muted(body, label).textSize = 12f
            val lp = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f)
            if (i > 0) {
                lp.leftMargin = dp(8)
            }
            r.addView(card, lp)
        }
    }

    // ---- inputs ----

    fun field(
        parent: ViewGroup,
        hint: String,
        value: String?,
        inputType: Int = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES,
    ): TextInputEditText {
        val layout = LayoutInflater.from(context).inflate(R.layout.field_text, parent, false) as TextInputLayout
        layout.hint = hint
        val input = layout.findViewById<TextInputEditText>(R.id.input)
        input.inputType = inputType
        if (inputType and InputType.TYPE_TEXT_FLAG_MULTI_LINE != 0) {
            input.minLines = 3
            input.gravity = Gravity.TOP or Gravity.START
        }
        input.setText(value)
        parent.addView(layout)
        return input
    }

    /** A choice from a list: labels shown, values returned. */
    class Dropdown internal constructor(
        val input: MaterialAutoCompleteTextView,
        private val values: List<String>,
        private val labels: List<String>,
        internal var selected: Int,
    ) {
        val value: String
            get() = values.getOrNull(selected) ?: ""

        fun select(value: String) {
            val i = values.indexOf(value)
            if (i >= 0) {
                selected = i
                input.setText(labels[i], false)
            }
        }

        fun setOnChange(r: () -> Unit) {
            input.setOnItemClickListener { _, _, position, _ ->
                selected = position
                r()
            }
        }
    }

    fun dropdown(parent: ViewGroup, hint: String, values: List<String>, labels: List<String>, selectedValue: String?): Dropdown {
        val layout = LayoutInflater.from(context).inflate(R.layout.field_dropdown, parent, false) as TextInputLayout
        layout.hint = hint
        val input = layout.findViewById<MaterialAutoCompleteTextView>(R.id.input)
        input.setAdapter(ArrayAdapter(context, android.R.layout.simple_list_item_1, labels))
        val sel = max(0, values.indexOf(selectedValue))
        if (labels.isNotEmpty()) {
            input.setText(labels[sel], false)
        }
        val d = Dropdown(input, values, labels, if (labels.isEmpty()) -1 else sel)
        input.setOnItemClickListener { _, _, position, _ -> d.selected = position }
        parent.addView(layout)
        return d
    }

    /** Dropdown from value to label pairs: `"value" to "Label"`. */
    fun dropdown(parent: ViewGroup, hint: String, selected: String?, vararg valueLabel: Pair<String, String>): Dropdown =
        dropdown(parent, hint, valueLabel.map { it.first }, valueLabel.map { it.second }, selected)

    fun switchRow(parent: ViewGroup, label: String, checked: Boolean): MaterialSwitch {
        val s = MaterialSwitch(context)
        s.text = label
        s.isChecked = checked
        s.setTextColor(color(R.color.mh_text))
        add(parent, s, 0)
        return s
    }

    fun checkbox(parent: ViewGroup?, label: String, checked: Boolean): MaterialCheckBox {
        val c = MaterialCheckBox(context)
        c.text = label
        c.isChecked = checked
        c.setTextColor(color(R.color.mh_text))
        if (parent != null) {
            add(parent, c, 0)
        }
        return c
    }

    /** Segmented tabs like .mh-tabs. */
    fun tabs(parent: ViewGroup, labels: List<String>, selected: Int, onSelect: (Int) -> Unit): TabLayout {
        val tabs = TabLayout(context)
        tabs.tabMode = TabLayout.MODE_SCROLLABLE
        tabs.background = rounded(color(R.color.mh_card), 12)
        tabs.setSelectedTabIndicatorColor(color(R.color.mh_primary))
        tabs.setTabTextColors(color(R.color.mh_muted), color(R.color.mh_primary))
        tabs.tabRippleColor = ColorStateList.valueOf(color(R.color.mh_primary_soft))
        for (l in labels) {
            tabs.addTab(tabs.newTab().setText(l), false)
        }
        tabs.getTabAt(selected)?.let { tab ->
            tab.select()
            // A redraw builds a new strip: keep the selected tab in view.
            tabs.post { tabs.setScrollPosition(selected, 0f, true) }
        }
        tabs.addOnTabSelectedListener(object : TabLayout.OnTabSelectedListener {
            override fun onTabSelected(t: TabLayout.Tab) = onSelect(t.position)

            override fun onTabUnselected(t: TabLayout.Tab) = Unit

            override fun onTabReselected(t: TabLayout.Tab) = Unit
        })
        val lp = matchWrap()
        lp.bottomMargin = dp(16)
        parent.addView(tabs, lp)
        return tabs
    }

    // ---- dialogs ----

    fun toast(message: String) {
        Toast.makeText(context, message, Toast.LENGTH_LONG).show()
    }

    /** A confirm dialog that says what will happen. */
    fun confirm(title: String, message: String, confirmLabel: String, destructive: Boolean, onConfirm: () -> Unit) {
        val d = MaterialAlertDialogBuilder(context)
            .setTitle(title)
            .setMessage(message)
            .setNegativeButton("Cancel", null)
            .setPositiveButton(confirmLabel) { _, _ -> onConfirm() }
            .show()
        if (destructive) {
            d.getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(color(R.color.mh_danger))
        }
    }

    /** A dialog holding a form; onSave returns false to keep it open. */
    fun formDialog(title: String, content: View, saveLabel: String, onSave: () -> Boolean): AlertDialog {
        val scroll = ScrollView(context)
        content.setPadding(dp(20), dp(8), dp(20), 0)
        scroll.addView(content)
        val d = MaterialAlertDialogBuilder(context)
            .setTitle(title)
            .setView(scroll)
            .setNegativeButton("Cancel", null)
            .setPositiveButton(saveLabel, null)
            .create()
        d.setOnShowListener {
            d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                if (onSave()) {
                    d.dismiss()
                }
            }
        }
        d.show()
        return d
    }

    fun pickDate(initial: LocalDate, onPick: (LocalDate) -> Unit) {
        DatePickerDialog(
            context,
            { _, y, m, d -> onPick(LocalDate.of(y, m + 1, d)) },
            initial.year, initial.monthValue - 1, initial.dayOfMonth,
        ).show()
    }

    fun pickTime(initial: LocalTime, onPick: (LocalTime) -> Unit) {
        TimePickerDialog(context, { _, h, m -> onPick(LocalTime.of(h, m)) }, initial.hour, initial.minute, false).show()
    }

    /** A read-only field that opens a picker when tapped. */
    fun pickerField(parent: ViewGroup, hint: String, value: String?, onClick: View.OnClickListener): TextInputEditText {
        val f = field(parent, hint, value, InputType.TYPE_NULL)
        f.isFocusable = false
        f.isCursorVisible = false
        f.setOnClickListener(onClick)
        return f
    }

    companion object {
        fun value(input: TextView): String = input.text?.toString()?.trim().orEmpty()

        /** Keeps a page field in step with what is typed, so a redraw doesn't lose it. */
        fun <T : TextView> onText(input: T, setter: (String) -> Unit): T {
            input.addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit

                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit

                override fun afterTextChanged(s: Editable) = setter(s.toString().trim())
            })
            return input
        }
    }
}
