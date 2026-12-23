using System.Text;

namespace MeethourExample.Example;

/// <summary>Reads a contacts CSV (header row, then one contact per row) into the rows importGroupContacts takes.</summary>
public static class Csv
{
    public static List<Dictionary<string, string>> Parse(string? text)
    {
        var rows = new List<Dictionary<string, string>>();
        if (string.IsNullOrWhiteSpace(text)) return rows;
        List<string>? header = null;
        foreach (var line in text.Replace("\r\n", "\n").Replace('\r', '\n').Split('\n'))
        {
            if (string.IsNullOrWhiteSpace(line)) continue;
            var cells = Split(line);
            if (header == null)
            {
                header = cells.Select(h => h.Trim().ToLowerInvariant().Replace(' ', '_').Replace("\uFEFF", "")).ToList();
                continue;
            }
            var row = new Dictionary<string, string>();
            for (var i = 0; i < header.Count && i < cells.Count; i++)
                if (!string.IsNullOrWhiteSpace(cells[i])) row[header[i]] = cells[i].Trim();
            if (row.Count > 0) rows.Add(row);
        }
        return rows;
    }

    private static List<string> Split(string line)
    {
        var output = new List<string>();
        var cur = new StringBuilder();
        var quoted = false;
        for (var i = 0; i < line.Length; i++)
        {
            var ch = line[i];
            if (quoted)
            {
                if (ch == '"' && i + 1 < line.Length && line[i + 1] == '"') { cur.Append('"'); i++; }
                else if (ch == '"') quoted = false;
                else cur.Append(ch);
            }
            else if (ch == '"') quoted = true;
            else if (ch == ',') { output.Add(cur.ToString()); cur.Clear(); }
            else cur.Append(ch);
        }
        output.Add(cur.ToString());
        return output;
    }
}
