package go.meethour.io.sdktest.pages

import android.net.Uri
import android.text.InputType
import android.view.View
import android.widget.LinearLayout
import com.google.gson.JsonObject
import go.meethour.io.javasdk.MeetHourFile
import go.meethour.io.sdktest.BuildConfig
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.Forms
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui
import java.io.IOException
import java.time.LocalDateTime
import java.util.Locale

/**
 * One webinar in tabs: Overview (details and role links), Registration (the registration page settings), Registrants
 * (add, import, resend, delete, export CSV), Payments, and People (panelists, presenters, moderators). People needs a
 * Meet Hour server with the webinar participants API; on a 404 it shows an info notice.
 */
class WebinarDetailsPage(activity: MainActivity, private val room: String, private val name: String?) : Page(activity) {
    private var tab = 0
    private var error: Throwable? = null
    private var loading = false

    private var webinar: JsonObject? = null
    private val roleTokens = LinkedHashMap<String, JsonObject>()
    private var registration: JsonObject? = null
    private val registrants = mutableListOf<JsonObject>()
    private val selected = LinkedHashSet<Int>()
    private val payments = mutableListOf<JsonObject>()
    private val participants = mutableListOf<JsonObject>()
    private var peopleMissing = false

    // Registration form state.
    private var regMode = "none"
    private var regOpen = true
    private var regExternal = ""
    private var regCapacity = ""
    private var regClosesAt: LocalDateTime? = null
    private val regFields = LinkedHashMap<String, String>()
    private var regQuestions = ""
    private var regHighlights = ""
    private var showSpeakers = false
    private var showHost = false
    private var showSeatsLeft = false
    private var priceAmount = ""
    private var priceCurrency = "usd"
    private val reminders = LinkedHashSet<String>()
    private var removeBanner = false
    private var banner: Uri? = null
    private var saving = false

    override val title: String
        get() = J.str(webinar, "schedule.title", "data.schedule.title", "meeting.topic", "data.title")
            .ifEmpty { if (name.isNullOrEmpty()) "Webinar" else name }

    override val subtitle: String
        get() = "Webinar $room: registration, registrants, payments and people."

    override val icon: Int
        get() = R.drawable.ic_live_tv

    override val sdkMethods: List<String>
        get() = listOf(
            "webinars.viewWebinar", "webinars.webinarToken", "webinars.deleteWebinar", "webinars.viewRegistration",
            "webinars.updateRegistration", "webinars.listRegistrants", "webinars.createRegistrant", "webinars.viewRegistrant",
            "webinars.resendRegistrantEmail", "webinars.deleteRegistrants", "webinars.importRegistrants", "webinars.exportRegistrants",
            "webinars.listWebinarPayments", "webinars.listParticipants", "webinars.addParticipant", "webinars.updateParticipant",
            "webinars.removeParticipant",
        )

    private fun q(vararg kv: Any?): MutableMap<String, Any?> = J.m("room", room).apply { putAll(J.m(*kv)) }

    override fun load() {
        loadTab()
    }

    private fun loadTab() {
        error = null
        loading = true
        render()
        val failed: (Throwable) -> Unit = { e ->
            loading = false
            error = e
            render()
        }
        when (tab) {
            1 -> {
                val p = q()
                call("webinars.viewRegistration", p, { c -> c.webinars().viewRegistration(p) }, { r ->
                    registration = J.obj(r, "registration", "data.registration")
                    fillRegistrationForm()
                    loading = false
                    render()
                }, failed)
            }
            2 -> {
                val p = q("limit", 100)
                call("webinars.listRegistrants", p, { c -> c.webinars().listRegistrants(p) }, { r ->
                    registrants.clear()
                    registrants.addAll(J.list(r, "registrants"))
                    selected.clear()
                    loading = false
                    render()
                }, failed)
            }
            3 -> {
                val p = q()
                call("webinars.listWebinarPayments", p, { c -> c.webinars().listWebinarPayments(p) }, { r ->
                    payments.clear()
                    payments.addAll(J.list(r, "payments"))
                    loading = false
                    render()
                }, failed)
            }
            4 -> {
                val p = q()
                call("webinars.listParticipants", p, { c -> c.webinars().listParticipants(p) }, { r ->
                    participants.clear()
                    participants.addAll(J.list(r, "participants"))
                    peopleMissing = false
                    loading = false
                    render()
                }, { e ->
                    // The participants endpoints arrived with portal PR #1581; older servers answer 404.
                    if (Session.statusOf(e) == 404) {
                        peopleMissing = true
                        loading = false
                        render()
                    } else {
                        failed(e)
                    }
                })
            }
            else -> {
                val p = q()
                call("webinars.viewWebinar", p, { c -> c.webinars().viewWebinar(p) }, { r ->
                    webinar = r
                    loading = false
                    render()
                    loadRoleTokens()
                }, failed)
            }
        }
    }

