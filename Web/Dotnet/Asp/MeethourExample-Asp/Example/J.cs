using System.Text.Encodings.Web;
using System.Text.Json;

namespace MeethourExample.Example;

/// <summary>Small helpers to read API responses, which differ a little from endpoint to endpoint.</summary>
public static class J
{
    private static readonly JsonSerializerOptions PrettyOptions = new()
    {
        WriteIndented = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    /// <summary>Follows a dotted path ("meeting.settings"). Null when a step is missing.</summary>
    public static JsonElement? At(JsonElement? e, string path)
    {
        var cur = e;
        foreach (var key in path.Split('.'))
        {
            if (cur is not { ValueKind: JsonValueKind.Object } o || !o.TryGetProperty(key, out var next)) return null;
            cur = next;
        }
        return cur is { ValueKind: JsonValueKind.Null or JsonValueKind.Undefined } ? null : cur;
    }

    /// <summary>The objects of the first array found at one of the paths; also looks inside "data". Never null.</summary>
    public static List<JsonElement> List(JsonElement? e, params string[] paths)
    {
        JsonElement? found = null;
        foreach (var p in paths)
        {
            var v = At(e, p) ?? At(e, "data." + p);
            if (v is { ValueKind: JsonValueKind.Object } pg && pg.TryGetProperty("data", out var d) && d.ValueKind == JsonValueKind.Array) v = d;
            if (v is { ValueKind: JsonValueKind.Array }) { found = v; break; }
        }
        if (found == null && At(e, "data") is { ValueKind: JsonValueKind.Array } data) found = data;
        var output = new List<JsonElement>();
        if (found is { } arr)
        {
            foreach (var item in arr.EnumerateArray())
            {
                if (item.ValueKind == JsonValueKind.Object) output.Add(item);
                else if (item.ValueKind is JsonValueKind.String or JsonValueKind.Number)
                    output.Add(JsonSerializer.SerializeToElement(new Dictionary<string, object?> { ["value"] = item }));
            }
        }
        return output;
    }

    private static readonly JsonElement EmptyObject = JsonDocument.Parse("{}").RootElement.Clone();

    public static JsonElement Obj(JsonElement? e, params string[] paths)
    {
        foreach (var p in paths)
        {
            var v = At(e, p);
            if (v is { ValueKind: JsonValueKind.Object } o) return o;
            if (v is { ValueKind: JsonValueKind.String } s && s.GetString()!.TrimStart().StartsWith('{'))
            {
                try { return JsonDocument.Parse(s.GetString()!).RootElement.Clone(); } catch (JsonException) { /* not JSON */ }
            }
        }
        return EmptyObject;
    }

    /// <summary>The first non-empty value at one of the paths, as text; "" when none.</summary>
    public static string Str(JsonElement? e, params string[] paths)
    {
        foreach (var p in paths)
        {
            var v = At(e, p);
            if (v == null) continue;
            var s = v.Value.ValueKind switch
            {
                JsonValueKind.String => v.Value.GetString() ?? "",
                JsonValueKind.Number => v.Value.GetRawText(),
                JsonValueKind.True => "true",
                JsonValueKind.False => "false",
                _ => "",
            };
            if (s.Length > 0) return s;
        }
        return "";
    }

    public static bool Truthy(JsonElement? v) => v switch
    {
        null => false,
        { ValueKind: JsonValueKind.True } => true,
        { ValueKind: JsonValueKind.False or JsonValueKind.Null or JsonValueKind.Undefined } => false,
        { ValueKind: JsonValueKind.String } s => s.GetString() is { Length: > 0 } t && t != "0" && !t.Equals("false", StringComparison.OrdinalIgnoreCase),
        { ValueKind: JsonValueKind.Number } n => n.GetRawText() != "0",
        _ => true,
    };

    public static string Pretty(object? o) => o switch
    {
        null => "",
        string s => s,
        JsonElement e => JsonSerializer.Serialize(e, PrettyOptions),
        _ => JsonSerializer.Serialize(o, PrettyOptions),
    };
}
