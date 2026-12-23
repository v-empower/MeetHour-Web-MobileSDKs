from django.urls import path, re_path

from meethour.core import views
from meethour_example.pages import ROUTES, WEBHOOK_PATH

# One URL per page of Web/_shared/PAGES.md; every one is served by views.page.
urlpatterns = [path(WEBHOOK_PATH.lstrip("/"), views.webhook, name="webhook")]
urlpatterns += [path(route.lstrip("/"), views.page, name=key + route.replace("/", "-")) for route, (key, _) in ROUTES.items()]

# Anything else gets the example's own "not found" page inside the shell.
urlpatterns += [re_path(r"^(?!static/).*$", views.page)]

handler404 = "meethour.core.views.not_found"