    private fun loadRoleTokens() {
        for (role in Forms.ROLES) {
            val p = q("role", role)
            call("webinars.webinarToken", p, { c -> c.webinars().webinarToken(p) }, { r ->
                roleTokens[role] = r
                render()
            }, { })
        }
    }

    override fun build(body: LinearLayout) {
        ui.tabs(body, TABS, tab) { i ->
            tab = i
            loadTab()
        }
        error?.let { err ->
            if (Session.isPlanError(err)) {
                val a = ui.alert(body, "Webinars need the Webinar plan. " + Session.describeError(err), Ui.Kind.WARNING)
                ui.button(a, "Upgrade in the portal", Ui.Style.TEXT) { activity.openUrl("https://portal.meethour.io/customer/subscription") }
            } else {
                errorAlert(body, err)
            }
        }
        if (loading) {
            ui.loading(body)
        }
        when (tab) {
            1 -> registration?.let { buildRegistration(body, it) }
            2 -> buildRegistrants(body)
            3 -> buildPayments(body)
            4 -> buildPeople(body)
            else -> webinar?.let { buildOverview(body, it) }
        }
    }

    // ---- Overview ----

    private fun buildOverview(body: LinearLayout, webinar: JsonObject) {
        val d = J.obj(webinar, "schedule", "data.schedule", "data", "webinar")
        val card = ui.card(body, "Details")
        ui.kvCopy(card, "Room", room)
        ui.kv(card, "Starts", Format.formatWhen(J.str(d, "startAt", "start_at", "start_time")))
        ui.kv(card, "Ends", Format.formatWhen(J.str(d, "endAt", "end_at", "end_time")))
        ui.kv(card, "Time zone", J.str(d, "timezone"))
        ui.kv(card, "Registration", Format.humanize(J.strOr(webinar, "none", "registration.mode", "data.registration.mode")))
        val joinUrl = J.str(webinar, "joinURL", "data.joinURL")
        if (joinUrl.isNotEmpty()) {
            ui.kvCopy(card, "Join link", joinUrl)
        }
        val links = ui.card(body, "Role links")
        ui.muted(links, "Each role joins with its own token (webinars.webinarToken).")
        for (role in Forms.ROLES) {
            val tok = roleTokens[role]
            val jwt = J.str(tok, "jwt", "data.jwt", "token", "data.token")
            var url = J.str(tok, "joinURL", "data.joinURL", "data.url", "url")
            if (url.isEmpty() && jwt.isNotEmpty()) {
                url = BuildConfig.MEETHOUR_SERVER_URL + "/" + room + "?jwt=" + jwt
            }
            val link = url
            val trailing = mutableListOf<View>()
            if (link.isNotEmpty()) {
                trailing.add(
                    ui.menuButton(
                        "$role actions",
                        "Copy link" to { ui.copy(role, link) },
                        "Join as " + Format.humanize(role) to {
                            session.requestJoin(Session.JoinRequest(room, "", jwt, Format.humanize(role)))
                        },
                    )
                )
            }
            val subtitle = when {
                tok == null -> "Loading…"
                link.isEmpty() -> "No link"
                else -> link
            }
            ui.listRow(links, null, Format.humanize(role), subtitle, null, trailing).setPadding(0, ui.dp(6), 0, ui.dp(6))
        }
        ui.button(body, "Delete webinar", Ui.Style.DANGER) {
            ui.confirm("Delete this webinar?", "People with links can no longer join.", "Delete", true) {
                val p = q()
                call("webinars.deleteWebinar", p, { c -> c.webinars().deleteWebinar(p) }) {
                    ui.toast("Webinar deleted.")
                    activity.goBack()
                }
            }
        }
    }

