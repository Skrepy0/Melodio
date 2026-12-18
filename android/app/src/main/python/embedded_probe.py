import json
import platform
import sys


def runtime_info() -> str:
    return json.dumps(
        {
            'python': platform.python_version(),
            'implementation': platform.python_implementation(),
            'executable': sys.executable,
        },
        ensure_ascii=False,
    )
