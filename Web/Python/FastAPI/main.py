"""Meet Hour example on FastAPI.

Every page lives in ``meethour_example.pages`` (shared with the Flask and Django examples). This file reads the
request asynchronously, runs the page (pymeethour is a blocking HTTP client) in Starlette's thread pool, and renders
the result with Jinja2Templates.

    uvicorn main:app --port 8000 --reload
"""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request as HttpRequest
from fastapi.responses import JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from meethour_example import Download, Form, JsonResponse, Redirect, Request, load_config
from meethour_example import state as store
from meethour_example.pages import ROUTES, WEBHOOK_PATH, dispatch, receive_webhook
from meethour_example.web import Upload

HERE = Path(__file__).resolve().parent
CONFIG = load_config("FastAPI", HERE / ".env")

app = FastAPI(title="Meet Hour FastAPI example", docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/static", StaticFiles(directory=HERE / "static"), name="static")
templates = Jinja2Templates(directory=HERE / "templates")


async def _build_request(request: HttpRequest, state: dict) -> Request:
    fields: dict[str, list[str]] = {}
    files: dict[str, Upload] = {}
    if request.method == "POST":
        form = await request.form()
        for key, value in form.multi_items():
            if isinstance(value, UploadFile):
                if value.filename:
                    files[key] = Upload(value.filename, await value.read())
            else:
                fields.setdefault(key, []).append(value)
    return Request(
        method=request.method,
        path=request.url.path,
        query=dict(request.query_params),
        form=Form(fields),
        files=files,
        state=state,
        base_url=str(request.base_url),
        csrf_input=store.csrf_input(state),
        headers=dict(request.headers),
    )


async def page(request: HttpRequest) -> Response:
    sid, state, is_new = store.get_session(request.cookies.get(store.COOKIE_NAME))
    req = await _build_request(request, state)
    result = await run_in_threadpool(dispatch, req, CONFIG)
    if isinstance(result, Redirect):
        response: Response = RedirectResponse(result.location, status_code=303)
    elif isinstance(result, JsonResponse):
        response = JSONResponse(result.data, status_code=result.status)
    elif isinstance(result, Download):
        response = Response(result.content, media_type=result.content_type, headers={"Content-Disposition": 'attachment; filename="{}"'.format(result.filename)})
    else:
        response = templates.TemplateResponse(request, result.template, result.context, status_code=result.status)
    if is_new:
        response.set_cookie(store.COOKIE_NAME, sid, httponly=True, samesite="lax", secure=request.url.scheme == "https")
    return response


for path in ROUTES:
    app.add_api_route(path, page, methods=["GET", "POST"], include_in_schema=False)


@app.post(WEBHOOK_PATH, include_in_schema=False)
async def webhook(request: HttpRequest) -> JSONResponse:
    # Verify the signature over the raw bytes, before any JSON decoding.
    result = receive_webhook(CONFIG, await request.body(), dict(request.headers))
    return JSONResponse(result.data, status_code=result.status)


@app.exception_handler(404)
async def not_found(request: HttpRequest, _exc) -> Response:
    return await page(request)
