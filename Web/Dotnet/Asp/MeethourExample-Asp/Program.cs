// Meet Hour ASP.NET Core example: every page of Web/_shared/PAGES.md on the Meet Hour .NET SDK.
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddControllersWithViews();
builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(o => o.MultipartBodyLengthLimit = 5 * 1024 * 1024);

var app = builder.Build();

// Never show a stack trace in the browser.
app.UseExceptionHandler("/error");
app.UseStatusCodePagesWithReExecute("/error", "?status={0}");
app.UseStaticFiles();
app.UseRouting();
app.MapControllers();

app.Run();

/// <summary>Entry point (public for tests).</summary>
public partial class Program;
