using System.Text.Json;
using MeetHour;

namespace MeethourExample.Example;

/// <summary>One request: its parameters, the SDK calls it made, and the alerts and field errors to show.</summary>
public sealed class Ctx
{
    public HttpRequest Request { get; }
    public Connection Conn { get; } = Connection.Instance;
    public List<Dictionary<string, object?>> Calls { get; } = new();
    public List<Ui.C> Alerts { get; } = new();
    public Dictionary<string, string> FieldErrors { get; } = new();
    /// <summary>Status and message of the last failed call (API Explorer shows them).</summary>
    public int LastStatus { get; private set; }
    public string LastError { get; private set; } = "";

    public Ctx(HttpRequest request) => Request = request;

    public bool IsPost => HttpMethods.IsPost(Request.Method);

    public string Param(string name, string fallback = "")
    {
        string? v = null;
        if (Request.HasFormContentType && Request.Form.TryGetValue(name, out var f)) v = f.ToString();
        else if (Request.Query.TryGetValue(name, out var q)) v = q.ToString();
        v = v?.Trim();
        return string.IsNullOrEmpty(v) ? fallback : v;
    }

    public int IntParam(string name, int fallback) => int.TryParse(Param(name), out var i) ? i : fallback;

    public List<string> Params(string name)
    {
        foreach (var key in new[] { name, name + "[]" })
        {
            if (Request.HasFormContentType && Request.Form.TryGetValue(key, out var f)) return f.Where(x => x != null).Select(x => x!).ToList();
            if (Request.Query.TryGetValue(key, out var q)) return q.Where(x => x != null).Select(x => x!).ToList();
        }
        return new List<string>();
    }

    /// <summary>Text content of an uploaded file, or "" when none.</summary>
    public async Task<string> File(string name)
    {
        if (!Request.HasFormContentType || Request.Form.Files.GetFile(name) is not { Length: > 0 } file) return "";
        using var reader = new StreamReader(file.OpenReadStream());
        return await reader.ReadToEndAsync();
    }

    /// <summary>An uploaded file.</summary>
    public sealed record UploadedFile(byte[] Bytes, string FileName, string ContentType);

    /// <summary>The uploaded file in a multipart field, or null when none was chosen.</summary>
    public async Task<UploadedFile?> Upload(string name)
    {
        if (!Request.HasFormContentType || Request.Form.Files.GetFile(name) is not { Length: > 0 } file) return null;
        using var ms = new MemoryStream();
        await file.CopyToAsync(ms);
        return new UploadedFile(ms.ToArray(), string.IsNullOrEmpty(file.FileName) ? name : file.FileName,
            string.IsNullOrEmpty(file.ContentType) ? "application/octet-stream" : file.ContentType);
    }

    /// <summary>Base URL of this app as the browser sees it (for the webhook receiver URL).</summary>
    public string Origin
    {
        get
        {
            var scheme = Request.Headers["X-Forwarded-Proto"].FirstOrDefault() ?? Request.Scheme;
            var host = Request.Headers["X-Forwarded-Host"].FirstOrDefault() ?? Request.Host.ToString();
            return $"{scheme}://{host}{Request.PathBase}";
        }
    }

    /// <summary>
    /// Runs one SDK call and records it for the "API calls on this page" panel. Returns the response, or null after
    /// adding an alert (and field errors) when the call failed.
    /// </summary>
    public async Task<JsonElement?> Call(string method, object? request, Func<Task<JsonElement>> fn)
    {
        var entry = new Dictionary<string, object?> { ["method"] = method, ["request"] = J.Pretty(request ?? new { }) };
        Calls.Add(entry);
        try
        {
            var res = await fn();
            entry["response"] = J.Pretty(res);
            entry["ok"] = true;
            LastStatus = 200;
            return res;
        }
        catch (MeetHourApiException e)
        {
            LastStatus = e.Status;
            LastError = e.Message;
            entry["response"] = string.IsNullOrEmpty(e.Body) ? e.Message : PrettyBody(e.Body);
            entry["ok"] = false;
            if (e.Errors is { ValueKind: JsonValueKind.Object } errors)
            {
                foreach (var f in errors.EnumerateObject())
                    FieldErrors[f.Name] = f.Value.ValueKind == JsonValueKind.Array && f.Value.GetArrayLength() > 0
                        ? f.Value[0].ToString() : f.Value.ToString();
            }
            Alerts.Add(Ui.Alert("danger", Label(method) + " failed", string.IsNullOrEmpty(e.Message) ? $"HTTP {e.Status}" : e.Message));
        }
        catch (MeetHourValidationException e)
        {
            LastStatus = 0;
            LastError = e.Message;
            entry["response"] = "Not sent: missing " + string.Join(", ", e.MissingFields);
            entry["ok"] = false;
            foreach (var f in e.MissingFields) FieldErrors[f] = "Required.";
            Alerts.Add(Ui.Alert("danger", Label(method) + " was not sent", "Missing: " + string.Join(", ", e.MissingFields)));
        }
        catch (MeetHourNetworkException e)
        {
            LastStatus = 0;
            LastError = "Could not reach Meet Hour";
            entry["response"] = "Network error: " + e.Message;
            entry["ok"] = false;
            Alerts.Add(Ui.Alert("danger", "Could not reach Meet Hour", "Check MEETHOUR_BASE_URL and your connection."));
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException or JsonException)
        {
            LastStatus = 0;
            LastError = e.Message;
            entry["response"] = e.Message;
            entry["ok"] = false;
            Alerts.Add(Ui.Alert("danger", Label(method) + " failed", e.Message));
        }
        return null;
    }

    private static string PrettyBody(string body)
    {
        try
        {
            // A server error page can carry a stack trace: show the message, not the trace.
            if (System.Text.Json.Nodes.JsonNode.Parse(body) is System.Text.Json.Nodes.JsonObject o)
            {
                foreach (var k in new[] { "trace", "file", "line" }) o.Remove(k);
                return J.Pretty(JsonSerializer.SerializeToElement(o));
            }
            return J.Pretty(JsonDocument.Parse(body).RootElement);
        }
        catch (JsonException) { return body; }
    }

    private static string Label(string method) => method.Contains('.') ? method[(method.IndexOf('.') + 1)..] : method;

    public void Flash(string kind, string title, string text) => Conn.Flash = Ui.Alert(kind, title, text);
}
