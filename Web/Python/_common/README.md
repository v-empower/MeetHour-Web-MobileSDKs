# Shared core of the Python examples

The source of truth for what the CorePython (Flask), Django and FastAPI examples have in common:

- `meethour_example/`: page logic (`pages.py`, one function per page of `Web/_shared/PAGES.md`), the
  `MeetHourClient` wrapper that records each request for the "API calls on this page" panel (`sdk.py`), server-side
  session state and CSRF (`state.py`), `.env` loading (`config.py`).
- `templates/`: Jinja2 templates with the markup of `Web/_shared/layout.html`.
- `static/example.js`: opens and fills the `<dialog>` forms.
- `tests/test_pages.py`, `tests/test_with_sdk.py` and `tests/fake_sdk.py`: page tests run by every example with its own `tests/conftest.py`
  (Flask, Django or FastAPI test client) and a recorder in place of `MeetHourClient`.

Each example keeps its own copy so it runs alone after a clone. After editing here, run `../sync-common.sh` and
commit the copies. The UI kit (`meethour-ui.css`, `meethour-ui.js`) comes from `Web/_shared/sync.sh`.
