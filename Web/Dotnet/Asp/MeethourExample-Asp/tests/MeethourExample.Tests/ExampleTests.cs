using System.Text.Json;
using MeethourExample.Example;
using Xunit;

namespace MeethourExample.Tests;

public class ExampleTests
{
    private const string Body = "{\"event_type\":\"join_meeting\",\"event_id\":\"evt_1\",\"timestamp\":\"2026-12-22 10:00:00\",\"data\":{\"meeting_id\":\"MH123\"}}";
    private const string Sig = "b9edf99e74452702bd18d69e0575c45fbdb82aeab86aa8b3619106499cc18a1d";

    private static JsonElement Parse(string json) => JsonDocument.Parse(json).RootElement;

    [Fact]
    public void ConvertsFormDateAndTimeToApiFormat()
    {
        Assert.Equal("24-12-2026", Pages.Dmy("2026-12-24"));
        Assert.Equal(new[] { "02:30", "PM" }, Pages.Time12("14:30"));
        Assert.Equal(new[] { "12:05", "AM" }, Pages.Time12("00:05"));
        Assert.Equal(new[] { "12:00", "PM" }, Pages.Time12("12:00"));
        Assert.Equal("24 Dec 2026, 10:00 AM", Pages.When("2026-12-24 10:00:00"));
        Assert.Equal("soon", Pages.When("soon"));
        Assert.Equal("28 Dec 2026, 10:00 AM UTC", Pages.When("1798452000000"));
        Assert.Equal("weekly", Pages.RecurrenceKey("2"));
        Assert.Equal("monthly", Pages.RecurrenceKey("monthly"));
    }

    [Fact]
    public void FormatsTheWhenColumnInTheMeetingsTimeZone()
    {
        var now = DateTimeOffset.Parse("2026-12-23T10:00:00Z", System.Globalization.CultureInfo.InvariantCulture);
        // 13:00 UTC is 6:30 PM in Kolkata, the same day there.
        Assert.Equal(new[] { "Today", "6:30 PM · 1 h 30 min" }, Pages.WhenParts("2026-12-23 13:00:00", "Asia/Kolkata", "1 h 30 min", now));
        // 20:00 UTC on the 23rd is already the 24th in Kolkata.
        Assert.Equal(new[] { "Tomorrow", "1:30 AM" }, Pages.WhenParts("2026-12-23 20:00:00", "Asia/Kolkata", "", now));
        Assert.Equal(new[] { "Tue, 29 Dec", "4:00 PM · 30 min" }, Pages.WhenParts("2026-12-29 16:00:00", "Not/AZone", "30 min", now));
        Assert.Equal(new[] { "Fri, 1 Jan 2027", "9:00 AM" }, Pages.WhenParts("2027-01-01 09:00:00", "UTC", "", now));
        Assert.Equal("WP", Ui.Initials("Weekly product sync"));
        Assert.Equal("M", Ui.Initials("  "));
    }

    [Fact]
    public void ReadsMeetingDuration()
    {
        Assert.Equal("1 h 30 min", Pages.Duration(Parse("{\"duration_hr\":1,\"duration_min\":30}")));
        Assert.Equal("45 min", Pages.Duration(Parse("{\"duration\":\"00:45\"}")));
    }

    [Fact]
    public void ParsesContactsCsv()
    {
        var rows = Csv.Parse("email,firstname,last name\r\nanna@example.com,Anna,\"Lee, Jr\"\n\n");
        Assert.Single(rows);
        Assert.Equal("anna@example.com", rows[0]["email"]);
        Assert.Equal("Lee, Jr", rows[0]["last_name"]);
    }

    [Fact]
    public void WebhookReceiverChecksTheSignature()
    {
        WebhookStore.Clear();
        Assert.True(WebhookStore.Receive(Body, Sig, "whsec_test"));
        Assert.True(WebhookStore.Receive(Body, Sig.ToUpperInvariant(), "whsec_test"));
        Assert.False(WebhookStore.Receive(Body, Sig, "other_secret"));
        Assert.False(WebhookStore.Receive(Body, "", "whsec_test"));
        Assert.False(WebhookStore.Receive(Body, Sig, ""));
        var all = WebhookStore.All();
        Assert.Equal(5, all.Count);
        Assert.Equal("join_meeting", all[0].Type);
        Assert.Equal("No secret set", all[0].Reason);
    }

    [Fact]
    public void ReadsListsWhereverTheApiPutsThem()
    {
        Assert.Equal(2, J.List(Parse("{\"meetings\":[{\"a\":1},{\"a\":2}]}"), "meetings").Count);
        Assert.Single(J.List(Parse("{\"data\":{\"contacts\":[{\"a\":1}]}}"), "contacts"));
        Assert.Single(J.List(Parse("{\"contacts\":{\"data\":[{\"a\":1}]}}"), "contacts"));
        Assert.Equal("x", J.Str(Parse("{\"data\":{\"email\":\"x\"}}"), "email", "data.email"));
    }
}