    // ---- Registration ----

    private fun fillRegistrationForm() {
        val reg = registration ?: JsonObject()
        regMode = J.strOr(reg, "none", "mode")
        regOpen = reg.size() == 0 || J.truthy(J.at(reg, "open"))
        regExternal = J.str(reg, "external_url")
        regCapacity = J.str(reg, "capacity")
        regClosesAt = Format.parseApiDate(J.str(reg, "closes_at"))
        val fields = J.obj(reg, "fields")
        for ((key, _) in FIELDS) {
            regFields[key] = J.strOr(fields, "off", key)
        }
        regQuestions = Forms.questionsText(reg)
        regHighlights = J.strings(reg, "highlights").joinToString("\n")
        showSpeakers = J.truthy(J.at(reg, "show_speakers"))
        showHost = J.truthy(J.at(reg, "show_host"))
        showSeatsLeft = J.truthy(J.at(reg, "show_seats_left"))
        val price = J.obj(reg, "price")
        priceCurrency = J.strOr(price, "usd", "currency").lowercase(Locale.ROOT)
        val minor = J.str(price, "amount")
        priceAmount = if (minor.isEmpty()) "" else Format.majorAmount(minor, priceCurrency)
        reminders.clear()
        reminders.addAll(J.strings(reg, "reminders"))
        removeBanner = false
        banner = null
    }

    private fun buildRegistration(body: LinearLayout, registration: JsonObject) {
        val summary = ui.card(body, "Summary")
        ui.kv(summary, "Registrants", J.str(registration, "count", "registered", "registrants_count"))
        ui.kv(summary, "Seats left", J.str(registration, "seats_left", "remaining"))
        ui.kv(summary, "Paid", if (J.truthy(J.at(registration, "paid"))) "Yes" else "No")
        val bannerUrl = J.str(registration, "banner_url")
        if (bannerUrl.isNotEmpty()) {
            ui.kvCopy(summary, "Banner", bannerUrl)
        }

        val f = ui.card(body, "Registration")
        val mode = ui.dropdown(
            f, "Registration", regMode, "none" to "No registration", "page" to "Meet Hour registration page",
            "external" to "External registration",
        )
        mode.setOnChange {
            regMode = mode.value
            render()
        }
        ui.checkbox(f, "Open for registration", regOpen).setOnCheckedChangeListener { _, on -> regOpen = on }
        if (regMode == "external") {
            Ui.onText(ui.field(f, "External URL", regExternal, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)) {
                regExternal = it
            }
        }
        Ui.onText(ui.field(f, "Capacity (empty for no limit)", regCapacity, InputType.TYPE_CLASS_NUMBER)) { regCapacity = it }
        val closesAt = regClosesAt
        ui.pickerField(f, "Closes at (optional)", closesAt?.let { Format.formatWhen(Format.apiDateTime(it)) } ?: "") {
            val base = closesAt ?: LocalDateTime.now().plusDays(1)
            ui.pickDate(base.toLocalDate()) { d ->
                ui.pickTime(base.toLocalTime()) { t ->
                    regClosesAt = d.atTime(t)
                    render()
                }
            }
        }
        if (closesAt != null) {
            ui.button(f, "Clear the closing time", Ui.Style.TEXT) {
                regClosesAt = null
                render()
            }
        }

        val fields = ui.card(body, "Fields")
        for ((key, label) in FIELDS) {
            val d = ui.dropdown(fields, label, regFields[key], "off" to "Off", "optional" to "Optional", "required" to "Required")
            d.setOnChange { regFields[key] = d.value }
        }
        Ui.onText(
            ui.field(fields, "Custom questions", regQuestions, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE)
        ) { regQuestions = it }
        ui.muted(fields, "One per line: label | type (text, textarea, number, select, checkbox) | required | options separated by ;")

        val page = ui.card(body, "Registration page")
        Ui.onText(
            ui.field(page, "Highlights (one per line)", regHighlights, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE)
        ) { regHighlights = it }
        ui.checkbox(page, "Show speakers", showSpeakers).setOnCheckedChangeListener { _, on -> showSpeakers = on }
        ui.checkbox(page, "Show host", showHost).setOnCheckedChangeListener { _, on -> showHost = on }
        ui.checkbox(page, "Show seats left", showSeatsLeft).setOnCheckedChangeListener { _, on -> showSeatsLeft = on }
        ui.kv(page, "Banner image", banner?.let { activity.displayName(it) } ?: "None chosen")
        val bb = ui.flow(page)
        ui.button(bb, "Choose banner", Ui.Style.OUTLINED) {
            activity.pickFile(arrayOf("image/*")) { uri ->
                banner = uri
                removeBanner = false
                render()
            }
        }
        if (bannerUrl.isNotEmpty()) {
            ui.checkbox(page, "Remove the current banner", removeBanner).setOnCheckedChangeListener { _, on -> removeBanner = on }
        }

        val price = ui.card(body, "Price and reminders")
        Ui.onText(
            ui.field(
                price, "Price (empty for a free webinar)", priceAmount,
                InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL,
            )
        ) { priceAmount = it }
        val cur = ui.dropdown(
            price, "Currency", priceCurrency, "usd" to "USD", "eur" to "EUR", "gbp" to "GBP", "inr" to "INR",
            "aud" to "AUD", "cad" to "CAD", "jpy" to "JPY",
        )
        cur.setOnChange { priceCurrency = cur.value }
        ui.label(price, "Reminders")
        for ((minutes, label) in REMINDERS) {
            ui.checkbox(price, label, minutes in reminders).setOnCheckedChangeListener { _, on ->
                if (on) reminders.add(minutes) else reminders.remove(minutes)
            }
        }
        ui.button(body, if (saving) "Saving…" else "Save registration", Ui.Style.FILLED) { saveRegistration() }.isEnabled = !saving
    }

