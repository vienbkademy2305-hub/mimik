"""May chu giong doc tieng Viet cho Vienthao (tuong thich OpenAI /v1/audio/speech).

Chay: chay.bat  (hoac .venv\\Scripts\\python.exe server.py)
Chi lang nghe tren 127.0.0.1, nen chi may nay goi duoc.

Giong mac dinh (alloy, vi, bat ky ten nao khac): Piper, chay ngay tren may, khong can mang,
khong gui chu di dau.
Giong truc tuyen (tuy chon): hoaimy hoac namminh, dung dich vu doc cua Microsoft Edge.
Giong nay hay hon nhung dich vu hay tu choi khi goi lien tuc, nen chi dung cho van ban ngan.
"""

import asyncio
import io
import json
import sys
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"
PORT = 8880
MAX_CHARS = 3000
HERE = Path(__file__).resolve().parent
MODEL = HERE / "voices" / "vi_VN-vais1000-medium.onnx"

ONLINE_VOICES = {
    "hoaimy": "vi-VN-HoaiMyNeural",
    "vi-vn-hoaimyneural": "vi-VN-HoaiMyNeural",
    "namminh": "vi-VN-NamMinhNeural",
    "vi-vn-namminhneural": "vi-VN-NamMinhNeural",
}

_voice = None
_lock = threading.Lock()


def offline_voice():
    global _voice
    if _voice is None:
        from piper import PiperVoice

        _voice = PiperVoice.load(MODEL)
    return _voice


def synthesize_offline(text: str) -> bytes:
    buffer = io.BytesIO()
    with _lock, wave.open(buffer, "wb") as wav_file:
        offline_voice().synthesize_wav(text, wav_file)
    return buffer.getvalue()


async def synthesize_online_once(text: str, voice: str) -> bytes:
    import edge_tts

    chunks = bytearray()
    async for part in edge_tts.Communicate(text, voice).stream():
        if part["type"] == "audio":
            chunks += part["data"]
    return bytes(chunks)


def synthesize_online(text: str, voice: str, attempts: int = 3) -> bytes:
    for attempt in range(1, attempts + 1):
        try:
            return asyncio.run(synthesize_online_once(text, voice))
        except Exception as error:  # noqa: BLE001
            sys.stderr.write(f"[giong-doc] giong truc tuyen, lan {attempt}/{attempts} loi: {type(error).__name__}\n")
            if attempt == attempts:
                raise
            asyncio.run(asyncio.sleep(0.8 * attempt))
    return b""


def synthesize(text: str, requested: str) -> tuple[bytes, str]:
    online = ONLINE_VOICES.get((requested or "").strip().lower())
    if online:
        return synthesize_online(text, online), "audio/mpeg"
    return synthesize_offline(text), "audio/wav"


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: bytes, content_type: str = "application/json") -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(body)

    def _error(self, status: int, message: str) -> None:
        self._send(status, json.dumps({"error": {"message": message}}).encode())

    def do_OPTIONS(self) -> None:
        self._send(204, b"")

    def do_GET(self) -> None:
        if self.path.rstrip("/") in ("/v1/models", "/models"):
            body = {"object": "list", "data": [{"id": "tts-1", "object": "model"}]}
            self._send(200, json.dumps(body).encode())
        else:
            self._send(200, b'{"status":"ok"}')

    def do_POST(self) -> None:
        if not self.path.rstrip("/").endswith("/audio/speech"):
            return self._error(404, "Chi ho tro /v1/audio/speech")
        try:
            size = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(size) or b"{}")
        except (ValueError, json.JSONDecodeError):
            return self._error(400, "Noi dung gui len khong hop le")
        text = str(payload.get("input", "")).strip()
        if not text:
            return self._error(400, "Thieu van ban can doc (input)")
        if len(text) > MAX_CHARS:
            return self._error(400, f"Van ban dai qua {MAX_CHARS} ky tu")
        try:
            audio, content_type = synthesize(text, str(payload.get("voice", "")))
        except Exception as error:  # noqa: BLE001 - tra ve cho Vienthao hien thi
            sys.stderr.write(f"[giong-doc] LOI {type(error).__name__}: {str(error)[:200]}\n")
            return self._error(502, f"Khong tao duoc giong doc: {error}")
        if not audio:
            return self._error(502, "Khong tao ra am thanh")
        try:
            self._send(200, audio, content_type)
        except OSError:
            pass  # Vienthao da huy yeu cau, khong sao

    def log_message(self, fmt: str, *args) -> None:  # chi ghi trang thai, khong ghi noi dung van ban
        sys.stderr.write("[giong-doc] " + (fmt % args) + "\n")


if __name__ == "__main__":
    if not MODEL.exists():
        sys.exit(f"Thieu file giong: {MODEL}")
    offline_voice()  # nap san de yeu cau dau tien khong bi cham
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"San sang: http://{HOST}:{PORT}/v1  (giong mac dinh: Piper chay tren may)", flush=True)
    server.serve_forever()
