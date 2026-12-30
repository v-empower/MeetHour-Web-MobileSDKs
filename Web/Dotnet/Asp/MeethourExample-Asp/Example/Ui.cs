namespace MeethourExample.Example;

/// <summary>
/// The page model the Razor views render with the shared UI kit (Web/_shared/layout.html). A page is a list of
/// components; each component is a dictionary with a "type" and its own keys.
/// </summary>
public static class Ui
{
    /// <summary>A component, row, cell, field or action. A missing key reads as null.</summary>
    public class C : Dictionary<string, object?>
    {
        public new object? this[string key]
        {
            get => TryGetValue(key, out var v) ? v : null;
            set => base[key] = value;
        }

        public C Set(string key, object? value) { base[key] = value; return this; }

        public new C Add(string listKey, object item)
        {
            if (this[listKey] is not List<object> list) { list = new List<object>(); base[listKey] = list; }
            list.Add(item);
            return this;
        }

        public C Child(object item) => Add("children", item);
        public string Str(string key) => this[key]?.ToString() ?? "";
        public bool Bool(string key) => this[key] is true;
        public IEnumerable<C> Items(string key) => this[key] is System.Collections.IEnumerable e ? e.OfType<C>() : Enumerable.Empty<C>();
        public C? Get(string key) => this[key] as C;
    }

    public static C Make(string type) => new C().Set("type", type);
    public static C Alert(string kind, string title, string text) => Make("alert").Set("kind", kind).Set("title", title).Set("text", text);
    public static C Card(string title, string subtitle) => Make("card").Set("title", title).Set("subtitle", subtitle);
    public static C Stats() => Make("stats");
    public static C Stat(string label, string? value) => new C().Set("label", label).Set("value", string.IsNullOrEmpty(value) ? "—" : value);
    public static C Table(params string[] columns) => Make("table").Set("columns", columns.ToList()).Set("rows", new List<object>());
    public static C Row() => new C().Set("cells", new List<object>()).Set("actions", new List<object>());
    public static C Cell(string text) => new C().Set("text", text);
    public static C Kv() => Make("kv").Set("items", new List<object>());
    public static C Item(string key, string? value) => new C().Set("key", key).Set("value", string.IsNullOrEmpty(value) ? "—" : value);
    public static C Code(string text) => Make("code").Set("text", text);
    public static C Text(string text) => Make("text").Set("text", text);
    public static C Empty(string title, string text) => Make("empty").Set("title", title).Set("text", text);
    public static C Tabs() => Make("tabs");
    public static C Tab(string id, string label, bool selected) => new C().Set("id", id).Set("label", label).Set("selected", selected);
    public static C Buttons() => Make("buttons");
    public static C Modal(string id, string title) => Make("modal").Set("id", id).Set("title", title);
    public static C Video(string src) => Make("video").Set("src", src);

    public static C Link(string label, string href) => new C().Set("label", label).Set("href", href).Set("style", "");

    /// <summary>A button that POSTs hidden fields to <paramref name="action"/>, optionally after a confirm dialog.</summary>
    public static C Post(string label, string action, Dictionary<string, string> fields, string confirm) =>
        new C().Set("label", label).Set("post", action).Set("fields", fields).Set("confirm", confirm).Set("style", "");

    public static C Opens(string label, string modalId) => new C().Set("label", label).Set("modal", modalId).Set("style", "");

    public static C Form(string action, string method, string submit) =>
        Make("form").Set("action", action).Set("method", method).Set("submit", submit).Set("items", new List<object>());

    public static C Field(string type, string name, string label, string? value) =>
        new C().Set("kind", "field").Set("type", type).Set("name", name).Set("label", label).Set("value", value ?? "")
            .Set("id", "f-" + System.Text.RegularExpressions.Regex.Replace(name, "[^A-Za-z0-9_-]", ""));

    public static C Select(string name, string label, string value, List<C> options)
    {
        foreach (var o in options) o.Set("selected", o.Str("value") == value);
        return Field("select", name, label, value).Set("options", options);
    }

    public static C Option(string value, string label) => new C().Set("value", value).Set("label", label).Set("selected", false);

    public static List<C> Options(params string[] valueLabelPairs)
    {
        var output = new List<C>();
        for (var i = 0; i + 1 < valueLabelPairs.Length; i += 2) output.Add(Option(valueLabelPairs[i], valueLabelPairs[i + 1]));
        return output;
    }

    public static C Check(string name, string value, string label, bool isChecked) =>
        new C().Set("kind", "field").Set("type", "checkbox").Set("name", name).Set("value", value).Set("label", label).Set("checked", isChecked);

    public static C FormRow() => new C().Set("kind", "row").Set("items", new List<object>());
    public static C Fieldset(string legend) => new C().Set("kind", "fieldset").Set("legend", legend).Set("items", new List<object>());
    public static C Checks() => new C().Set("kind", "checks").Set("items", new List<object>());

    /// <summary>A numbered form section (Schedule): 1 Basics, 2 When, 3 People, 4 Meeting tools.</summary>
    public static C Section(int step, string legend) => new C().Set("kind", "section").Set("step", step).Set("legend", legend).Set("items", new List<object>());

    /// <summary>A grid of meeting tool cards; its items come from <see cref="Tool"/>.</summary>
    public static C Tools() => new C().Set("kind", "tools").Set("items", new List<object>());

    /// <summary>A checkbox shown as a tool card with a small coloured mark (tone: "", warning, success, violet).</summary>
    public static C Tool(string name, string value, string label, bool isChecked, string mark, string tone) =>
        Check(name, value, label, isChecked).Set("mark", mark).Set("tone", tone);

