"""Meet Hour example on core Python with Flask.

Every page lives in ``meethour_example.pages`` (shared with the Django and FastAPI examples); this file only turns a
Flask request into a ``meethour_example.Request`` and the result back into a Flask response.

    flask --app app run --port 8000        # or: python app.py
"""

from __future__ import annotations

from pathlib import Path

from flask import Flask, Response, jsonify, make_response, redirect, render_template, request

from meethour_example import Download, Form, JsonResponse, Redirect, Request, load_config
from meethour_example import state as store
from meethour_example.pages import ROUTES, WEBHOOK_PATH, dispatch, receive_webhook
from meethour_example.web import Upload

HERE = Path(__file__).resolve().parent
CONFIG = load_config("Core Python (Flask)", HERE / ".env")

app = Flask(__name__, template_folder="templates", static_folder="static", static_url_path="/static")


def _to_flask(result, sid: str | None) -> Response:
    if isinstance(result, Redirect):
        response = redirect(result.location, code=303)
    elif isinstance(result, JsonResponse):
        response = make_response(jsonify(result.data), result.status)
    elif isinstance(result, Download):
        response = Response(result.content, mimetype=result.content_type)
        response.headers["Content-Disposition"] = 'attachment; filename="{}"'.format(result.filename)
    else:
        response = make_response(render_template(result.template, **result.context), result.status)
    if sid:
        response.set_cookie(store.COOKIE_NAME, sid, httponly=True, samesite="Lax", secure=request.is_secure)
    return response


def page() -> Response:
    sid, state, is_new = store.get_session(request.cookies.get(store.COOKIE_NAME))
    req = Request(
        method=request.method,
        path=request.path,
        query=request.args.to_dict(),
        form=Form(request.form.to_dict(flat=False)),
        files={name: Upload(f.filename or "", f.read()) for name, f in request.files.items()},
        state=state,
        base_url=request.host_url,
        csrf_input=store.csrf_input(state),
        headers=dict(request.headers),
    )
    return _to_flask(dispatch(req, CONFIG), sid if is_new else None)


for path in ROUTES:
    app.add_url_rule(path, endpoint=path, view_func=page, methods=["GET", "POST"], strict_slashes=False)


@app.post(WEBHOOK_PATH)
def webhook() -> Response:
    # Verify the signature over the raw bytes, before any JSON decoding.
    result = receive_webhook(CONFIG, request.get_data(), dict(request.headers))
    return make_response(jsonify(result.data), result.status)


@app.errorhandler(404)
def not_found(_error) -> Response:
    return page()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8000, debug=False)
