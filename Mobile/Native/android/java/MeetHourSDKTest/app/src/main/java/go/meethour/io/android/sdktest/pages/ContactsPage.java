package go.meethour.io.android.sdktest.pages;

import android.text.InputType;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;

import com.google.android.material.checkbox.MaterialCheckBox;
import com.google.android.material.chip.ChipGroup;
import com.google.gson.JsonObject;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.Format;
import go.meethour.io.android.sdktest.core.Forms;
import go.meethour.io.android.sdktest.core.J;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/** Contacts: contacts and groups, search, add / edit, bulk add to a group, CSV import into a group. */
public class ContactsPage extends Page {
    private static final int PAGE_SIZE = 20;

    private int tab;
    private String search = "";
    private final List<JsonObject> contacts = new ArrayList<>();
    private final List<JsonObject> groups = new ArrayList<>();
    private final Set<Integer> selected = new LinkedHashSet<>();
    private int page = 1;
    private int totalPages = 1;
    private boolean loading;
    private Throwable error;
    private JsonObject openGroup;
    private final List<JsonObject> members = new ArrayList<>();

    public ContactsPage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "Contacts";
    }

    @Override
    public String subtitle() {
        return "People you can invite to meetings.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_people;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("contacts.listContacts", "contacts.searchContacts", "contacts.addContact", "contacts.editContact",
                "contacts.deleteContact", "contacts.listGroups", "contacts.addGroup", "contacts.editGroup", "contacts.deleteGroup",
                "contacts.listGroupContacts", "contacts.addContactsToGroup", "contacts.removeContactsFromGroup",
                "contacts.importGroupContacts");
    }

    @Override
    protected void load() {
        loadContacts(true);
        loadGroups();
    }

    private void loadContacts(boolean reset) {
        if (reset) {
            page = 1;
            contacts.clear();
        }
        loading = true;
        error = null;
        render();
        if (!search.isEmpty()) {
            Map<String, Object> q = J.m("search_string", search);
            call("contacts.searchContacts", q, c -> c.contacts().searchContacts(q), res -> {
                contacts.addAll(J.list(res, "usercontacts", "contacts"));
                totalPages = 1;
                loading = false;
                render();
            }, this::failed);
            return;
        }
        Map<String, Object> q = J.m("limit", PAGE_SIZE, "page", page);
        call("contacts.listContacts", q, c -> c.contacts().listContacts(q), res -> {
            contacts.addAll(J.list(res, "contacts"));
            totalPages = J.integer(res, 1, "total_pages", "data.total_pages", "last_page");
            loading = false;
            render();
        }, this::failed);
    }

    private void failed(Throwable e) {
        loading = false;
        error = e;
        render();
    }

    private void loadGroups() {
        call("contacts.listGroups", J.m(), c -> c.contacts().listGroups(), res -> {
            groups.clear();
            groups.addAll(J.list(res, "groups", "contact_groups"));
            render();
        }, e -> {
            // The Groups tab shows the error when opened.
            error = e;
            render();
        });
    }

    private void loadMembers() {
        Map<String, Object> q = J.m("group_id", groupId(openGroup), "limit", 50, "page", 1);
        call("contacts.listGroupContacts", q, c -> c.contacts().listGroupContacts(q), res -> {
            members.clear();
            members.addAll(J.list(res, "contacts", "group_contacts", "members"));
            render();
        });
    }

    private static int groupId(JsonObject g) {
        return J.integer(g, 0, "id", "group_id");
    }

    private static String fullName(JsonObject c) {
        return (J.str(c, "firstname", "first_name") + " " + J.str(c, "lastname", "last_name")).trim();
    }

    @Override
    protected void build(LinearLayout body) {
        ui.tabs(body, new String[] {"Contacts", "Groups"}, tab, i -> {
            tab = i;
            openGroup = null;
            render();
        });
        if (error != null) {
            errorAlert(body, error);
        }
        if (tab == 0) {
            buildContacts(body);
        } else if (openGroup != null) {
            buildGroup(body);
        } else {
            buildGroups(body);
        }
    }

    private void buildContacts(LinearLayout body) {
        LinearLayout tools = ui.card(body, null);
        EditText q = ui.field(tools, "Search by name or e-mail", search, InputType.TYPE_CLASS_TEXT);
        q.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH);
        q.setOnEditorActionListener((v, action, ev) -> {
            search = Ui.value(q);
            loadContacts(true);
            return true;
        });
        ChipGroup b = ui.flow(tools);
        ui.button(b, "Search", Ui.Style.OUTLINED, v -> {
            search = Ui.value(q);
            loadContacts(true);
        });
        ui.button(b, "Add contact", Ui.Style.FILLED, v -> contactDialog(null));
        if (!selected.isEmpty()) {
            ui.button(b, "Add " + selected.size() + " to a group", Ui.Style.OUTLINED, v -> addSelectedToGroup());
        }

        LinearLayout list = ui.listCard(body);
        if (contacts.isEmpty() && loading) {
            ui.loading(list);
        } else if (contacts.isEmpty()) {
            ui.empty(list, search.isEmpty() ? "No contacts yet. Add a contact to invite people to meetings." : "No contacts match.");
        }
        for (JsonObject c : contacts) {
            int id = J.integer(c, 0, "id");
            MaterialCheckBox check = ui.checkbox(null, "", selected.contains(id));
            check.setContentDescription("Select " + J.str(c, "email"));
            check.setOnCheckedChangeListener((x, on) -> {
                if (on) {
                    selected.add(id);
                } else {
                    selected.remove(id);
                }
                render();
            });
            String name = fullName(c);
            View menu = ui.menuButton("Contact actions", "Edit", (Runnable) () -> contactDialog(c), "!Delete", (Runnable) () -> deleteContact(c));
            LinearLayout row = ui.listRow(list, check, name.isEmpty() ? J.str(c, "email") : name,
                    J.str(c, "email") + (J.str(c, "phone").isEmpty() ? "" : " · " + J.str(c, "phone")), null, Collections.singletonList(menu));
            row.setOnClickListener(v -> contactDialog(c));
        }
        if (page < totalPages) {
            ui.button(list, loading ? "Loading…" : "Load more", Ui.Style.OUTLINED, v -> {
                page++;
                loadContacts(false);
            }).setEnabled(!loading);
        }
    }

    private void contactDialog(JsonObject c) {
        LinearLayout form = ui.column();
        EditText first = ui.field(form, "First name", J.str(c, "firstname", "first_name"));
        EditText last = ui.field(form, "Last name", J.str(c, "lastname", "last_name"));
        EditText email = ui.field(form, "E-mail", J.str(c, "email"), InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        EditText phone = ui.field(form, "Phone", J.str(c, "phone"), InputType.TYPE_CLASS_PHONE);
        ui.formDialog(c == null ? "Add contact" : "Edit contact", form, c == null ? "Add" : "Save", () -> {
            if (Ui.value(first).isEmpty() || Ui.value(email).isEmpty()) {
                ui.toast("First name and e-mail are required.");
                return false;
            }
            Map<String, Object> q = J.m("firstname", Ui.value(first), "lastname", Ui.value(last), "email", Ui.value(email), "phone", Ui.value(phone));
            if (c == null) {
                call("contacts.addContact", q, x -> x.contacts().addContact(q), r -> {
                    ui.toast(J.strOr(r, "Contact added.", "message"));
                    loadContacts(true);
                });
            } else {
                q.put("contact_id", J.integer(c, 0, "id"));
                call("contacts.editContact", q, x -> x.contacts().editContact(q), r -> {
                    ui.toast(J.strOr(r, "Contact saved.", "message"));
                    loadContacts(true);
                });
            }
            return true;
        });
    }

    private void deleteContact(JsonObject c) {
        ui.confirm("Delete this contact?", "Removes " + J.str(c, "email") + " from your contacts.", "Delete", true, () -> {
            Map<String, Object> q = J.m("contact_id", J.integer(c, 0, "id"));
            call("contacts.deleteContact", q, x -> x.contacts().deleteContact(q), r -> {
                ui.toast("Contact deleted.");
                selected.remove(J.integer(c, 0, "id"));
                loadContacts(true);
            });
        });
    }

    private void addSelectedToGroup() {
        if (groups.isEmpty()) {
            ui.toast("Add a group on the Groups tab first.");
            return;
        }
        String[] names = new String[groups.size()];
        for (int i = 0; i < groups.size(); i++) {
            names[i] = J.str(groups.get(i), "name");
        }
        new com.google.android.material.dialog.MaterialAlertDialogBuilder(activity)
                .setTitle("Add " + selected.size() + " contacts to")
                .setItems(names, (d, which) -> {
                    JsonObject g = groups.get(which);
                    Map<String, Object> q = J.m("group_id", groupId(g), "contact_id", new ArrayList<>(selected));
                    call("contacts.addContactsToGroup", q, x -> x.contacts().addContactsToGroup(q), r -> {
                        ui.toast(J.strOr(r, "Added to " + J.str(g, "name") + ".", "message"));
                        selected.clear();
                        render();
                    });
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void buildGroups(LinearLayout body) {
        LinearLayout list = ui.listCard(body);
        if (groups.isEmpty()) {
            ui.empty(list, "No groups yet. Groups let you invite several contacts at once.");
        }
        for (JsonObject g : groups) {
            String count = J.str(g, "contacts_count", "total_contacts");
            View menu = ui.menuButton("Group actions", "Members", (Runnable) () -> openGroup(g), "Edit", (Runnable) () -> groupDialog(g),
                    "!Delete", (Runnable) () -> deleteGroup(g));
            LinearLayout row = ui.listRow(list, ui.avatar(Format.initials(J.str(g, "name"))), J.str(g, "name"),
                    J.str(g, "description") + (count.isEmpty() ? "" : (J.str(g, "description").isEmpty() ? "" : " · ") + count + " contacts"),
                    null, Collections.singletonList(menu));
            row.setOnClickListener(v -> openGroup(g));
        }
        ui.button(body, "Add group", Ui.Style.FILLED, v -> groupDialog(null));
    }

    private void openGroup(JsonObject g) {
        openGroup = g;
        members.clear();
        render();
        loadMembers();
    }

    private void buildGroup(LinearLayout body) {
        LinearLayout card = ui.card(body, "Group: " + J.str(openGroup, "name"));
        ui.muted(card, J.str(openGroup, "description"));
        ChipGroup b = ui.flow(card);
        ui.button(b, "Back to groups", Ui.Style.OUTLINED, v -> {
            openGroup = null;
            render();
        });
        ui.button(b, "Import CSV", Ui.Style.FILLED, v -> importCsv());
        ui.button(b, "Edit", Ui.Style.OUTLINED, v -> groupDialog(openGroup));
        ui.muted(card, "CSV: the first row is the header (email, firstname, lastname, phone). Add contacts to the group from the "
                + "Contacts tab by selecting them.").setPadding(0, ui.dp(8), 0, 0);
        LinearLayout list = ui.listCard(body);
        if (members.isEmpty()) {
            ui.empty(list, "No members yet.");
        }
        for (JsonObject c : members) {
            String name = fullName(c);
            View remove = ui.menuButton("Member actions", "!Remove from group", (Runnable) () -> removeMember(c));
            ui.listRow(list, ui.avatar(Format.initials(name.isEmpty() ? J.str(c, "email") : name)), name.isEmpty() ? J.str(c, "email") : name,
                    J.str(c, "email"), null, Collections.singletonList(remove));
        }
    }

    private void importCsv() {
        JsonObject g = openGroup;
        activity.pickFile(new String[] {"text/csv", "text/comma-separated-values", "text/plain", "application/vnd.ms-excel"}, uri -> {
            List<Map<String, Object>> rows;
            try {
                rows = Forms.parseCsv(new String(activity.readBytes(uri), StandardCharsets.UTF_8));
            } catch (java.io.IOException e) {
                ui.toast(e.getMessage());
                return;
            }
            if (rows.isEmpty()) {
                ui.toast("The CSV needs a header row and at least one contact.");
                return;
            }
            Map<String, Object> q = J.m("group_id", groupId(g), "contacts", rows);
            call("contacts.importGroupContacts", q, x -> x.contacts().importGroupContacts(q), r -> {
                String added = J.str(r, "data.added", "added");
                ui.toast(added.isEmpty() ? rows.size() + " rows sent. " + J.str(r, "message")
                        : "Added " + added + ", created " + J.strOr(r, "0", "data.created", "created") + ", skipped "
                        + J.strOr(r, "0", "data.skipped", "skipped") + ".");
                loadMembers();
            });
        });
    }

    private void removeMember(JsonObject c) {
        ui.confirm("Remove from group?", "Removes " + J.str(c, "email") + " from " + J.str(openGroup, "name") + ". The contact stays.", "Remove", true, () -> {
            Map<String, Object> q = J.m("group_id", groupId(openGroup), "contact_id", Collections.singletonList(J.integer(c, 0, "id", "contact_id")));
            call("contacts.removeContactsFromGroup", q, x -> x.contacts().removeContactsFromGroup(q), r -> {
                ui.toast("Removed.");
                loadMembers();
            });
        });
    }

    private void groupDialog(JsonObject g) {
        LinearLayout form = ui.column();
        EditText name = ui.field(form, "Group name", J.str(g, "name"));
        EditText description = ui.field(form, "Description", J.str(g, "description"));
        ui.formDialog(g == null ? "Add group" : "Edit group", form, g == null ? "Add" : "Save", () -> {
            if (Ui.value(name).isEmpty()) {
                ui.toast("Enter a group name.");
                return false;
            }
            Map<String, Object> q = J.m("name", Ui.value(name), "description", Ui.value(description));
            if (g == null) {
                call("contacts.addGroup", q, x -> x.contacts().addGroup(q), r -> {
                    ui.toast("Group added.");
                    loadGroups();
                });
            } else {
                q.put("group_id", groupId(g));
                call("contacts.editGroup", q, x -> x.contacts().editGroup(q), r -> {
                    ui.toast("Group saved.");
                    g.addProperty("name", Ui.value(name));
                    g.addProperty("description", Ui.value(description));
                    loadGroups();
                });
            }
            return true;
        });
    }

    private void deleteGroup(JsonObject g) {
        ui.confirm("Delete this group?", "Deletes " + J.str(g, "name") + ". Its contacts stay.", "Delete", true, () -> {
            Map<String, Object> q = J.m("group_id", groupId(g));
            call("contacts.deleteGroup", q, x -> x.contacts().deleteGroup(q), r -> {
                ui.toast("Group deleted.");
                loadGroups();
            });
        });
    }
}
