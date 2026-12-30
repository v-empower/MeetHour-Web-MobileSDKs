"""Django views: translate a Django request into a ``meethour_example.Request`` and back.

Every page lives in ``meethour_example.pages`` (shared with the Flask and FastAPI examples). Django's own
CsrfViewMiddleware protects the forms (``csrf_input`` in the templates), so the shared CSRF check is turned off here.
"""

from __future__ import annotations

from django.conf import settings
from django.http import HttpRequest, HttpResponse, HttpResponseRedirect, JsonResponse as DjangoJson
from django.shortcuts import render
from django.views.decorators.csrf import csrf_exempt

from meethour_example import Download, Form, JsonResponse, Redirect, Request
from meethour_example import state as store
from meethour_example.pages import dispatch, receive_webhook
from meethour_example.web import Upload


def page(request: HttpRequest) -> HttpResponse:
    sid, state, is_new = store.get_session(request.COOKIES.get(store.COOKIE_NAME))
    req = Request(
        method=request.method or "GET",
        path=request.path,
        query={k: request.GET.get(k, "") for k in request.GET},
        form=Form({k: request.POST.getlist(k) for k in request.POST}),
        files={name: Upload(f.name, f.read()) for name, f in request.FILES.items()},
        state=state,
        base_url=request.build_absolute_uri("/"),
        headers=dict(request.headers),
    )
    result = dispatch(req, settings.MEETHOUR, check_csrf=False)
    if isinstance(result, Redirect):
        response: HttpResponse = HttpResponseRedirect(result.location)
        response.status_code = 303  # See Other: the browser follows with a GET
    elif isinstance(result, JsonResponse):
        response = DjangoJson(result.data, status=result.status, safe=False)
    elif isinstance(result, Download):
        response = HttpResponse(result.content, content_type=result.content_type)
        response["Content-Disposition"] = 'attachment; filename="{}"'.format(result.filename)
    else:
        # Django's Jinja2 backend adds csrf_input (and request) to the context.
        response = render(request, result.template, result.context, status=result.status)
    if is_new:
        response.set_cookie(store.COOKIE_NAME, sid, httponly=True, samesite="Lax", secure=request.is_secure())
    return response


@csrf_exempt
def webhook(request: HttpRequest) -> HttpResponse:
    if request.method != "POST":
        return DjangoJson({"ok": False, "message": "Meet Hour posts webhook events here."}, status=405)
    # Verify the signature over the raw bytes, before any JSON decoding.
    result = receive_webhook(settings.MEETHOUR, request.body, dict(request.headers))
    return DjangoJson(result.data, status=result.status)


def not_found(request: HttpRequest, exception=None) -> HttpResponse:
    return page(request)
