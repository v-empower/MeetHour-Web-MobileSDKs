using System.Text.Json;
using MeetHour;

namespace MeethourExample.Example;

/// <summary>The last 50 webhook deliveries, kept in memory, with the result of the signature check.</summary>
public static class WebhookStore
{
    private const int Max = 50;
    private static readonly LinkedList<Event> Events = new();
    private static readonly object Gate = new();
    private static int _seq;

    public sealed record Event(int Seq, string ReceivedAt, string Type, string EventId, bool Verified, string Reason, string Payload);

    /// <summary>Verifies the X-Signature of a raw body and records the delivery. True when the signature is valid.</summary>
    public static bool Receive(string rawBody, string? signature, string? secret)
    {
        var ok = false;
        string reason;
        if (string.IsNullOrEmpty(secret)) reason = "No secret set";
        else if (string.IsNullOrEmpty(signature)) reason = "No signature";
        else
        {
            ok = MeetHourWebhooks.VerifySignature(rawBody, signature, secret);
            reason = ok ? "Valid" : "Bad signature";
        }
        string type = "unknown", id = "", pretty = rawBody;
        try
        {
            var e = MeetHourWebhooks.ParseEvent(rawBody);
            type = e.EventType ?? "unknown";
            id = e.EventId ?? "";
            pretty = J.Pretty(JsonDocument.Parse(rawBody).RootElement);
        }
        catch (Exception ex) when (ex is JsonException or MeetHourWebhookException or ArgumentException)
        {
            if (ok) reason = "Bad JSON";
            ok = false;
        }
        lock (Gate)
        {
            Events.AddFirst(new Event(++_seq, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"), type, id, ok, reason, pretty));
            while (Events.Count > Max) Events.RemoveLast();
        }
        return ok;
    }

    public static List<Event> All() { lock (Gate) return Events.ToList(); }
    public static void Clear() { lock (Gate) Events.Clear(); }
}
