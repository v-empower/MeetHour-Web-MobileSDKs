"""Framework-neutral core of the Meet Hour Python examples.

The Flask (CorePython), Django and FastAPI examples each carry an identical copy of this package and of the
``templates`` folder (``Web/Python/sync-common.sh`` keeps them in step). Every page is a function in
:mod:`meethour_example.pages` that takes a :class:`~meethour_example.web.Request` and returns a
:class:`~meethour_example.web.Render`, :class:`~meethour_example.web.Redirect` or
:class:`~meethour_example.web.JsonResponse`; each framework only translates its own request and response objects.
All Meet Hour calls go through ``pymeethour.MeetHourClient``.
"""

from .config import Config, load_config
from .web import Download, Form, JsonResponse, Redirect, Render, Request, Response

__all__ = [
    "Config",
    "Download",
    "Form",
    "JsonResponse",
    "Redirect",
    "Render",
    "Request",
    "Response",
    "load_config",
]
