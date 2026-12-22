using System.Collections.Concurrent;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using MeethourExample.Example;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.Extensions.Primitives;
using Xunit;

namespace MeethourExample.Tests;

/// <summary>A fake Meet Hour API on localhost; records every request it receives.</summary>
public sealed class FakeApi : IDisposable
{
    private readonly HttpListener _listener = new();
    public ConcurrentQueue<(string Path, string ContentType, string Body)> Hits { get; } = new();
    public volatile bool ParticipantsMissing;
    public string BaseUrl { get; }

    public FakeApi()
    {
        var probe = new TcpListener(IPAddress.Loopback, 0);
        probe.Start();
        var port = ((IPEndPoint)probe.LocalEndpoint).Port;
        probe.Stop();
        BaseUrl = $"http://127.0.0.1:{port}";
        _listener.Prefixes.Add(BaseUrl + "/");
        _listener.Start();
        _ = Task.Run(Loop);
    }

    private async Task Loop()
    {
        while (_listener.IsListening)
        {
            HttpListenerContext ctx;
            try { ctx = await _listener.GetContextAsync(); } catch { return; }
            var path = ctx.Request.Url!.AbsolutePath;
            using var reader = new StreamReader(ctx.Request.InputStream, Encoding.Latin1);
            Hits.Enqueue((path, ctx.Request.ContentType ?? "", await reader.ReadToEndAsync()));
            var (status, type, body) = Respond(path);
            var bytes = Encoding.UTF8.GetBytes(body);
            ctx.Response.StatusCode = status;
            ctx.Response.ContentType = type;
            await ctx.Response.OutputStream.WriteAsync(bytes);
            ctx.Response.Close();
        }
    }

    private (int, string, string) Respond(string path)
    {
        const string json = "application/json";
        if (path.EndsWith("oauth/token")) return (200, json, "{\"access_token\":\"tok\",\"refresh_token\":\"ref\"}");
        if (path.EndsWith("userdetails")) return (200, json, "{\"success\":{\"id\":1,\"email\":\"host@example.test\"}}");
        if (path.EndsWith("webinar/view")) return (200, json, "{\"success\":true,\"room\":\"WB1\",\"joinURL\":\"https://meethour.io/WB1\",\"schedule\":{\"title\":\"Launch\",\"startAt\":1798452000000,\"endAt\":1798455600000,\"timezone\":\"UTC\"},\"registration\":{\"mode\":\"page\"}}");
        if (path.EndsWith("webinar/token")) return (200, json, "{\"success\":true,\"jwt\":\"j\",\"joinURL\":\"https://meethour.io/WB1?jwt=j\"}");
        if (path.EndsWith("registration/view")) return (200, json, "{\"success\":true,\"room\":\"WB1\",\"registration\":{\"mode\":\"page\",\"open\":true,\"capacity\":100,\"fields\":{\"phone\":\"required\"},\"questions\":[{\"label\":\"Role?\",\"type\":\"select\",\"required\":true,\"options\":[\"Dev\",\"PM\"]}],\"highlights\":[\"Live demo\"],\"price\":{\"amount\":1250,\"currency\":\"usd\"},\"reminders\":[60]}}");
        if (path.EndsWith("registrants/list")) return (200, json, "{\"success\":true,\"registrants\":[{\"id\":7,\"first_name\":\"Raj\",\"last_name\":\"K\",\"email\":\"raj@example.test\"}]}");
        if (path.EndsWith("payments/list")) return (200, json, "{\"success\":true,\"payments\":[{\"id\":1,\"name\":\"Raj\",\"email\":\"raj@example.test\",\"amount\":1250,\"currency\":\"usd\",\"gateway\":\"stripe\",\"status\":\"paid\",\"paid_at\":\"2026-12-23 10:00:00\"}]}");
        if (path.EndsWith("participants/list") && ParticipantsMissing) return (404, json, "{\"message\":\"Not Found\"}");
        if (path.EndsWith("participants/list")) return (200, json, "{\"success\":true,\"participants\":[{\"id\":\"p1\",\"name\":\"Anna\",\"email\":\"anna@example.test\",\"role\":\"panelist\",\"initialDestination\":\"backstage\",\"joinUrl\":\"https://meethour.io/WB1?jwt=p\"}]}");
        if (path.EndsWith("registrants/export")) return (200, "text/csv", "email,first_name\nraj@example.test,Raj\n");
        if (path.EndsWith("registrants/import")) return (200, json, "{\"success\":true,\"added\":2,\"already\":1,\"skipped\":0,\"errors\":[]}");
        return (200, json, "{\"success\":true,\"message\":\"OK\"}");
    }