    /** The updateRegistration body; a chosen banner goes as a file (multipart). */
    internal fun registrationBody(bannerBytes: ByteArray?, bannerName: String?, bannerType: String): MutableMap<String, Any?> {
        val p = q("mode", regMode, "open", regOpen, "external_url", regExternal)
        p["capacity"] = if (regCapacity.isEmpty()) null else parseInt(regCapacity)
        p["closes_at"] = regClosesAt?.let { Format.apiDateTime(it) }
        p["fields"] = LinkedHashMap(regFields)
        p["questions"] = Forms.parseQuestions(regQuestions)
        p["highlights"] = Forms.nonEmptyLines(regHighlights)
        p["show_speakers"] = showSpeakers
        p["show_host"] = showHost
        p["show_seats_left"] = showSeatsLeft
        // Free when empty or not a number.
        val amount = if (priceAmount.isEmpty()) 0.0 else priceAmount.toDoubleOrNull() ?: 0.0
        p["price"] = if (amount <= 0) null else J.m("amount", amount, "currency", priceCurrency)
        p["reminders"] = reminders.map { parseInt(it) }
        p["remove_banner"] = removeBanner
        if (bannerBytes != null) {
            p["banner"] = MeetHourFile.of(bannerBytes, bannerName, bannerType)
        }
        return p
    }

    private fun saveRegistration() {
        var bytes: ByteArray? = null
        var fileName: String? = null
        var type: String? = null
        banner?.let { uri ->
            try {
                bytes = activity.readBytes(uri)
                fileName = activity.displayName(uri)
                type = activity.contentResolver.getType(uri)
            } catch (e: IOException) {
                ui.toast(e.message.orEmpty())
                return
            }
        }
        val p = registrationBody(bytes, fileName, type ?: "image/jpeg")
        saving = true
        render()
        call("webinars.updateRegistration", p, { c -> c.webinars().updateRegistration(p) }, { r ->
            saving = false
            registration = J.obj(r, "registration", "data.registration")
            fillRegistrationForm()
            ui.toast(J.strOr(r, "Registration saved.", "message"))
            render()
        }, { e ->
            saving = false
            error = e
            render()
        })
    }

    // ---- Registrants ----

