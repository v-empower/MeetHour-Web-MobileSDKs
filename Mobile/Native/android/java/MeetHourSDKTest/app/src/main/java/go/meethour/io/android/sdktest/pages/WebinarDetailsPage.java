package go.meethour.io.android.sdktest.pages;

import android.net.Uri;
import android.text.InputType;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;

import com.google.android.material.checkbox.MaterialCheckBox;
import com.google.android.material.chip.ChipGroup;
import com.google.gson.JsonObject;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import go.meethour.io.android.sdktest.BuildConfig;
import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.Format;
import go.meethour.io.android.sdktest.core.Forms;
import go.meethour.io.android.sdktest.core.J;
import go.meethour.io.android.sdktest.core.Session;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;
import go.meethour.io.javasdk.MeetHourFile;

/**
 * One webinar in tabs: Overview (details and role links), Registration (the registration page settings), Registrants
 * (add, import, resend, delete, export CSV), Payments, and People (panelists, presenters, moderators). People needs a
 * Meet Hour server with the webinar participants API; on a 404 it shows an info notice.
 */
public class WebinarDetailsPage extends Page {
    static final String[] TABS = {"Overview", "Registration", "Registrants", "Payments", "People"};
    static final String[][] FIELDS = {{"phone", "Phone"}, {"org", "Organization"}, {"job_title", "Job title"}, {"country", "Country"}};
    static final String[][] REMINDERS = {{"1440", "1 day before"}, {"60", "1 hour before"}, {"15", "15 minutes before"}};

    private final String room;
    private final String name;
    private int tab;
    private Throwable error;
    private boolean loading;

    private JsonObject webinar;
    private final Map<String, JsonObject> roleTokens = new LinkedHashMap<>();
    private JsonObject registration;
    private final List<JsonObject> registrants = new ArrayList<>();
    private final Set<Integer> selected = new LinkedHashSet<>();
    private final List<JsonObject> payments = new ArrayList<>();
    private final List<JsonObject> participants = new ArrayList<>();
    private boolean peopleMissing;

    // Registration form state.
    private String regMode = "none";
    private boolean regOpen = true;
    private String regExternal = "";
    private String regCapacity = "";
    private LocalDateTime regClosesAt;
    private final Map<String, String> regFields = new LinkedHashMap<>();
    private String regQuestions = "";
    private String regHighlights = "";
    private boolean showSpeakers;
    private boolean showHost;
    private boolean showSeatsLeft;
    private String priceAmount = "";
    private String priceCurrency = "usd";
    private final Set<String> reminders = new LinkedHashSet<>();
    private boolean removeBanner;
    private Uri banner;
    private boolean saving;

    public WebinarDetailsPage(MainActivity activity, String room, String name) {
        super(activity);
        this.room = room;
        this.name = name;
    }

    @Override
    public String title() {
        String t = J.str(webinar, "schedule.title", "data.schedule.title", "meeting.topic", "data.title");
        return t.isEmpty() ? (name == null || name.isEmpty() ? "Webinar" : name) : t;
    }

