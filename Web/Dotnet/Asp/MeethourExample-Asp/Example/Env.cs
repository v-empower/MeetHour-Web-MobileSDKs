namespace MeethourExample.Example;

/// <summary>
/// Configuration: environment variables, then a <c>.env</c> file in the working directory (or the file named by
/// <c>MEETHOUR_ENV_FILE</c>). Environment variables win.
/// </summary>
public static class Env
{
    private static readonly Dictionary<string, string> File = Load();

    public static string Get(string key, string fallback = "")
    {
        var v = Environment.GetEnvironmentVariable(key);
        if (string.IsNullOrEmpty(v)) File.TryGetValue(key, out v);
        return string.IsNullOrEmpty(v) ? fallback : v;
    }

    private static Dictionary<string, string> Load()
    {
        var output = new Dictionary<string, string>();
        var custom = Environment.GetEnvironmentVariable("MEETHOUR_ENV_FILE");
        var path = string.IsNullOrEmpty(custom) ? ".env" : custom;
        if (!System.IO.File.Exists(path)) return output;
        foreach (var line in System.IO.File.ReadAllLines(path))
        {
            var t = line.Trim();
            if (t.Length == 0 || t.StartsWith('#') || !t.Contains('=')) continue;
            var i = t.IndexOf('=');
            var v = t[(i + 1)..].Trim();
            if (v.Length >= 2 && ((v[0] == '"' && v[^1] == '"') || (v[0] == '\'' && v[^1] == '\''))) v = v[1..^1];
            output[t[..i].Trim()] = v;
        }
        return output;
    }
}
