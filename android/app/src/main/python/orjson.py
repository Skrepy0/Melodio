"""Small stdlib fallback for musicdl.qqutils in the embedded Android runtime."""
import json


def dumps(value, default=None):
    return json.dumps(
        value, ensure_ascii=False, separators=(",", ":"), default=default
    ).encode("utf-8")


def loads(value):
    if isinstance(value, (bytes, bytearray, memoryview)):
        value = bytes(value).decode("utf-8")
    return json.loads(value)
