package go.meethour.io.android.sdktest.pages;

import android.view.View;
import android.widget.LinearLayout;

import com.google.android.material.checkbox.MaterialCheckBox;
import com.google.gson.JsonObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.Format;
import go.meethour.io.android.sdktest.core.J;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/** Hosts: licensed hosts on the subscription, adding one from contacts, and each host's permissions. */
public class HostsPage extends Page {
    static final String[] PERMISSIONS = {"create_contact", "get_all_contacts", "get_own_contacts", "get_all_recordings",
        "get_own_recordings", "get_all_analytics", "get_own_analytics", "get_all_invoices", "get_own_invoice", "ui_settings",
        "theme_settings", "config_settings", "developer_settings"};

    private final List<JsonObject> hosts = new ArrayList<>();
    private final List<JsonObject> contacts = new ArrayList<>();
    private boolean loading;
    private Throwable error;

    public HostsPage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "Hosts";
    }

    @Override
    public String subtitle() {
        return "Licensed hosts on your subscription and what they may do.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_person;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("hosts.listHosts", "hosts.addHost", "hosts.editHost", "hosts.deleteHost", "hosts.listHostPermissions",
                "hosts.getHostPermissions", "hosts.saveHostPermissions", "contacts.listContacts");
    }

    @Override
    protected void load() {
        loading = true;
        error = null;
        render();
        call("hosts.listHosts", J.m(), c -> c.hosts().listHosts(), res -> {
            hosts.clear();
            hosts.addAll(J.list(res, "hosts"));
            loading = false;
            render();
        }, e -> {
            loading = false;
            error = e;
            render();
        });
        Map<String, Object> cq = J.m("limit", 100, "page", 1, "exclude_hosts", 1);
        call("contacts.listContacts", cq, c -> c.contacts().listContacts(cq), res -> {
            contacts.clear();
            contacts.addAll(J.list(res, "contacts"));
            render();
        }, e -> {
        });
    }

    private String subscriptionId() {
        return J.str(session.getUserDetails(), "subscription_id", "current_subscription_id", "subscription.subscription_id", "subscription.id");
    }

    @Override
    protected void build(LinearLayout body) {
        if (error != null) {
            errorAlert(body, error);
        }
        LinearLayout list = ui.listCard(body);
        if (hosts.isEmpty() && loading) {
            ui.loading(list);
        } else if (hosts.isEmpty()) {
            ui.empty(list, "No hosts yet. Add a contact as a host to give them a licence.");
        }
        for (JsonObject h : hosts) {
            String name = J.str(h, "name", "contact.name", "firstname", "first_name");
            String email = J.str(h, "email", "contact.email");
            View menu = ui.menuButton("Host actions", "Permissions", (Runnable) () -> permissions(h), "Change contact",
                    (Runnable) () -> chooseContact("Change contact", contact -> edit(h, contact)), "!Remove", (Runnable) () -> remove(h));
            LinearLayout row = ui.listRow(list, ui.avatar(Format.initials(name.isEmpty() ? email : name)), name.isEmpty() ? email : name, email,
                    Collections.singletonList(ui.badge(J.strOr(h, "Active", "status"), Ui.Kind.SUCCESS)), Collections.singletonList(menu));
            row.setOnClickListener(v -> permissions(h));
        }
        LinearLayout add = ui.card(body, "Add host from contacts");
        ui.muted(add, contacts.isEmpty() ? "Add contacts first: a host is a contact with a licence."
                : "Each host uses one licence of your subscription" + (subscriptionId().isEmpty() ? "." : " (" + subscriptionId() + ")."));
        ui.button(add, "Add host", Ui.Style.FILLED, v -> chooseContact("Add host", this::addHost)).setEnabled(!contacts.isEmpty());
    }

    private void chooseContact(String title, java.util.function.Consumer<JsonObject> onPick) {
        if (contacts.isEmpty()) {
            ui.toast("No contacts to choose from.");
            return;
        }
        String[] labels = new String[contacts.size()];
        for (int i = 0; i < contacts.size(); i++) {
            labels[i] = J.str(contacts.get(i), "email");
        }
        new com.google.android.material.dialog.MaterialAlertDialogBuilder(activity).setTitle(title)
                .setItems(labels, (d, which) -> onPick.accept(contacts.get(which)))
                .setNegativeButton("Cancel", null).show();
    }

    private void addHost(JsonObject contact) {
        Map<String, Object> q = J.m("usercontact_id", J.integer(contact, 0, "id"), "subscription_id", subscriptionId());
        call("hosts.addHost", q, c -> c.hosts().addHost(q), r -> {
            ui.toast(J.strOr(r, "Host added.", "message"));
            load();
        });
    }

    private void edit(JsonObject host, JsonObject contact) {
        Map<String, Object> q = J.m("host_id", J.integer(host, 0, "id", "host_id"), "usercontact_id", J.integer(contact, 0, "id"));
        call("hosts.editHost", q, c -> c.hosts().editHost(q), r -> {
            ui.toast(J.strOr(r, "Host saved.", "message"));
            load();
        });
    }

    private void remove(JsonObject host) {
        ui.confirm("Remove this host?", "Their licence is freed.", "Remove", true, () -> {
            Map<String, Object> q = J.m("host_id", J.integer(host, 0, "id", "host_id"));
            call("hosts.deleteHost", q, c -> c.hosts().deleteHost(q), r -> {
                ui.toast("Host removed.");
                load();
            });
        });
    }

    /** The permissions checklist: listHostPermissions for the labels, getHostPermissions for the values. */
    private void permissions(JsonObject host) {
        int hostId = J.integer(host, 0, "id", "host_id");
        call("hosts.listHostPermissions", J.m(), c -> c.hosts().listHostPermissions(), all -> {
            Map<String, Object> q = J.m("host_id", hostId);
            call("hosts.getHostPermissions", q, c -> c.hosts().getHostPermissions(q), res -> {
                JsonObject current = J.obj(res, "permissions", "host_permissions", "data.permissions", "data");
                LinearLayout form = ui.column();
                Map<String, MaterialCheckBox> boxes = new LinkedHashMap<>();
                for (String k : PERMISSIONS) {
                    boxes.put(k, ui.checkbox(form, Format.humanize(k), J.truthy(current.get(k))));
                }
                ui.formDialog("Permissions: " + J.str(host, "email", "name"), form, "Save", () -> {
                    Map<String, Object> save = J.m("host_id", hostId);
                    for (Map.Entry<String, MaterialCheckBox> e : boxes.entrySet()) {
                        save.put(e.getKey(), e.getValue().isChecked() ? 1 : 0);
                    }
                    call("hosts.saveHostPermissions", save, c -> c.hosts().saveHostPermissions(save),
                            r -> ui.toast(J.strOr(r, "Permissions saved.", "message")));
                    return true;
                });
            });
        });
    }
}
