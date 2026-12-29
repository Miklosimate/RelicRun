"""cPanel "Setup Python App" entry point. See README.md for the steps."""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from server import wsgi_app as application  # noqa: E402,F401