    private fun buildRegistrants(body: LinearLayout) {
        val tools = ui.card(body, null)
        val b = ui.flow(tools)
        ui.button(b, "Add registrant", Ui.Style.FILLED) { addRegistrant() }
        ui.button(b, "Import", Ui.Style.OUTLINED) { importRegistrants() }
        ui.button(b, "Export CSV", Ui.Style.OUTLINED) { exportCsv() }
        if (selected.isNotEmpty()) {
            ui.button(b, "Delete " + selected.size, Ui.Style.DANGER) { deleteRegistrants(selected.toList(), null) }
        }
        val list = ui.listCard(body)
        if (registrants.isEmpty() && !loading) {
            ui.empty(list, "No registrants yet. Share the registration page, add someone, or import a list.")
        }
        for (r in registrants) {
            val id = J.integer(r, 0, "id", "registrant_id")
            val check = ui.checkbox(null, "", id in selected)
            check.contentDescription = "Select " + J.str(r, "email")
            check.setOnCheckedChangeListener { _, on ->
                if (on) selected.add(id) else selected.remove(id)
                render()
            }
            val nm = (J.str(r, "first_name") + " " + J.str(r, "last_name")).trim()
            val menu = ui.menuButton(
                "Registrant actions",
                "View" to { viewRegistrant(id) },
                "Resend e-mail" to { resend(id) },
                "!Delete" to { deleteRegistrants(null, id) },
            )
            val row = ui.listRow(
                list, check, nm.ifEmpty { J.str(r, "email") },
                J.str(r, "email") + " · " + Format.formatWhen(J.str(r, "created_at", "registered_at")), null, listOf(menu),
            )
            row.setOnClickListener { viewRegistrant(id) }
        }
    }

