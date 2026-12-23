using MeetHour;

namespace MeethourExample.Example;

/// <summary>
/// The developer account this example is connected to. One per running app: the example is meant to run on your own
/// machine, so every browser that opens it uses the same connection. Secrets stay here, on the server; pages only
/// ever show whether they are set.
/// </summary>
public sealed class Connection
{
    public static Connection Instance { get; } = new();

    public string ClientId = Env.Get("MEETHOUR_CLIENT_ID");
    public string ClientSecret = Env.Get("MEETHOUR_CLIENT_SECRET");
    public string Username = Env.Get("MEETHOUR_USERNAME");
    public string Password = Env.Get("MEETHOUR_PASSWORD");
    public string ApiKey = Env.Get("MEETHOUR_API_KEY");
    public string BaseUrl = Env.Get("MEETHOUR_BASE_URL", "https://api.meethour.io");
    public readonly string WebhookSecret = Env.Get("MEETHOUR_WEBHOOK_SECRET");

    private readonly SemaphoreSlim _lock = new(1, 1);
    private MeetHourClient? _client;
    private bool _triedEnv;

    /// <summary>One-shot message shown on the next page after a redirect.</summary>
    public Ui.C? Flash { get; set; }
    public string Email { get; private set; } = "";
    public string SubscriptionId { get; private set; } = "";
    /// <summary>The signed-in user's id; meetings with another user_id are invitations.</summary>
    public string UserId { get; private set; } = "";
    public bool IsConnected => _client?.AccessToken != null;
    public MeetHourClient? Client => IsConnected ? _client : null;
    public bool HasCredentials => ClientId != "" && ClientSecret != "" && Username != "" && Password != "";

    /// <summary>A client for endpoints that need no token.</summary>
    public MeetHourClient Anonymous() => _client ?? new MeetHourClient(new MeetHourClientOptions { BaseUrl = BaseUrl });

    /// <summary>Connects once with the .env credentials, so a configured example works on first load.</summary>
    public async Task AutoConnect(Ctx ctx)
    {
        if (_triedEnv || IsConnected || !HasCredentials) return;
        _triedEnv = true;
        await Connect(ctx);
    }

    /// <summary>Logs in with the password grant and reads the account e-mail.</summary>
    public async Task<bool> Connect(Ctx ctx)
    {
        await _lock.WaitAsync();
        try
        {
            var c = new MeetHourClient(new MeetHourClientOptions { BaseUrl = BaseUrl, ClientId = ClientId, ClientSecret = ClientSecret });
            var token = await ctx.Call("auth.login", new { username = Username, password = "********" }, () => c.LoginAsync(Username, Password));
            if (token == null || c.AccessToken == null)
            {
                if (token != null)
                {
                    var msg = J.Str(token, "message", "error_description", "error");
                    ctx.Alerts.Add(Ui.Alert("danger", "login failed", msg == "" ? "No access token was returned. Check the credentials." : msg));
                }
                _client = null;
                return false;
            }
            _client = c;
            // The token's user (GET userdetails answers under "success").
            var me = await ctx.Call("account.getUserDetailsFromToken", new { }, () => c.Account.GetUserDetailsFromTokenAsync());
            Email = J.Str(me, "success.email", "data.email", "email");
            if (Email == "") Email = Username;
            UserId = J.Str(me, "success.id", "data.id", "id");
            SubscriptionId = J.Str(me, "success.subscription_id", "data.subscription_id", "subscription_id");
            return true;
        }
        finally { _lock.Release(); }
    }

    public async Task<bool> Refresh(Ctx ctx)
    {
        if (_client is not { } c) return false;
        return await ctx.Call("auth.refreshToken", new { refresh_token = "********" }, () => c.Auth.RefreshTokenAsync()) != null;
    }

    public void Disconnect()
    {
        _client = null;
        Email = "";
        SubscriptionId = "";
        UserId = "";
        _triedEnv = true;
    }
}