    /// <summary>Radio cards (Join as); items come from <see cref="Person"/>.</summary>
    public static C People(string label) => new C().Set("kind", "people").Set("label", label).Set("items", new List<object>());

    public static C Person(string name, string value, string title, string role, string initials, string tone, bool isChecked) =>
        new C().Set("kind", "person").Set("name", name).Set("value", value).Set("title", title).Set("role", role)
            .Set("initials", initials).Set("tone", tone).Set("checked", isChecked);

    /// <summary>The Meetings list (layout.html): rows from <see cref="MeetingRow"/>, an empty state and pagination.</summary>
    public static C Meetings() => Make("meetings").Set("rows", new List<object>());

    public static C MeetingRow(string day, string time, string title, string href, string meetingId, bool recurring, bool organizer) =>
        new C().Set("day", day).Set("time", time).Set("initials", Initials(title)).Set("title", title).Set("href", href)
            .Set("meetingId", meetingId).Set("recurring", recurring).Set("organizer", organizer).Set("actions", new List<object>());

    /// <summary>The blue "Next meeting" card on Home.</summary>
    public static C NextMeeting(string label, string title, string meta) =>
        Make("nextMeeting").Set("label", label).Set("title", title).Set("meta", meta).Set("actions", new List<object>());

    public static C QuickActions() => Make("quickActions").Set("items", new List<object>());

    public static C Quick(string label, string sub, string href, string icon, string tone) =>
        new C().Set("label", label).Set("sub", sub).Set("href", href).Set("icon", icon).Set("tone", tone);

    /// <summary>Join: a side card (summary, form) and the dark stage that holds the conference.</summary>
    public static C JoinLayout() => Make("joinLayout").Set("side", new List<object>()).Set("stage", new List<object>());

    public static C Summary(string eyebrow, string title, string meta) => Make("summary").Set("eyebrow", eyebrow).Set("title", title).Set("meta", meta);

    /// <summary>"Weekly product sync" -> "WP"; anything without letters or digits -> "M".</summary>
    public static string Initials(string? text)
    {
        var output = "";
        foreach (var w in (text ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
        {
            var ch = w.FirstOrDefault(char.IsLetterOrDigit);
            if (ch != default) output += char.ToUpperInvariant(ch);
            if (output.Length == 2) break;
        }
        return output == "" ? "M" : output;
    }

    public static C NotConnected() =>
        Alert("warning", "Not connected", "Add your Meet Hour developer credentials in Settings (or in .env) to load this page.")
            .Set("href", "settings").Set("linkLabel", "Open Settings");
}

/// <summary>What the view renders: the shell (title, nav, connection badge) and the page's components.</summary>
public sealed class Page : Ui.C
{
    public const string Stack = "ASP.NET Core";

    /// <summary>Breadcrumb label per nav key (the nav key is also the page's icon name).</summary>
    private static readonly Dictionary<string, string> NavLabels = new()
    {
        ["home"] = "Home", ["settings"] = "Settings", ["meetings"] = "Meetings", ["schedule"] = "Schedule", ["join"] = "Join",
        ["contacts"] = "Contacts", ["hosts"] = "Hosts", ["recordings"] = "Recordings", ["transcriptions"] = "Transcriptions",
        ["analytics"] = "Analytics", ["webinars"] = "Webinars", ["subscription"] = "Subscription",
        ["notifications"] = "Notifications", ["webhooks"] = "Webhooks", ["explorer"] = "API Explorer",
    };

    public Page(string nav, string title, string subtitle)
    {
        Set("nav", nav).Set("title", title).Set("subtitle", subtitle);
        Set("components", new List<object>()).Set("headerActions", new List<object>());
    }

    public Page Add(Ui.C component) { Add("components", component); return this; }
    public Page Action(Ui.C action) { Add("headerActions", action); return this; }
    public Page Redirect(string to) { Set("redirect", to); return this; }
    public string RedirectTo => Str("redirect");

    /// <summary>A file to send instead of a page (the registrants CSV export).</summary>
    public Page Download(string fileName, string contentType, string content)
    {
        Set("downloadName", fileName).Set("downloadType", contentType).Set("downloadContent", content);
        return this;
    }

    public bool IsDownload => ContainsKey("downloadName");

    /// <summary>Adds the connection badge, alerts, field errors and the API panel. Call once before rendering.</summary>
    public Page Finish(Ctx ctx)
    {
        var conn = ctx.Conn;
        Set("stack", Stack).Set("connected", conn.IsConnected).Set("connectedAs", conn.Email);
        var nav = Str("nav");
        Set("crumb", NavLabels.TryGetValue(nav, out var crumb) ? crumb : Str("title"));
        Set("crumbParent", nav is "schedule" or "join");
        var top = new List<object>();
        if (conn.Flash != null) { top.Add(conn.Flash); conn.Flash = null; }
        top.AddRange(ctx.Alerts);
        Set("alerts", top).Set("calls", ctx.Calls);
        foreach (var c in Items("components")) MarkErrors(c, ctx);
        return this;
    }

    private static void MarkErrors(Ui.C node, Ctx ctx)
    {
        if (node.Str("kind") == "field" && ctx.FieldErrors.TryGetValue(node.Str("name").Replace("[]", ""), out var err)) node.Set("error", err);
        foreach (var key in new[] { "items", "children", "tabs", "side", "stage" })
            foreach (var child in node.Items(key)) MarkErrors(child, ctx);
    }
}
