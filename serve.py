#!/usr/bin/env python3
"""
filename: serve.py — StairFlow static dev server (no Go needed).

Serves the app at the repo root over HTTP so the ES-module app loads in a
browser. Bids and the library save in that browser's local storage. For shared
bids across the shop, run the Go server instead (./run.sh or run.bat build it
when Go is installed). The server itself is FlowCore's (tools/flowcore).

    python serve.py                         # 127.0.0.1:8091, this machine only
    python serve.py --host 0.0.0.0          # share on the LAN
    python serve.py --port 9000             # first port to try

If the port is busy it walks forward to the next free one and prints the URL.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'tools', 'flowcore'))
from flowserve import run  # noqa: E402

if __name__ == '__main__':
    # CHANGELOG.md is served for the header version badge's changelog dialog.
    run(name='StairFlow', slug='stairflow', port=8091, root=HERE,
        roots={'index.html', 'CHANGELOG.md', 'css', 'js', 'vendor', 'fonts'},
        saves='Bids save in each browser.')