    public bool Hit(string path) => Hits.Any(h => h.Path.EndsWith(path, StringComparison.Ordinal));

    public void Dispose() => _listener.Stop();
}

[CollectionDefinition("api", DisableParallelization = true)]
public class ApiCollection : ICollectionFixture<FakeApi>;

[Collection("api")]
public class WebinarsTests
{
    private readonly FakeApi _api;

    public WebinarsTests(FakeApi api)
    {
        _api = api;
        var conn = Connection.Instance;
        if (!conn.IsConnected || conn.BaseUrl != api.BaseUrl)
        {
            conn.BaseUrl = api.BaseUrl;
            conn.ClientId = "cid";
            conn.ClientSecret = "sec";
            conn.Username = "host@example.test";
            conn.Password = "pw";
            Assert.True(conn.Connect(new Ctx(Request("GET", new()))).GetAwaiter().GetResult());
        }
        _api.Hits.Clear();
        _api.ParticipantsMissing = false;
        conn.Flash = null;
    }

    private static HttpRequest Request(string method, Dictionary<string, string> values, (string Name, byte[] Bytes, string File, string Type)? file = null)
    {
        var http = new DefaultHttpContext();
        http.Request.Method = method;
        http.Request.Host = new HostString("localhost");
        var dict = values.ToDictionary(kv => kv.Key, kv => new StringValues(kv.Value));
        if (method == "GET")
        {
            http.Request.QueryString = QueryString.Create(values!);
            return http.Request;
        }
        var files = new FormFileCollection();
        if (file is { } f)
        {
            var ms = new MemoryStream(f.Bytes);
            files.Add(new FormFile(ms, 0, f.Bytes.Length, f.Name, f.File) { Headers = new HeaderDictionary(), ContentType = f.Type });
        }
        http.Request.ContentType = file == null ? "application/x-www-form-urlencoded" : "multipart/form-data; boundary=x";
        http.Features.Set<IFormFeature>(new FormFeature(new FormCollection(dict, files)));
        return http.Request;
    }

    private static Ui.C? Find(object? node, string type) => node switch
    {
        Ui.C c when c.Str("type") == type => c,
        Ui.C c => c.Values.Select(v => Find(v, type)).FirstOrDefault(x => x != null),
        System.Collections.IEnumerable list and not string => list.Cast<object?>().Select(v => Find(v, type)).FirstOrDefault(x => x != null),
        _ => null,
    };

    private static string Dump(object? node) => node switch
    {
        Ui.C c => string.Join(" ", c.Select(kv => kv.Key + "=" + Dump(kv.Value))),
        string s => s,
        System.Collections.IEnumerable list => string.Join(" ", list.Cast<object?>().Select(Dump)),
        _ => node?.ToString() ?? "",
    };

    [Fact]
    public async Task WebinarShowsTheFiveTabs()
    {
        var p = await Webinars.Render(new Ctx(Request("GET", new() { ["webinar"] = "WB1", ["tab"] = "payments" })));
        var tabs = Find(p, "tabs");
        Assert.NotNull(tabs);
        Assert.Equal(new[] { "Overview", "Registration", "Registrants", "Payments", "People" }, tabs!.Items("tabs").Select(t => t.Str("label")));
        Assert.True(tabs.Items("tabs").ElementAt(3).Bool("selected"));
        var all = Dump(p);
        Assert.Contains("12.50 USD", all);
        Assert.Contains("Raj", all);
        Assert.Contains("Anna", all);
        Assert.Contains("Role? | select | required | Dev; PM", all);
        foreach (var path in new[] { "webinar/view", "webinar/token", "registration/view", "registrants/list", "payments/list", "participants/list" })
            Assert.True(_api.Hit(path), path);
    }

    [Fact]
    public async Task PeopleTabShowsANoticeWhenTheApiLacksParticipants()
    {
        _api.ParticipantsMissing = true;
        var ctx = new Ctx(Request("GET", new() { ["webinar"] = "WB1", ["tab"] = "people" }));
        var p = await Webinars.Render(ctx);
        var all = Dump(p);
        Assert.Contains("kind=info", all);
        Assert.Contains("People isn't available yet", all);
        Assert.DoesNotContain(ctx.Alerts, a => a.Str("title").Contains("listParticipants"));
    }

