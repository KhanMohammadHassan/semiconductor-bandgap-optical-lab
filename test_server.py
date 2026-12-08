"""Backend API and HTTP contract tests for server.py (Milestone 2)."""

import json
import threading
import unittest
import urllib.error
import urllib.request
from typing import Any, Dict, Optional, Tuple

from physics_engine import HC_EV_NM
from server import create_server


class TestOpticalLabServer(unittest.TestCase):
    """Test real HTTP requests against ThreadingHTTPServer on an ephemeral port."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.server = create_server(host="127.0.0.1", port=0)
        cls.port = cls.server.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2.0)

    def _request(
        self,
        method: str,
        path: str,
        body: Optional[bytes] = None,
        headers: Optional[Dict[str, str]] = None,
    ) -> Tuple[int, Dict[str, Any]]:
        req_headers = dict(headers or {})
        if body is not None and "Content-Type" not in req_headers:
            req_headers["Content-Type"] = "application/json"
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=body,
            headers=req_headers,
            method=method,
        )
        try:
            with urllib.request.urlopen(req, timeout=5.0) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            raw = err.read().decode("utf-8")
            return err.code, json.loads(raw)

    def _post_json(self, path: str, payload: Dict[str, Any]) -> Tuple[int, Dict[str, Any]]:
        return self._request(
            "POST",
            path,
            body=json.dumps(payload).encode("utf-8"),
        )

    def test_health_endpoint(self) -> None:
        status, data = self._request("GET", "/api/health")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertEqual(data["service"], "semiconductor-optical-lab")
        self.assertEqual(data["milestone"], 2)

    def test_materials_endpoint_returns_seven_presets(self) -> None:
        status, data = self._request("GET", "/api/materials")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertEqual(len(data["materials"]), 7)
        by_id = {m["id"]: m for m in data["materials"]}
        self.assertEqual(by_id["gan"]["band_gap_ev"], 3.44)
        self.assertEqual(by_id["gan"]["crystal_structure"], "Hexagonal Wurtzite")
        self.assertEqual(by_id["sio2"]["source_urls"], [])
        self.assertIn("https://www.mdpi.com/2673-6497/6/4/61", by_id["cds"]["source_urls"])

    def test_simulate_preset_selection(self) -> None:
        status, data = self._post_json(
            "/api/simulate",
            {"material_id": "cds", "selected_wavelength_nm": 550.0},
        )
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertEqual(data["mode"], "preset")
        self.assertEqual(data["selected_material"]["id"], "cds")
        self.assertEqual(data["band_gap_ev"], 2.42)
        self.assertFalse(data["absorption_eligible"])
        self.assertLess(data["energy_difference_ev"], 0.0)
        self.assertEqual(data["spectral_region"], "visible")
        self.assertEqual(data["visible_eligibility"], "Partial visible range eligible")

    def test_simulate_custom_band_gap_and_candidate_identification(self) -> None:
        # Custom value matching no preset
        status, data = self._post_json(
            "/api/simulate",
            {"band_gap_ev": 2.34, "selected_wavelength_nm": 450.0},
        )
        self.assertEqual(status, 200)
        self.assertEqual(data["mode"], "custom")
        self.assertIsNone(data["selected_material"])
        self.assertTrue(data["absorption_eligible"])
        self.assertGreater(data["energy_difference_ev"], 0.0)
        self.assertEqual(data["material_identification"]["status"], "no_match")

    def test_simulate_all_mandatory_demonstration_cases(self) -> None:
        # SiO2 off-scale below 200 nm
        status, sio2 = self._post_json(
            "/api/simulate",
            {"material_id": "sio2", "selected_wavelength_nm": 550.0},
        )
        self.assertEqual(status, 200)
        self.assertEqual(round(sio2["cutoff_wavelength_nm"], 2), 137.76)
        self.assertEqual(sio2["spectral_ranges"]["cutoff_position"], "below_range")
        self.assertIsNone(sio2["absorption_eligible_range_nm"])

        # GaN, GaAs, Si, Ge cutoffs and GaAs boundary check
        expected = {
            "gan": 360.42,
            "cds": 512.33,
            "gaas": 873.13,
            "si": 1107.00,
            "ge": 1878.55,
        }
        for mid, rounded_cutoff in expected.items():
            st, res = self._post_json(
                "/api/simulate",
                {"material_id": mid, "selected_wavelength_nm": 400.0},
            )
            self.assertEqual(st, 200)
            self.assertEqual(round(res["cutoff_wavelength_nm"], 2), rounded_cutoff)

        # Exact cutoff boundary
        exact_cutoff = HC_EV_NM / 2.42
        _, at_edge = self._post_json(
            "/api/simulate",
            {"material_id": "cds", "selected_wavelength_nm": exact_cutoff},
        )
        self.assertTrue(at_edge["absorption_eligible"])

    def test_validation_and_error_responses(self) -> None:
        # Invalid JSON
        st, err = self._request("POST", "/api/simulate", body=b"{not-json")
        self.assertEqual(st, 400)
        self.assertFalse(err["ok"])
        self.assertEqual(err["error"]["type"], "InvalidJSONError")

        # Non-standard JSON NaN
        st, err = self._request(
            "POST",
            "/api/simulate",
            body=b'{"band_gap_ev": NaN, "selected_wavelength_nm": 500}',
        )
        self.assertEqual(st, 400)
        self.assertFalse(err["ok"])

        # Missing selected_wavelength_nm
        st, err = self._post_json("/api/simulate", {"material_id": "cds"})
        self.assertEqual(st, 400)
        self.assertEqual(err["error"]["type"], "ValidationError")

        # Missing both material_id and band_gap_ev
        st, err = self._post_json("/api/simulate", {"selected_wavelength_nm": 500.0})
        self.assertEqual(st, 400)

        # Unknown material_id
        st, err = self._post_json(
            "/api/simulate",
            {"material_id": "unobtanium", "selected_wavelength_nm": 500.0},
        )
        self.assertEqual(st, 404)
        self.assertEqual(err["error"]["type"], "UnknownMaterialError")

        # Contradictory material_id and band_gap_ev
        st, err = self._post_json(
            "/api/simulate",
            {
                "material_id": "cds",
                "band_gap_ev": 1.42,
                "selected_wavelength_nm": 500.0,
            },
        )
        self.assertEqual(st, 400)
        self.assertIn("Contradictory", err["error"]["message"])

        # Negative / zero physics values
        st, _ = self._post_json(
            "/api/simulate",
            {"band_gap_ev": 0.0, "selected_wavelength_nm": 500.0},
        )
        self.assertEqual(st, 400)
        st, _ = self._post_json(
            "/api/simulate",
            {"band_gap_ev": 2.0, "selected_wavelength_nm": -100.0},
        )
        self.assertEqual(st, 400)

        # Unknown route
        st, err = self._request("GET", "/api/unknown")
        self.assertEqual(st, 404)
        self.assertEqual(err["error"]["type"], "NotFoundError")

        # Unsupported HTTP method
        st, err = self._request("GET", "/api/simulate")
        self.assertEqual(st, 405)
        self.assertEqual(err["error"]["type"], "MethodNotAllowedError")

        # Path traversal attempt blocked
        req = urllib.request.Request(f"{self.base_url}/../physics_engine.py")
        try:
            urllib.request.urlopen(req, timeout=5.0)
            self.fail("Path traversal unexpectedly succeeded.")
        except urllib.error.HTTPError as http_err:
            self.assertEqual(http_err.code, 404)

    def test_static_frontend_assets_served_locally_without_cdn(self) -> None:
        routes = [
            ("/", "text/html"),
            ("/style.css", "text/css"),
            ("/portal.css", "text/css"),
            ("/lab-scene.css", "text/css"),
            ("/api.js", "application/javascript"),
            ("/state.js", "application/javascript"),
            ("/controller.js", "application/javascript"),
            ("/scanner.js", "application/javascript"),
            ("/renderers.js", "application/javascript"),
            ("/portal.js", "application/javascript"),
            ("/power-panel.js", "application/javascript"),
            ("/textures.js", "application/javascript"),
            ("/lab-scene.js", "application/javascript"),
            ("/walk-controls.js", "application/javascript"),
            ("/audio.js", "application/javascript"),
            ("/explanations.js", "application/javascript"),
            ("/assistant.js", "application/javascript"),
            ("/presentation.js", "application/javascript"),
            ("/app.js", "application/javascript"),
        ]
        for path, expected_mime_prefix in routes:
            with self.subTest(path=path):
                with urllib.request.urlopen(f"{self.base_url}{path}", timeout=5.0) as resp:
                    self.assertEqual(resp.status, 200)
                    ctype = resp.headers.get("Content-Type", "")
                    self.assertTrue(ctype.startswith(expected_mime_prefix), ctype)
                    body = resp.read().decode("utf-8")
                    self.assertNotIn("https://", body)
                    self.assertNotIn("http://", body)

    def test_vendored_three_assets_served_locally(self) -> None:
        three_routes = [
            ("/vendor/three/three.module.js", "application/javascript"),
            ("/vendor/three/three.core.js", "application/javascript"),
            ("/vendor/three/addons/controls/OrbitControls.js", "application/javascript"),
            ("/vendor/three/addons/environments/RoomEnvironment.js", "application/javascript"),
            ("/vendor/three/addons/geometries/RoundedBoxGeometry.js", "application/javascript"),
            ("/vendor/three/addons/postprocessing/EffectComposer.js", "application/javascript"),
            ("/vendor/three/addons/postprocessing/MaskPass.js", "application/javascript"),
            ("/vendor/three/addons/postprocessing/OutputPass.js", "application/javascript"),
            ("/vendor/three/addons/postprocessing/Pass.js", "application/javascript"),
            ("/vendor/three/addons/postprocessing/RenderPass.js", "application/javascript"),
            ("/vendor/three/addons/postprocessing/ShaderPass.js", "application/javascript"),
            ("/vendor/three/addons/postprocessing/UnrealBloomPass.js", "application/javascript"),
            ("/vendor/three/addons/shaders/CopyShader.js", "application/javascript"),
            ("/vendor/three/addons/shaders/LuminosityHighPassShader.js", "application/javascript"),
            ("/vendor/three/addons/shaders/OutputShader.js", "application/javascript"),
            ("/vendor/three/LICENSE", "text/plain"),
            ("/assets/xie_project_evaluation_sheet_a4.png", "image/png"),
            ("/assets/solvay_1927.jpg", "image/jpeg"),
            ("/data/reference_spectra.json", "application/json"),
        ]
        for path, expected_mime_prefix in three_routes:
            with self.subTest(path=path):
                with urllib.request.urlopen(f"{self.base_url}{path}", timeout=5.0) as resp:
                    self.assertEqual(resp.status, 200)
                    ctype = resp.headers.get("Content-Type", "")
                    self.assertTrue(
                        ctype.startswith(expected_mime_prefix) or ctype == "application/octet-stream",
                        ctype,
                    )
                    self.assertGreater(len(resp.read()), 0)

    def test_vendored_ascii_magic_art_assets_served_locally(self) -> None:
        vendor_routes = [
            ("/vendor/ascii-magic-art/runtime/player.js", "application/javascript"),
            ("/vendor/ascii-magic-art/runtime/glyphs.js", "application/javascript"),
            ("/vendor/ascii-magic-art/runtime/canvas.js", "application/javascript"),
            ("/vendor/ascii-magic-art/pieces/harbour-gateway-mumbai.js", "application/javascript"),
            ("/vendor/ascii-magic-art/lib/scene.js", "application/javascript"),
            ("/vendor/ascii-magic-art/lib/kit.js", "application/javascript"),
            ("/vendor/ascii-magic-art/LICENSE", "text/plain"),
        ]
        for path, expected_mime_prefix in vendor_routes:
            with self.subTest(path=path):
                with urllib.request.urlopen(f"{self.base_url}{path}", timeout=5.0) as resp:
                    self.assertEqual(resp.status, 200)
                    ctype = resp.headers.get("Content-Type", "")
                    self.assertTrue(
                        ctype.startswith(expected_mime_prefix) or ctype == "application/octet-stream",
                        ctype,
                    )
                    self.assertGreater(len(resp.read()), 0)


if __name__ == "__main__":
    unittest.main()