    private fun addRegistrant() {
        val form = ui.column()
        val first = ui.field(form, "First name", "")
        val last = ui.field(form, "Last name", "")
        val email = ui.field(form, "E-mail", "", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        ui.formDialog("Add registrant", form, "Add") {
            if (Ui.value(first).isEmpty() || Ui.value(email).isEmpty()) {
                ui.toast("First name and e-mail are required.")
                return@formDialog false
            }
            val p = q("email", Ui.value(email), "first_name", Ui.value(first), "last_name", Ui.value(last))
            call("webinars.createRegistrant", p, { c -> c.webinars().createRegistrant(p) }) { r ->
                ui.toast(J.strOr(r, "Registrant added.", "message"))
                loadTab()
            }
            true
        }
    }

    private fun viewRegistrant(id: Int) {
        val p = q("registrant_id", id)
        call("webinars.viewRegistrant", p, { c -> c.webinars().viewRegistrant(p) }) { r ->
            val reg = J.obj(r, "registrant", "data.registrant")
            val box = ui.column()
            ui.kv(box, "Name", (J.str(reg, "first_name") + " " + J.str(reg, "last_name")).trim())
            ui.kv(box, "E-mail", J.str(reg, "email"))
            ui.kv(box, "Registered", Format.formatWhen(J.str(reg, "created_at", "registered_at")))
            ui.kvCopy(box, "Join link", J.str(reg, "join_url"))
            ui.formDialog("Registrant", box, "Close") { true }
        }
    }

    private fun resend(id: Int) {
        val p = q("registrant_id", id)
        call("webinars.resendRegistrantEmail", p, { c -> c.webinars().resendRegistrantEmail(p) }) { r ->
            ui.toast(J.strOr(r, "E-mail sent again.", "message"))
        }
    }

    private fun deleteRegistrants(ids: List<Int>?, id: Int?) {
        val what = if (ids != null) ids.size.toString() + " registrants" else "this registrant"
        ui.confirm("Delete $what?", "Their join links stop working.", "Delete", true) {
            val p = q()
            if (ids != null) {
                p["registrant_ids"] = ids
            } else {
                p["registrant_id"] = id
            }
            call("webinars.deleteRegistrants", p, { c -> c.webinars().deleteRegistrants(p) }) { r ->
                ui.toast(J.strOr(r, "Deleted.", "message"))
                loadTab()
            }
        }
    }

    /** Import from pasted lines, a CSV file or a contact group (importRegistrants). */
    private fun importRegistrants() {
        call("contacts.listGroups", J.m(), { c -> c.contacts().listGroups() }) { groupsRes ->
            val groups = J.list(groupsRes, "groups", "contact_groups")
            val values = mutableListOf("")
            val labels = mutableListOf("No group")
            for (g in groups) {
                values.add(J.str(g, "id", "group_id"))
                labels.add(J.str(g, "name"))
            }
            val form = ui.column()
            val paste = ui.field(
                form, "Paste (one per line: e-mail, first name, last name)", "",
                InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE,
            )
            val group = ui.dropdown(form, "or a contact group", values, labels, "")
            val fromCsv = mutableListOf<MutableMap<String, Any?>>()
            ui.muted(form, "or a CSV file with a header row: email, first_name, last_name").setPadding(0, ui.dp(8), 0, 0)
            val chosen = ui.muted(form, "No file chosen")
            ui.button(form, "Choose CSV", Ui.Style.OUTLINED) {
                activity.pickFile(arrayOf("text/csv", "text/comma-separated-values", "text/plain")) { uri ->
                    try {
                        fromCsv.clear()
                        fromCsv.addAll(Forms.parseCsv(activity.readBytes(uri).toString(Charsets.UTF_8)))
                        chosen.text = activity.displayName(uri) + ": " + fromCsv.size + " rows"
                    } catch (e: IOException) {
                        ui.toast(e.message.orEmpty())
                    }
                }
            }
            ui.formDialog("Import registrants", form, "Import") {
                val p = q()
                val rows = Forms.parseRegistrantLines(Ui.value(paste)).toMutableList()
                rows.addAll(fromCsv)
                if (rows.isNotEmpty()) {
                    p["registrants"] = rows
                }
                if (group.value.isNotEmpty()) {
                    p["contact_group_id"] = parseInt(group.value)
                }
                if (!p.containsKey("registrants") && !p.containsKey("contact_group_id")) {
                    ui.toast("Paste some lines, choose a CSV file or pick a contact group.")
                    return@formDialog false
                }
                call("webinars.importRegistrants", p, { c -> c.webinars().importRegistrants(p) }) { r ->
                    ui.toast(Forms.importSummary(r))
                    loadTab()
                }
                true
            }
        }
    }

    /** exportRegistrants returns CSV text (callText); it is saved where the user chooses. */
    private fun exportCsv() {
        val p = q()
        call("webinars.exportRegistrants", p, { c -> c.webinars().exportRegistrants(p) }) { csv ->
            activity.saveFile("registrants-" + room.replace(Regex("[^A-Za-z0-9_-]"), "") + ".csv") { uri ->
                try {
                    activity.writeText(uri, csv)
                    ui.toast("Saved " + activity.displayName(uri) + ".")
                } catch (e: IOException) {
                    ui.toast(e.message.orEmpty())
                }
            }
        }
    }

    // ---- Payments ----

    private fun buildPayments(body: LinearLayout) {
        val list = ui.listCard(body)
        if (payments.isEmpty() && !loading) {
            ui.empty(list, "No payments. Free webinars have no payments; set a price on the Registration tab to sell seats.")
        }
        for (pay in payments) {
            val status = J.str(pay, "status")
            val kind = when {
                status == "paid" || status == "succeeded" -> Ui.Kind.SUCCESS
                status.contains("refund") -> Ui.Kind.WARNING
                else -> Ui.Kind.MUTED
            }
            val badges = listOf<View>(
                ui.badge(Format.money(J.str(pay, "amount"), J.str(pay, "currency")), Ui.Kind.PRIMARY),
                ui.badge(Format.humanize(status), kind),
                ui.badge(Format.humanize(J.str(pay, "gateway")), Ui.Kind.MUTED),
            )
            ui.listRow(
                list, null, J.strOr(pay, J.str(pay, "email"), "name"),
                J.str(pay, "email") + " · paid " + Format.formatWhen(J.str(pay, "paid_at")), badges, null,
            )
        }
    }

    // ---- People ----

    private fun buildPeople(body: LinearLayout) {
        if (peopleMissing) {
            ui.alert(
                body,
                "People isn't available yet: your Meet Hour server doesn't offer the webinar participants API. " +
                    "Use the role links on the Overview tab meanwhile.",
                Ui.Kind.INFO,
            )
            return
        }
        val list = ui.listCard(body)
        if (participants.isEmpty() && !loading) {
            ui.empty(list, "No people yet. Add panelists, presenters and moderators.")
        }
        for (person in participants) {
            val id = J.str(person, "id", "participant_id")
            val join = J.str(person, "joinUrl", "join_url", "mainJoinUrl")
            val items = mutableListOf<Pair<String, () -> Unit>>()
            if (join.isNotEmpty()) {
                items.add("Copy link" to { ui.copy("link", join) })
            }
            items.add("Change role or destination" to { personDialog(person) })
            items.add("!Remove" to { removePerson(id) })
            val badges = listOf<View>(
                ui.badge(Format.humanize(J.str(person, "role")), Ui.Kind.PRIMARY),
                ui.badge(Format.humanize(J.strOr(person, "main", "initialDestination", "initial_destination")), Ui.Kind.MUTED),
            )
            ui.listRow(
                list, ui.avatar(Format.initials(J.str(person, "name"))), J.str(person, "name"), J.str(person, "email"), badges,
                listOf(ui.menuButton("Person actions", *items.toTypedArray())),
            )
        }
        ui.button(body, "Add person", Ui.Style.FILLED) { personDialog(null) }
    }

    private fun personDialog(person: JsonObject?) {
        val form = ui.column()
        val nm = if (person == null) ui.field(form, "Name", "") else null
        val email = if (person == null) {
            ui.field(form, "E-mail (optional)", "", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        } else {
            null
        }
        val role = ui.dropdown(
            form, "Role", if (person == null) "panelist" else J.str(person, "role"), "moderator" to "Moderator",
            "panelist" to "Panelist", "presenter" to "Presenter", "participant" to "Participant", "visitor" to "Visitor",
        )
        val dest = ui.dropdown(
            form, "Initial destination",
            if (person == null) "main" else J.strOr(person, "main", "initialDestination", "initial_destination"),
            "main" to "Main", "backstage" to "Backstage",
        )
        val notify = ui.checkbox(form, "Notify (e-mail the role link)", true)
        val dialogTitle = if (person == null) "Add person" else "Change " + J.str(person, "name")
        ui.formDialog(dialogTitle, form, if (person == null) "Add" else "Save") {
            if (person == null) {
                val personName = nm?.let { Ui.value(it) }.orEmpty()
                if (personName.isEmpty()) {
                    ui.toast("Enter a name.")
                    return@formDialog false
                }
                val p = q("name", personName, "role", role.value, "initial_destination", dest.value, "notify", notify.isChecked)
                val mail = email?.let { Ui.value(it) }.orEmpty()
                if (mail.isNotEmpty()) {
                    p["email"] = mail
                }
                call("webinars.addParticipant", p, { c -> c.webinars().addParticipant(p) }, { r ->
                    ui.toast(J.strOr(r, "Added.", "message"))
                    loadTab()
                }, ::peopleError)
            } else {
                val p = q(
                    "participant_id", J.str(person, "id", "participant_id"), "role", role.value,
                    "initial_destination", dest.value, "notify", notify.isChecked,
                )
                call("webinars.updateParticipant", p, { c -> c.webinars().updateParticipant(p) }, { r ->
                    ui.toast(J.strOr(r, "Saved.", "message"))
                    loadTab()
                }, ::peopleError)
            }
            true
        }
    }

    private fun removePerson(id: String) {
        ui.confirm("Remove this person?", "Their link stops working and they get a cancellation e-mail.", "Remove", true) {
            val p = q("participant_id", id)
            call("webinars.removeParticipant", p, { c -> c.webinars().removeParticipant(p) }, { r ->
                ui.toast(J.strOr(r, "Removed.", "message"))
                loadTab()
            }, ::peopleError)
        }
    }

    private fun peopleError(e: Throwable) {
        if (Session.statusOf(e) == 404 && participants.isEmpty()) {
            peopleMissing = true
            render()
        } else {
            ui.toast(Session.describeError(e))
        }
    }

    internal companion object {
        val TABS = listOf("Overview", "Registration", "Registrants", "Payments", "People")
        val FIELDS = listOf("phone" to "Phone", "org" to "Organization", "job_title" to "Job title", "country" to "Country")
        val REMINDERS = listOf("1440" to "1 day before", "60" to "1 hour before", "15" to "15 minutes before")

        private fun parseInt(s: String): Int? = s.trim().toIntOrNull()
    }
}