    [Theory]
    [InlineData("op=registrant&email=a@example.test&first_name=A", "webinar/registrants/create")]
    [InlineData("op=registrant-delete&registrant_id=7", "webinar/registrants/delete")]
    [InlineData("op=resend&registrant_id=7", "webinar/registrants/resend")]
    [InlineData("op=import&paste=a@example.test, A", "webinar/registrants/import")]
    [InlineData("op=person-add&name=Anna&role=panelist&notify=1", "webinar/participants/add")]
    [InlineData("op=person-update&participant_id=p1&role=presenter&initial_destination=main", "webinar/participants/update")]
    [InlineData("op=person-remove&participant_id=p1", "webinar/participants/remove")]
    [InlineData("op=registration&mode=page&open=1&price_amount=12.5", "webinar/registration/update")]
    [InlineData("op=delete", "webinar/delete")]
    [InlineData("op=schedule&title=Launch&startAt=2026-12-28T10:00&endAt=2026-12-28T11:00&registration_mode=page&registration_capacity=50&notify=1", "webinar/schedule")]
    public async Task FormsPostToTheRightSdkMethod(string form, string path)
    {
        var values = form.Split('&').Select(x => x.Split('=', 2)).ToDictionary(x => x[0], x => x[1]);
        values["webinar"] = "WB1";
        var p = await Webinars.Render(new Ctx(Request("POST", values)));
        Assert.NotEqual("", p.RedirectTo);
        Assert.True(_api.Hit(path), path + " was called; got " + string.Join(", ", _api.Hits.Select(h => h.Path)));
    }

    [Fact]
    public async Task ScheduleSendsRegistrationAndNotify()
    {
        await Webinars.Render(new Ctx(Request("POST", new()
        {
            ["op"] = "schedule", ["title"] = "Launch", ["startAt"] = "2026-12-28T10:00", ["endAt"] = "2026-12-28T11:00",
            ["registration_mode"] = "page", ["registration_capacity"] = "50", ["notify"] = "1",
        })));
        var body = JsonDocument.Parse(_api.Hits.First(h => h.Path.EndsWith("webinar/schedule")).Body).RootElement;
        Assert.Equal("page", body.GetProperty("registration").GetProperty("mode").GetString());
        Assert.Equal(50, body.GetProperty("registration").GetProperty("capacity").GetInt32());
        Assert.True(body.GetProperty("notify").GetBoolean());
    }

    [Fact]
    public async Task RegistrationWithABannerIsSentAsMultipart()
    {
        await Webinars.Render(new Ctx(Request("POST", new() { ["op"] = "registration", ["webinar"] = "WB1", ["mode"] = "page", ["field_phone"] = "required" },
            ("banner", new byte[] { 0x89, (byte)'P', (byte)'N', (byte)'G' }, "banner.png", "image/png"))));
        var hit = _api.Hits.First(h => h.Path.EndsWith("registration/update"));
        Assert.StartsWith("multipart/form-data", hit.ContentType);
        Assert.Contains("banner.png", hit.Body);
    }

    [Fact]
    public async Task ExportIsACsvDownload()
    {
        var p = await Webinars.Render(new Ctx(Request("GET", new() { ["webinar"] = "WB1", ["export"] = "csv" })));
        Assert.True(p.IsDownload);
        Assert.Equal("webinar-WB1-registrants.csv", p.Str("downloadName"));
        Assert.StartsWith("text/csv", p.Str("downloadType"));
        Assert.Contains("raj@example.test", p.Str("downloadContent"));
    }

    [Fact]
    public void ParsesQuestionsAndMoney()
    {
        var q = Webinars.ParseQuestions("Role? | select | required | Dev; PM\nNotes");
        Assert.Equal("select", q[0]["type"]);
        Assert.Equal(true, q[0]["required"]);
        Assert.Equal(new[] { "Dev", "PM" }, (List<string>)q[0]["options"]!);
        Assert.Equal("text", q[1]["type"]);
        Assert.Equal("12.50 USD", Webinars.Money("1250", "usd"));
        Assert.Equal("1250 JPY", Webinars.Money("1250", "jpy"));
    }
}