    @Override
    public String subtitle() {
        return "Webinar " + room + ": registration, registrants, payments and people.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_live_tv;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("webinars.viewWebinar", "webinars.webinarToken", "webinars.deleteWebinar", "webinars.viewRegistration",
                "webinars.updateRegistration", "webinars.listRegistrants", "webinars.createRegistrant", "webinars.viewRegistrant",
                "webinars.resendRegistrantEmail", "webinars.deleteRegistrants", "webinars.importRegistrants", "webinars.exportRegistrants",
                "webinars.listWebinarPayments", "webinars.listParticipants", "webinars.addParticipant", "webinars.updateParticipant",
                "webinars.removeParticipant");
    }

    private Map<String, Object> q(Object... kv) {
        Map<String, Object> m = J.m("room", room);
        m.putAll(J.m(kv));
        return m;
    }

    @Override
    protected void load() {
        loadTab();
    }

    private void loadTab() {
        error = null;
        loading = true;
        render();
        Session.Callback<Throwable> failed = e -> {
            loading = false;
            error = e;
            render();
        };
        switch (tab) {
            case 1: {
                Map<String, Object> p = q();
                call("webinars.viewRegistration", p, c -> c.webinars().viewRegistration(p), r -> {
                    registration = J.obj(r, "registration", "data.registration");
                    fillRegistrationForm();
                    loading = false;
                    render();
                }, failed);
                break;
            }
            case 2: {
                Map<String, Object> p = q("limit", 100);
                call("webinars.listRegistrants", p, c -> c.webinars().listRegistrants(p), r -> {
                    registrants.clear();
                    registrants.addAll(J.list(r, "registrants"));
                    selected.clear();
                    loading = false;
                    render();
                }, failed);
                break;
            }
            case 3: {
                Map<String, Object> p = q();
                call("webinars.listWebinarPayments", p, c -> c.webinars().listWebinarPayments(p), r -> {
                    payments.clear();
                    payments.addAll(J.list(r, "payments"));
                    loading = false;
                    render();
                }, failed);
                break;
            }
            case 4: {
                Map<String, Object> p = q();
                call("webinars.listParticipants", p, c -> c.webinars().listParticipants(p), r -> {
                    participants.clear();
                    participants.addAll(J.list(r, "participants"));
                    peopleMissing = false;
                    loading = false;
                    render();
                }, e -> {
                    // The participants endpoints arrived with portal PR #1581; older servers answer 404.
                    if (Session.statusOf(e) == 404) {
                        peopleMissing = true;
                        loading = false;
                        render();
                    } else {
                        failed.done(e);
                    }
                });
                break;
            }
            default: {
                Map<String, Object> p = q();
                call("webinars.viewWebinar", p, c -> c.webinars().viewWebinar(p), r -> {
                    webinar = r;
                    loading = false;
                    render();
                    loadRoleTokens();
                }, failed);
            }
        }
    }

    private void loadRoleTokens() {
        for (String role : Forms.ROLES) {
            Map<String, Object> p = q("role", role);
            call("webinars.webinarToken", p, c -> c.webinars().webinarToken(p), r -> {
                roleTokens.put(role, r);
                render();
            }, e -> {
            });
        }
    }

    @Override
    protected void build(LinearLayout body) {
        ui.tabs(body, TABS, tab, i -> {
            tab = i;
            loadTab();
        });
        if (error != null) {
            if (Session.isPlanError(error)) {
                LinearLayout a = ui.alert(body, "Webinars need the Webinar plan. " + Session.describeError(error), Ui.Kind.WARNING);
                ui.button(a, "Upgrade in the portal", Ui.Style.TEXT, v -> activity.openUrl("https://portal.meethour.io/customer/subscription"));
            } else {
                errorAlert(body, error);
            }
        }
        if (loading) {
            ui.loading(body);
        }
        switch (tab) {
            case 1:
                if (registration != null) {
                    buildRegistration(body);
                }
                break;
            case 2:
                buildRegistrants(body);
                break;
            case 3:
                buildPayments(body);
                break;
            case 4:
                buildPeople(body);
                break;
            default:
                if (webinar != null) {
                    buildOverview(body);
                }
        }
    }

    // ---- Overview ----

    private void buildOverview(LinearLayout body) {
        JsonObject d = J.obj(webinar, "schedule", "data.schedule", "data", "webinar");
        LinearLayout card = ui.card(body, "Details");
        ui.kvCopy(card, "Room", room);
        ui.kv(card, "Starts", Format.formatWhen(J.str(d, "startAt", "start_at", "start_time")));
        ui.kv(card, "Ends", Format.formatWhen(J.str(d, "endAt", "end_at", "end_time")));
        ui.kv(card, "Time zone", J.str(d, "timezone"));
        ui.kv(card, "Registration", Format.humanize(J.strOr(webinar, "none", "registration.mode", "data.registration.mode")));
        String joinUrl = J.str(webinar, "joinURL", "data.joinURL");
        if (!joinUrl.isEmpty()) {
            ui.kvCopy(card, "Join link", joinUrl);
        }
        LinearLayout links = ui.card(body, "Role links");
        ui.muted(links, "Each role joins with its own token (webinars.webinarToken).");
        for (String role : Forms.ROLES) {
            JsonObject tok = roleTokens.get(role);
            String jwt = J.str(tok, "jwt", "data.jwt", "token", "data.token");
            String url = J.str(tok, "joinURL", "data.joinURL", "data.url", "url");
            if (url.isEmpty() && !jwt.isEmpty()) {
                url = BuildConfig.MEETHOUR_SERVER_URL + "/" + room + "?jwt=" + jwt;
            }
            String link = url;
            List<View> trailing = new ArrayList<>();
            if (!link.isEmpty()) {
                trailing.add(ui.menuButton(role + " actions", "Copy link", (Runnable) () -> ui.copy(role, link),
                        "Join as " + Format.humanize(role), (Runnable) () -> session.requestJoin(
                                new Session.JoinRequest(room, "", jwt, Format.humanize(role)))));
            }
            ui.listRow(links, null, Format.humanize(role), tok == null ? "Loading…" : link.isEmpty() ? "No link" : link, null, trailing)
                    .setPadding(0, ui.dp(6), 0, ui.dp(6));
        }
        ui.button(body, "Delete webinar", Ui.Style.DANGER, v -> ui.confirm("Delete this webinar?", "People with links can no longer join.",
                "Delete", true, () -> {
                    Map<String, Object> p = q();
                    call("webinars.deleteWebinar", p, c -> c.webinars().deleteWebinar(p), r -> {
                        ui.toast("Webinar deleted.");
                        activity.goBack();
                    });
                }));
    }

    // ---- Registration ----

    private void fillRegistrationForm() {
        JsonObject reg = registration;
        regMode = J.strOr(reg, "none", "mode");
        regOpen = reg.size() == 0 || J.truthy(J.at(reg, "open"));
        regExternal = J.str(reg, "external_url");
        regCapacity = J.str(reg, "capacity");
        regClosesAt = Format.parseApiDate(J.str(reg, "closes_at"));
        JsonObject fields = J.obj(reg, "fields");
        for (String[] f : FIELDS) {
            regFields.put(f[0], J.strOr(fields, "off", f[0]));
        }
        regQuestions = Forms.questionsText(reg);
        regHighlights = String.join("\n", J.strings(reg, "highlights"));
        showSpeakers = J.truthy(J.at(reg, "show_speakers"));
        showHost = J.truthy(J.at(reg, "show_host"));
        showSeatsLeft = J.truthy(J.at(reg, "show_seats_left"));
        JsonObject price = J.obj(reg, "price");
        priceCurrency = J.strOr(price, "usd", "currency").toLowerCase(Locale.ROOT);
        String minor = J.str(price, "amount");
        priceAmount = minor.isEmpty() ? "" : Format.majorAmount(minor, priceCurrency);
        reminders.clear();
        reminders.addAll(J.strings(reg, "reminders"));
        removeBanner = false;
        banner = null;
    }

    private void buildRegistration(LinearLayout body) {
        LinearLayout summary = ui.card(body, "Summary");
        ui.kv(summary, "Registrants", J.str(registration, "count", "registered", "registrants_count"));
        ui.kv(summary, "Seats left", J.str(registration, "seats_left", "remaining"));
        ui.kv(summary, "Paid", J.truthy(J.at(registration, "paid")) ? "Yes" : "No");
        String bannerUrl = J.str(registration, "banner_url");
        if (!bannerUrl.isEmpty()) {
            ui.kvCopy(summary, "Banner", bannerUrl);
        }

        LinearLayout f = ui.card(body, "Registration");
        Ui.Dropdown mode = ui.dropdown(f, "Registration", regMode, "none", "No registration", "page", "Meet Hour registration page",
                "external", "External registration");
        mode.setOnChange(() -> {
            regMode = mode.value();
            render();
        });
        ui.checkbox(f, "Open for registration", regOpen).setOnCheckedChangeListener((b, on) -> regOpen = on);
        if (regMode.equals("external")) {
            Ui.onText(ui.field(f, "External URL", regExternal, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI), v -> regExternal = v);
        }
        Ui.onText(ui.field(f, "Capacity (empty for no limit)", regCapacity, InputType.TYPE_CLASS_NUMBER), v -> regCapacity = v);
        ui.pickerField(f, "Closes at (optional)", regClosesAt == null ? "" : Format.formatWhen(Format.apiDateTime(regClosesAt)), v -> {
            LocalDateTime base = regClosesAt == null ? LocalDateTime.now().plusDays(1) : regClosesAt;
            ui.pickDate(base.toLocalDate(), d -> ui.pickTime(base.toLocalTime(), t -> {
                regClosesAt = d.atTime(t);
                render();
            }));
        });
        if (regClosesAt != null) {
            ui.button(f, "Clear the closing time", Ui.Style.TEXT, v -> {
                regClosesAt = null;
                render();
            });
        }

        LinearLayout fields = ui.card(body, "Fields");
        for (String[] fl : FIELDS) {
            Ui.Dropdown d = ui.dropdown(fields, fl[1], regFields.get(fl[0]), "off", "Off", "optional", "Optional", "required", "Required");
            d.setOnChange(() -> regFields.put(fl[0], d.value()));
        }
        Ui.onText(ui.field(fields, "Custom questions", regQuestions, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE),
                v -> regQuestions = v);
        ui.muted(fields, "One per line: label | type (text, textarea, number, select, checkbox) | required | options separated by ;");

        LinearLayout page = ui.card(body, "Registration page");
        Ui.onText(ui.field(page, "Highlights (one per line)", regHighlights, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE),
                v -> regHighlights = v);
        ui.checkbox(page, "Show speakers", showSpeakers).setOnCheckedChangeListener((b, on) -> showSpeakers = on);
        ui.checkbox(page, "Show host", showHost).setOnCheckedChangeListener((b, on) -> showHost = on);
        ui.checkbox(page, "Show seats left", showSeatsLeft).setOnCheckedChangeListener((b, on) -> showSeatsLeft = on);
        ui.kv(page, "Banner image", banner == null ? "None chosen" : activity.displayName(banner));
        ChipGroup bb = ui.flow(page);
        ui.button(bb, "Choose banner", Ui.Style.OUTLINED, v -> activity.pickFile(new String[] {"image/*"}, uri -> {
            banner = uri;
            removeBanner = false;
            render();
        }));
        if (!bannerUrl.isEmpty()) {
            ui.checkbox(page, "Remove the current banner", removeBanner).setOnCheckedChangeListener((b, on) -> removeBanner = on);
        }

        LinearLayout price = ui.card(body, "Price and reminders");
        Ui.onText(ui.field(price, "Price (empty for a free webinar)", priceAmount, InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL),
                v -> priceAmount = v);
        Ui.Dropdown cur = ui.dropdown(price, "Currency", priceCurrency, "usd", "USD", "eur", "EUR", "gbp", "GBP", "inr", "INR",
                "aud", "AUD", "cad", "CAD", "jpy", "JPY");
        cur.setOnChange(() -> priceCurrency = cur.value());
        ui.label(price, "Reminders");
        for (String[] r : REMINDERS) {
            MaterialCheckBox c = ui.checkbox(price, r[1], reminders.contains(r[0]));
            c.setOnCheckedChangeListener((b, on) -> {
                if (on) {
                    reminders.add(r[0]);
                } else {
                    reminders.remove(r[0]);
                }
            });
        }
        ui.button(body, saving ? "Saving…" : "Save registration", Ui.Style.FILLED, v -> saveRegistration()).setEnabled(!saving);
    }

    /** The updateRegistration body; a chosen banner goes as a file (multipart). */
    Map<String, Object> registrationBody(byte[] bannerBytes, String bannerName, String bannerType) {
        Map<String, Object> p = q("mode", regMode, "open", regOpen, "external_url", regExternal);
        p.put("capacity", regCapacity.isEmpty() ? null : parseInt(regCapacity));
        p.put("closes_at", regClosesAt == null ? null : Format.apiDateTime(regClosesAt));
        p.put("fields", new LinkedHashMap<>(regFields));
        p.put("questions", Forms.parseQuestions(regQuestions));
        p.put("highlights", Forms.nonEmptyLines(regHighlights));
        p.put("show_speakers", showSpeakers);
        p.put("show_host", showHost);
        p.put("show_seats_left", showSeatsLeft);
        double amount = 0;
        try {
            amount = priceAmount.isEmpty() ? 0 : Double.parseDouble(priceAmount);
        } catch (NumberFormatException ignored) {
            // free
        }
        p.put("price", amount <= 0 ? null : J.m("amount", amount, "currency", priceCurrency));
        List<Integer> rem = new ArrayList<>();
        for (String r : reminders) {
            rem.add(parseInt(r));
        }
        p.put("reminders", rem);
        p.put("remove_banner", removeBanner);
        if (bannerBytes != null) {
            p.put("banner", MeetHourFile.of(bannerBytes, bannerName, bannerType));
        }
        return p;
    }

    private static Integer parseInt(String s) {
        try {
            return Integer.parseInt(s.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private void saveRegistration() {
        byte[] bytes = null;
        String fileName = null;
        String type = null;
        if (banner != null) {
            try {
                bytes = activity.readBytes(banner);
                fileName = activity.displayName(banner);
                type = activity.getContentResolver().getType(banner);
            } catch (java.io.IOException e) {
                ui.toast(e.getMessage());
                return;
            }
        }
        Map<String, Object> p = registrationBody(bytes, fileName, type == null ? "image/jpeg" : type);
        saving = true;
        render();
        call("webinars.updateRegistration", p, c -> c.webinars().updateRegistration(p), r -> {
            saving = false;
            registration = J.obj(r, "registration", "data.registration");
            fillRegistrationForm();
            ui.toast(J.strOr(r, "Registration saved.", "message"));
            render();
        }, e -> {
            saving = false;
            error = e;
            render();
        });
    }

    // ---- Registrants ----

    private void buildRegistrants(LinearLayout body) {
        LinearLayout tools = ui.card(body, null);
        ChipGroup b = ui.flow(tools);
        ui.button(b, "Add registrant", Ui.Style.FILLED, v -> addRegistrant());
        ui.button(b, "Import", Ui.Style.OUTLINED, v -> importRegistrants());
        ui.button(b, "Export CSV", Ui.Style.OUTLINED, v -> exportCsv());
        if (!selected.isEmpty()) {
            ui.button(b, "Delete " + selected.size(), Ui.Style.DANGER, v -> deleteRegistrants(new ArrayList<>(selected), null));
        }
        LinearLayout list = ui.listCard(body);
        if (registrants.isEmpty() && !loading) {
            ui.empty(list, "No registrants yet. Share the registration page, add someone, or import a list.");
        }
        for (JsonObject r : registrants) {
            int id = J.integer(r, 0, "id", "registrant_id");
            MaterialCheckBox check = ui.checkbox(null, "", selected.contains(id));
            check.setContentDescription("Select " + J.str(r, "email"));
            check.setOnCheckedChangeListener((x, on) -> {
                if (on) {
                    selected.add(id);
                } else {
                    selected.remove(id);
                }
                render();
            });
            String nm = (J.str(r, "first_name") + " " + J.str(r, "last_name")).trim();
            View menu = ui.menuButton("Registrant actions", "View", (Runnable) () -> viewRegistrant(id), "Resend e-mail",
                    (Runnable) () -> resend(id), "!Delete", (Runnable) () -> deleteRegistrants(null, id));
            LinearLayout row = ui.listRow(list, check, nm.isEmpty() ? J.str(r, "email") : nm,
                    J.str(r, "email") + " · " + Format.formatWhen(J.str(r, "created_at", "registered_at")), null, Collections.singletonList(menu));
            row.setOnClickListener(v -> viewRegistrant(id));
        }
    }

    private void addRegistrant() {
        LinearLayout form = ui.column();
        EditText first = ui.field(form, "First name", "");
        EditText last = ui.field(form, "Last name", "");
        EditText email = ui.field(form, "E-mail", "", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        ui.formDialog("Add registrant", form, "Add", () -> {
            if (Ui.value(first).isEmpty() || Ui.value(email).isEmpty()) {
                ui.toast("First name and e-mail are required.");
                return false;
            }
            Map<String, Object> p = q("email", Ui.value(email), "first_name", Ui.value(first), "last_name", Ui.value(last));
            call("webinars.createRegistrant", p, c -> c.webinars().createRegistrant(p), r -> {
                ui.toast(J.strOr(r, "Registrant added.", "message"));
                loadTab();
            });
            return true;
        });
    }

    private void viewRegistrant(int id) {
        Map<String, Object> p = q("registrant_id", id);
        call("webinars.viewRegistrant", p, c -> c.webinars().viewRegistrant(p), r -> {
            JsonObject reg = J.obj(r, "registrant", "data.registrant");
            LinearLayout box = ui.column();
            ui.kv(box, "Name", (J.str(reg, "first_name") + " " + J.str(reg, "last_name")).trim());
            ui.kv(box, "E-mail", J.str(reg, "email"));
            ui.kv(box, "Registered", Format.formatWhen(J.str(reg, "created_at", "registered_at")));
            ui.kvCopy(box, "Join link", J.str(reg, "join_url"));
            ui.formDialog("Registrant", box, "Close", () -> true);
        });
    }

    private void resend(int id) {
        Map<String, Object> p = q("registrant_id", id);
        call("webinars.resendRegistrantEmail", p, c -> c.webinars().resendRegistrantEmail(p),
                r -> ui.toast(J.strOr(r, "E-mail sent again.", "message")));
    }

    private void deleteRegistrants(List<Integer> ids, Integer id) {
        String what = ids != null ? ids.size() + " registrants" : "this registrant";
        ui.confirm("Delete " + what + "?", "Their join links stop working.", "Delete", true, () -> {
            Map<String, Object> p = q();
            if (ids != null) {
                p.put("registrant_ids", ids);
            } else {
                p.put("registrant_id", id);
            }
            call("webinars.deleteRegistrants", p, c -> c.webinars().deleteRegistrants(p), r -> {
                ui.toast(J.strOr(r, "Deleted.", "message"));
                loadTab();
            });
        });
    }

    /** Import from pasted lines, a CSV file or a contact group (importRegistrants). */
    private void importRegistrants() {
        call("contacts.listGroups", J.m(), c -> c.contacts().listGroups(), groupsRes -> {
            List<JsonObject> groups = J.list(groupsRes, "groups", "contact_groups");
            List<String> values = new ArrayList<>(Collections.singletonList(""));
            List<String> labels = new ArrayList<>(Collections.singletonList("No group"));
            for (JsonObject g : groups) {
                values.add(J.str(g, "id", "group_id"));
                labels.add(J.str(g, "name"));
            }
            LinearLayout form = ui.column();
            EditText paste = ui.field(form, "Paste (one per line: e-mail, first name, last name)", "",
                    InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
            Ui.Dropdown group = ui.dropdown(form, "or a contact group", values, labels, "");
            final List<Map<String, Object>> fromCsv = new ArrayList<>();
            ui.muted(form, "or a CSV file with a header row: email, first_name, last_name").setPadding(0, ui.dp(8), 0, 0);
            android.widget.TextView chosen = ui.muted(form, "No file chosen");
            ui.button(form, "Choose CSV", Ui.Style.OUTLINED, v -> activity.pickFile(new String[] {"text/csv", "text/comma-separated-values", "text/plain"}, uri -> {
                try {
                    fromCsv.clear();
                    fromCsv.addAll(Forms.parseCsv(new String(activity.readBytes(uri), StandardCharsets.UTF_8)));
                    chosen.setText(activity.displayName(uri) + ": " + fromCsv.size() + " rows");
                } catch (java.io.IOException e) {
                    ui.toast(e.getMessage());
                }
            }));
            ui.formDialog("Import registrants", form, "Import", () -> {
                Map<String, Object> p = q();
                List<Map<String, Object>> rows = new ArrayList<>(Forms.parseRegistrantLines(Ui.value(paste)));
                rows.addAll(fromCsv);
                if (!rows.isEmpty()) {
                    p.put("registrants", rows);
                }
                if (!group.value().isEmpty()) {
                    p.put("contact_group_id", parseInt(group.value()));
                }
                if (!p.containsKey("registrants") && !p.containsKey("contact_group_id")) {
                    ui.toast("Paste some lines, choose a CSV file or pick a contact group.");
                    return false;
                }
                call("webinars.importRegistrants", p, c -> c.webinars().importRegistrants(p), r -> {
                    ui.toast(Forms.importSummary(r));
                    loadTab();
                });
                return true;
            });
        });
    }

    /** exportRegistrants returns CSV text (callText); it is saved where the user chooses. */
    private void exportCsv() {
        Map<String, Object> p = q();
        call("webinars.exportRegistrants", p, c -> c.webinars().exportRegistrants(p), csv ->
                activity.saveFile("registrants-" + room.replaceAll("[^A-Za-z0-9_-]", "") + ".csv", uri -> {
                    try {
                        activity.writeText(uri, csv);
                        ui.toast("Saved " + activity.displayName(uri) + ".");
                    } catch (java.io.IOException e) {
                        ui.toast(e.getMessage());
                    }
                }));
    }

    // ---- Payments ----

    private void buildPayments(LinearLayout body) {
        LinearLayout list = ui.listCard(body);
        if (payments.isEmpty() && !loading) {
            ui.empty(list, "No payments. Free webinars have no payments; set a price on the Registration tab to sell seats.");
        }
        for (JsonObject pay : payments) {
            String status = J.str(pay, "status");
            Ui.Kind kind = status.equals("paid") || status.equals("succeeded") ? Ui.Kind.SUCCESS : status.contains("refund") ? Ui.Kind.WARNING : Ui.Kind.MUTED;
            List<View> badges = Arrays.asList(ui.badge(Format.money(J.str(pay, "amount"), J.str(pay, "currency")), Ui.Kind.PRIMARY),
                    ui.badge(Format.humanize(status), kind), ui.badge(Format.humanize(J.str(pay, "gateway")), Ui.Kind.MUTED));
            ui.listRow(list, null, J.strOr(pay, J.str(pay, "email"), "name"),
                    J.str(pay, "email") + " · paid " + Format.formatWhen(J.str(pay, "paid_at")), badges, null);
        }
    }

    // ---- People ----

    private void buildPeople(LinearLayout body) {
        if (peopleMissing) {
            ui.alert(body, "People isn't available yet: your Meet Hour server doesn't offer the webinar participants API. "
                    + "Use the role links on the Overview tab meanwhile.", Ui.Kind.INFO);
            return;
        }
        LinearLayout list = ui.listCard(body);
        if (participants.isEmpty() && !loading) {
            ui.empty(list, "No people yet. Add panelists, presenters and moderators.");
        }
        for (JsonObject person : participants) {
            String id = J.str(person, "id", "participant_id");
            String join = J.str(person, "joinUrl", "join_url", "mainJoinUrl");
            List<Object> items = new ArrayList<>();
            if (!join.isEmpty()) {
                items.addAll(Arrays.asList("Copy link", (Runnable) () -> ui.copy("link", join)));
            }
            items.addAll(Arrays.asList("Change role or destination", (Runnable) () -> personDialog(person), "!Remove", (Runnable) () -> removePerson(id)));
            List<View> badges = Arrays.asList(ui.badge(Format.humanize(J.str(person, "role")), Ui.Kind.PRIMARY),
                    ui.badge(Format.humanize(J.strOr(person, "main", "initialDestination", "initial_destination")), Ui.Kind.MUTED));
            ui.listRow(list, ui.avatar(Format.initials(J.str(person, "name"))), J.str(person, "name"), J.str(person, "email"), badges,
                    Collections.singletonList(ui.menuButton("Person actions", items.toArray())));
        }
        ui.button(body, "Add person", Ui.Style.FILLED, v -> personDialog(null));
    }

    private void personDialog(JsonObject person) {
        LinearLayout form = ui.column();
        EditText nm = person == null ? ui.field(form, "Name", "") : null;
        EditText email = person == null ? ui.field(form, "E-mail (optional)", "", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS) : null;
        Ui.Dropdown role = ui.dropdown(form, "Role", person == null ? "panelist" : J.str(person, "role"), "moderator", "Moderator",
                "panelist", "Panelist", "presenter", "Presenter", "participant", "Participant", "visitor", "Visitor");
        Ui.Dropdown dest = ui.dropdown(form, "Initial destination", person == null ? "main" : J.strOr(person, "main", "initialDestination", "initial_destination"),
                "main", "Main", "backstage", "Backstage");
        MaterialCheckBox notify = ui.checkbox(form, "Notify (e-mail the role link)", true);
        ui.formDialog(person == null ? "Add person" : "Change " + J.str(person, "name"), form, person == null ? "Add" : "Save", () -> {
            if (person == null) {
                if (Ui.value(nm).isEmpty()) {
                    ui.toast("Enter a name.");
                    return false;
                }
                Map<String, Object> p = q("name", Ui.value(nm), "role", role.value(), "initial_destination", dest.value(), "notify", notify.isChecked());
                if (!Ui.value(email).isEmpty()) {
                    p.put("email", Ui.value(email));
                }
                call("webinars.addParticipant", p, c -> c.webinars().addParticipant(p), r -> {
                    ui.toast(J.strOr(r, "Added.", "message"));
                    loadTab();
                }, this::peopleError);
            } else {
                Map<String, Object> p = q("participant_id", J.str(person, "id", "participant_id"), "role", role.value(),
                        "initial_destination", dest.value(), "notify", notify.isChecked());
                call("webinars.updateParticipant", p, c -> c.webinars().updateParticipant(p), r -> {
                    ui.toast(J.strOr(r, "Saved.", "message"));
                    loadTab();
                }, this::peopleError);
            }
            return true;
        });
    }

    private void removePerson(String id) {
        ui.confirm("Remove this person?", "Their link stops working and they get a cancellation e-mail.", "Remove", true, () -> {
            Map<String, Object> p = q("participant_id", id);
            call("webinars.removeParticipant", p, c -> c.webinars().removeParticipant(p), r -> {
                ui.toast(J.strOr(r, "Removed.", "message"));
                loadTab();
            }, this::peopleError);
        });
    }

    private void peopleError(Throwable e) {
        if (Session.statusOf(e) == 404 && participants.isEmpty()) {
            peopleMissing = true;
            render();
        } else {
            ui.toast(Session.describeError(e));
        }
    }
}
