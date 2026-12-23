# Shared code of the PHP examples

The pages of the plain PHP, Laravel and CodeIgniter examples, written once so the three stacks show the same screens,
titles and SDK calls (see [`Web/_shared/PAGES.md`](../../_shared/PAGES.md)).

- `src/App.php`: every page. A framework hands it a `Request` and sends back the `Response` (HTML, redirect or JSON).
- `src/Api.php`: the Meet Hour PHP SDK client (`MeetHourApp\Client\MeetHourClient`), the sign-in, and the record of
  each call shown in "API calls on this page" (secrets masked).
- `src/Store.php`: the session interface each framework implements; `src/NativeSessionStore.php` is the plain PHP one.
- `src/WebhookLog.php`: the last 50 webhook deliveries, in a JSON file.
- `src/WebinarPages.php`: the Webinars page (part of `App`): schedule form, and one webinar's Overview, Registration,
  Registrants, Payments and People tabs.
- `src/Testing/FakeClient.php`: a stand-in for `MeetHourClient` that the examples' tests use (`Api::$clientFactory`);
  it records each SDK call and returns canned answers.
- `views/`: plain PHP templates with the markup of [`layout.html`](../../_shared/layout.html).

Plain PHP 7.4 or later, no framework classes. Each example has its own copy in `meethour/`, so it runs alone after a
clone. After a change here, run:

```bash
Web/PHP/_common/sync.sh
```
