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

    public static C NotConnected() =>
        Alert("warning", "Not connected", "Add your Meet Hour developer credentials in Settings (or in .env) to load this page.")
            .Set("href", "settings").Set("linkLabel", "Open Settings");
}

/// <summary>What the view renders: the shell (title, nav, connection badge) and the page's components.</summary>
public sealed class Page : Ui.C
{
    public const string Stack = "ASP.NET Core";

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
        foreach (var key in new[] { "items", "children", "tabs" })
            foreach (var child in node.Items(key)) MarkErrors(child, ctx);
    }
}
