"""Local HTTP server connecting the optical workbench UI to physics_engine.py.

Uses Python's standard library ThreadingHTTPServer bound strictly to 127.0.0.1.
Serves static frontend assets from ./static and JSON endpoints under /api/*.
"""

import argparse
import errno
import json
import math
import mimetypes
import os
import sys
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, Optional, Tuple
from urllib.parse import unquote, urlparse

from materials_db import MaterialPreset, get_material, list_materials
from physics_engine import simulate_system

DEFAULT_HOST: str = "127.0.0.1"
DEFAULT_PORT: int = 8000
BASE_DIR: Path = Path(__file__).resolve().parent
STATIC_DIR: Path = (BASE_DIR / "static").resolve()
MAX_REQUEST_BODY_BYTES: int = 64 * 1024

MIME_OVERRIDES: Dict[str, str] = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
}


class ApiError(Exception):
    """Structured HTTP API exception mapped to clean JSON error responses."""

    def __init__(
        self,
        status_code: int,
        error_type: str,
        message: str,
        allow: Optional[str] = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.error_type = error_type
        self.message = message
        self.allow = allow


def _reject_nonstandard_json_constant(token: str) -> Any:
    raise ValueError(f"Non-standard JSON constant {token!r} is not allowed.")


def _parse_json_object(raw_body: bytes) -> Dict[str, Any]:
    """Decode and parse a strict JSON object body."""
    if not raw_body:
        raise ApiError(
            HTTPStatus.BAD_REQUEST,
            "ValidationError",
            "Request body must not be empty.",
        )
    try:
        decoded = raw_body.decode("utf-8")
        payload = json.loads(
            decoded, parse_constant=_reject_nonstandard_json_constant
        )
    except (UnicodeDecodeError, json.JSONDecodeError, ValueError) as exc:
        raise ApiError(
            HTTPStatus.BAD_REQUEST,
            "InvalidJSONError",
            f"Invalid JSON request body: {exc}",
        ) from exc

    if not isinstance(payload, dict):
        raise ApiError(
            HTTPStatus.BAD_REQUEST,
            "ValidationError",
            "JSON request body must be an object.",
        )
    return payload


def _validate_numeric_field(value: Any, name: str) -> float:
    """Validate that a JSON field is a real, finite number (excluding bool)."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ApiError(
            HTTPStatus.BAD_REQUEST,
            "ValidationError",
            f"{name} must be a finite number.",
        )
    numeric = float(value)
    if math.isnan(numeric) or math.isinf(numeric):
        raise ApiError(
            HTTPStatus.BAD_REQUEST,
            "ValidationError",
            f"{name} must be finite.",
        )
    return numeric


def handle_simulate_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validate /api/simulate payload and delegate calculation to physics_engine."""
    if "selected_wavelength_nm" not in payload:
        raise ApiError(
            HTTPStatus.BAD_REQUEST,
            "ValidationError",
            "Missing required field 'selected_wavelength_nm'.",
        )

    selected_wavelength_nm = _validate_numeric_field(
        payload["selected_wavelength_nm"], "selected_wavelength_nm"
    )

    material_id_raw = payload.get("material_id")
    band_gap_raw = payload.get("band_gap_ev")
    selected_material: Optional[MaterialPreset] = None

    if material_id_raw is not None:
        if not isinstance(material_id_raw, str) or not material_id_raw.strip():
            raise ApiError(
                HTTPStatus.BAD_REQUEST,
                "ValidationError",
                "material_id must be a non-empty string when provided.",
            )
        try:
            selected_material = get_material(material_id_raw)
        except KeyError as exc:
            raise ApiError(
                HTTPStatus.NOT_FOUND,
                "UnknownMaterialError",
                str(exc),
            ) from exc

        if band_gap_raw is not None:
            supplied_eg = _validate_numeric_field(band_gap_raw, "band_gap_ev")
            if not math.isclose(
                supplied_eg,
                selected_material.band_gap_ev,
                rel_tol=0.0,
                abs_tol=1e-9,
            ):
                raise ApiError(
                    HTTPStatus.BAD_REQUEST,
                    "ValidationError",
                    (
                        f"Contradictory parameters: material_id {selected_material.id!r} "
                        f"has reference band_gap_ev={selected_material.band_gap_ev}, "
                        f"but band_gap_ev={supplied_eg} was supplied."
                    ),
                )
        band_gap_ev = selected_material.band_gap_ev
        mode = "preset"
    elif band_gap_raw is not None:
        band_gap_ev = _validate_numeric_field(band_gap_raw, "band_gap_ev")
        mode = "custom"
    else:
        raise ApiError(
            HTTPStatus.BAD_REQUEST,
            "ValidationError",
            "Provide either 'material_id' or 'band_gap_ev'.",
        )

    match_display_precision = payload.get("match_display_precision", False)
    if not isinstance(match_display_precision, bool):
        raise ApiError(
            HTTPStatus.BAD_REQUEST,
            "ValidationError",
            "match_display_precision must be a boolean.",
        )

    sim_kwargs: Dict[str, Any] = {
        "band_gap_ev": band_gap_ev,
        "selected_wavelength_nm": selected_wavelength_nm,
        "match_display_precision": match_display_precision,
    }
    for optional_key in ("min_wavelength_nm", "max_wavelength_nm", "tolerance_ev"):
        if optional_key in payload and payload[optional_key] is not None:
            sim_kwargs[optional_key] = _validate_numeric_field(
                payload[optional_key], optional_key
            )

    try:
        result = simulate_system(**sim_kwargs)
    except (TypeError, ValueError) as exc:
        raise ApiError(
            HTTPStatus.BAD_REQUEST,
            "ValidationError",
            str(exc),
        ) from exc

    return {
        "ok": True,
        "mode": mode,
        "selected_material": (
            selected_material.to_dict() if selected_material is not None else None
        ),
        "band_gap_ev": result["band_gap_ev"],
        "selected_wavelength_nm": result["selected_wavelength_nm"],
        "photon_energy_ev": result["photon_energy_ev"],
        "cutoff_wavelength_nm": result["cutoff_wavelength_nm"],
        "energy_difference_ev": result["energy_difference_ev"],
        "absorption_eligible": result["absorption_eligible"],
        "photon_classification": result["photon_classification"],
        "spectral_region": result["spectral_region"],
        "visible_eligibility": result["visible_eligibility"],
        "absorption_eligible_range_nm": result["spectral_ranges"][
            "absorption_eligible_range_nm"
        ],
        "transmitted_range_nm": result["spectral_ranges"]["transmitted_range_nm"],
        "photon_evaluation": result["photon_evaluation"],
        "spectral_ranges": result["spectral_ranges"],
        "material_identification": result["material_identification"],
        "model_disclosures": {
            "model_name": "Simplified Band-Gap Absorption-Eligibility Model",
            "scope_note": (
                "Evaluates energetic eligibility (E_ph >= E_g) only. Does not "
                "compute absorption coefficients, Beer-Lambert attenuation, "
                "reflectance, or measured transmission percentages."
            ),
            "indirect_gap_note": (
                "Indirect-gap semiconductors require phonon assistance to "
                "conserve crystal momentum; phonon dynamics are not simulated."
            ),
        },
    }


def resolve_static_file(request_path: str, static_root: Path = STATIC_DIR) -> Optional[Path]:
    """Safely map a URL path to a file inside static_root without traversal."""
    if "\x00" in request_path or "\\" in request_path:
        return None

    clean_path = unquote(request_path).lstrip("/")
    if clean_path == "":
        clean_path = "index.html"

    root_resolved = static_root.resolve()
    try:
        candidate = (root_resolved / clean_path).resolve()
        candidate.relative_to(root_resolved)
    except (ValueError, OSError):
        return None

    if not candidate.is_file():
        return None
    return candidate


class OpticalLabHandler(BaseHTTPRequestHandler):
    """HTTP request handler for the local optical workbench API and static UI."""

    server_version = "SemiconductorOpticalLab/2.0"

    def log_message(self, format: str, *args: Any) -> None:
        """Keep console logging concise and structured."""
        sys.stderr.write(f"[server] {self.address_string()} - {format % args}\n")

    def _send_json(
        self,
        status_code: int,
        payload: Dict[str, Any],
        extra_headers: Optional[Dict[str, str]] = None,
    ) -> None:
        encoded = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        if extra_headers:
            for key, value in extra_headers.items():
                self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(encoded)

    def _send_api_error(self, error: ApiError) -> None:
        headers = {"Allow": error.allow} if error.allow else None
        self._send_json(
            error.status_code,
            {
                "ok": False,
                "error": {
                    "type": error.error_type,
                    "message": error.message,
                },
            },
            extra_headers=headers,
        )

    def _serve_static(self, url_path: str) -> None:
        file_path = resolve_static_file(url_path)
        if file_path is None:
            raise ApiError(
                HTTPStatus.NOT_FOUND,
                "NotFoundError",
                f"Resource not found: {url_path}",
            )

        suffix = file_path.suffix.lower()
        content_type = MIME_OVERRIDES.get(suffix)
        if content_type is None:
            guessed, _ = mimetypes.guess_type(str(file_path))
            content_type = guessed or "application/octet-stream"

        data = file_path.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def _dispatch(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            if self.command not in ("GET", "HEAD"):
                raise ApiError(
                    HTTPStatus.METHOD_NOT_ALLOWED,
                    "MethodNotAllowedError",
                    f"Method {self.command} is not allowed on /api/health.",
                    allow="GET, HEAD",
                )
            self._send_json(
                HTTPStatus.OK,
                {
                    "ok": True,
                    "service": "semiconductor-optical-lab",
                    "milestone": 2,
                },
            )
            return

        if path == "/api/materials":
            if self.command not in ("GET", "HEAD"):
                raise ApiError(
                    HTTPStatus.METHOD_NOT_ALLOWED,
                    "MethodNotAllowedError",
                    f"Method {self.command} is not allowed on /api/materials.",
                    allow="GET, HEAD",
                )
            self._send_json(
                HTTPStatus.OK,
                {
                    "ok": True,
                    "materials": [m.to_dict() for m in list_materials()],
                },
            )
            return

        if path == "/api/simulate":
            if self.command != "POST":
                raise ApiError(
                    HTTPStatus.METHOD_NOT_ALLOWED,
                    "MethodNotAllowedError",
                    f"Method {self.command} is not allowed on /api/simulate.",
                    allow="POST",
                )
            raw_length = self.headers.get("Content-Length")
            if raw_length is None:
                raise ApiError(
                    HTTPStatus.BAD_REQUEST,
                    "ValidationError",
                    "Missing Content-Length header.",
                )
            try:
                content_length = int(raw_length)
            except ValueError as exc:
                raise ApiError(
                    HTTPStatus.BAD_REQUEST,
                    "ValidationError",
                    "Invalid Content-Length header.",
                ) from exc
            if content_length < 0 or content_length > MAX_REQUEST_BODY_BYTES:
                raise ApiError(
                    HTTPStatus.BAD_REQUEST,
                    "ValidationError",
                    f"Request body size out of bounds (max {MAX_REQUEST_BODY_BYTES} bytes).",
                )

            raw_body = self.rfile.read(content_length)
            payload = _parse_json_object(raw_body)
            response = handle_simulate_payload(payload)
            self._send_json(HTTPStatus.OK, response)
            return

        if path.startswith("/api/"):
            raise ApiError(
                HTTPStatus.NOT_FOUND,
                "NotFoundError",
                f"Unknown API endpoint: {path}",
            )

        if self.command not in ("GET", "HEAD"):
            raise ApiError(
                HTTPStatus.METHOD_NOT_ALLOWED,
                "MethodNotAllowedError",
                f"Method {self.command} is not allowed for static files.",
                allow="GET, HEAD",
            )
        self._serve_static(path)

    def _handle_safely(self) -> None:
        try:
            self._dispatch()
        except ApiError as exc:
            self._send_api_error(exc)
        except Exception:
            self._send_json(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                {
                    "ok": False,
                    "error": {
                        "type": "InternalServerError",
                        "message": "An unexpected internal server error occurred.",
                    },
                },
            )

    def do_GET(self) -> None:
        self._handle_safely()

    def do_HEAD(self) -> None:
        self._handle_safely()

    def do_POST(self) -> None:
        self._handle_safely()

    def do_PUT(self) -> None:
        self._handle_safely()

    def do_DELETE(self) -> None:
        self._handle_safely()

    def do_PATCH(self) -> None:
        self._handle_safely()


def create_server(
    host: str = DEFAULT_HOST,
    port: int = DEFAULT_PORT,
) -> ThreadingHTTPServer:
    """Create a ThreadingHTTPServer bound strictly to a loopback host."""
    if host != DEFAULT_HOST:
        raise ValueError(
            f"Server must bind only to {DEFAULT_HOST!r}, got {host!r}."
        )
    server = ThreadingHTTPServer((host, port), OpticalLabHandler)
    server.daemon_threads = True
    return server


def parse_args(argv: Optional[Tuple[str, ...]] = None) -> argparse.Namespace:
    """Parse CLI arguments for the local optical workbench server."""
    parser = argparse.ArgumentParser(
        description="Run the Semiconductor Light Absorption & Band-Gap Simulator server."
    )
    parser.add_argument(
        "--port",
        type=int,
        default=int(os.environ.get("PORT", DEFAULT_PORT)),
        help=f"Loopback TCP port to listen on (default: {DEFAULT_PORT}).",
    )
    return parser.parse_args(list(argv) if argv is not None else None)


def main() -> int:
    """Start the local ThreadingHTTPServer until interrupted."""
    args = parse_args()
    if args.port < 1 or args.port > 65535:
        print(
            f"Error: port must be between 1 and 65535, got {args.port}.",
            file=sys.stderr,
        )
        return 1

    try:
        server = create_server(host=DEFAULT_HOST, port=args.port)
    except OSError as exc:
        if exc.errno in (errno.EADDRINUSE, 48, 98):
            print(
                f"Error: Port {args.port} on {DEFAULT_HOST} is already in use.\n"
                f"Start on another port using: python3 server.py --port {args.port + 1}",
                file=sys.stderr,
            )
        else:
            print(f"Error starting server: {exc}", file=sys.stderr)
        return 1

    url = f"http://{DEFAULT_HOST}:{server.server_address[1]}"
    print(f"Semiconductor Optical Workbench running at {url}")
    print("Press Ctrl+C to stop the local server.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down local server...")
    finally:
        server.shutdown()
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
