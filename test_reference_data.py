"""Validation tests for static/data/reference_spectra.json (Milestone 6A).

Verifies schema completeness, database provenance, sorted wavelengths,
exact source endpoints, preservation of zero and negative k entries,
GaN audit exclusion, custom-gap non-fabrication, and atomic/telluric/He D3
reference entries.
"""

import json
import math
import pathlib
import unittest


DATA_PATH = pathlib.Path(__file__).resolve().parent / "static" / "data" / "reference_spectra.json"


class TestReferenceSpectraData(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        with DATA_PATH.open("r", encoding="utf-8") as fh:
            cls.payload = json.load(fh)

    def test_top_level_provenance_and_shared_display(self) -> None:
        prov = self.payload["database_provenance"]
        self.assertEqual(prov["repository"], "polyanskiy/refractiveindex.info-database")
        self.assertEqual(len(prov["commit_sha"]), 40)
        self.assertIn("CC0 1.0", prov["licence"])

        disp = self.payload["shared_display"]
        self.assertEqual(disp["k_log_range"], [1e-8, 10.0])
        self.assertEqual(
            disp["k_axis_label"],
            "Extinction coefficient k (dimensionless, logarithmic scale)",
        )
        self.assertEqual(
            disp["zero_rule_note"],
            "Source-reported zero and non-positive values are not plotted on the logarithmic axis.",
        )

    def test_all_seven_materials_present_and_custom_absent(self) -> None:
        mats = self.payload["materials"]
        self.assertEqual(
            set(mats.keys()),
            {"sio2", "gan", "cds", "gap", "gaas", "si", "ge"},
        )
        self.assertNotIn("custom", mats)

    def test_numeric_integrity_sorting_endpoints_and_zeros(self) -> None:
        expected_endpoints = {
            "sio2": (24.797, 125141.0, 3704, 306, 0),
            "si": (30.9963, 309963.0, 4001, 0, 0),
            "ge": (187.9, 2480.0, 611, 7, 0),
            "gaas": (260.49, 1878.68, 206, 34, 0),
            "gap": (206.6, 826.6, 46, 8, 0),
            "cds": (301.41754, 1497.9382, 583, 30, 192),
        }

        mats = self.payload["materials"]
        for mat_id, (exp_min, exp_max, exp_cnt, exp_zero, exp_neg) in expected_endpoints.items():
            with self.subTest(material=mat_id):
                rec = mats[mat_id]
                self.assertTrue(rec["available"])
                for key in (
                    "reference_source_name",
                    "original_citation",
                    "direct_source_url",
                    "database_version",
                    "licence",
                    "temperature",
                    "material_phase",
                    "sample_description",
                    "measurement_method",
                    "compact_disclosure",
                    "data_quality_notes",
                    "caveats",
                ):
                    self.assertTrue(rec[key], f"Missing {key} for {mat_id}")

                wls = rec["wavelength_nm"]
                ks = rec["k"]
                self.assertEqual(len(wls), len(ks))
                self.assertEqual(len(wls), exp_cnt)
                self.assertEqual(wls[0], exp_min)
                self.assertEqual(wls[-1], exp_max)
                self.assertEqual(rec["valid_wavelength_range_nm"], [exp_min, exp_max])
                self.assertTrue(all(math.isfinite(w) and math.isfinite(k) for w, k in zip(wls, ks)))
                self.assertTrue(all(wls[i] <= wls[i + 1] for i in range(len(wls) - 1)))

                zeros = sum(1 for k in ks if k == 0.0)
                negs = sum(1 for k in ks if k < 0.0)
                self.assertEqual(zeros, exp_zero)
                self.assertEqual(negs, exp_neg)

        # Verify required CdS thin-film sample disclosure
        self.assertIn("RF-sputtered CdS thin film", mats["cds"]["compact_disclosure"])

    def test_gan_exclusion_audit_metadata(self) -> None:
        gan = self.payload["materials"]["gan"]
        self.assertFalse(gan["available"])
        self.assertEqual(gan["wavelength_nm"], [])
        self.assertEqual(gan["k"], [])
        self.assertIsNone(gan["valid_wavelength_range_nm"])
        self.assertEqual(
            gan["unavailable_headline"],
            "No suitable clean bulk reference dataset selected for GaN.",
        )
        self.assertIn("epitaxial", gan["unavailable_reason"].lower())

    def test_atomic_fraunhofer_telluric_and_he_d3(self) -> None:
        atomic = self.payload["atomic_reference"]
        self.assertEqual(atomic["visible_range_nm"], [380, 750])

        lines = {(item["label"], item["species"]): item["wavelength_nm"] for item in atomic["fraunhofer_lines"]}
        self.assertEqual(
            lines,
            {
                ("K", "Ca II"): 393.366,
                ("H", "Ca II"): 396.847,
                ("F", "H beta"): 486.134,
                ("b2", "Mg I"): 517.270,
                ("b1", "Mg I"): 518.362,
                ("D2", "Na I"): 588.995,
                ("D1", "Na I"): 589.592,
                ("C", "H alpha"): 656.281,
            },
        )

        # Telluric bands inside 380-750 nm (excluding ~759.37 nm O2 A-band)
        telluric = atomic["telluric_bands"]
        self.assertEqual(len(telluric), 3)
        for band in telluric:
            self.assertGreaterEqual(band["range_nm"][0], 380.0)
            self.assertLessEqual(band["range_nm"][1], 750.0)
        self.assertFalse(any("A" in b["label"] or b["center_nm"] > 750 for b in telluric))

        he = atomic["helium_d3"]
        self.assertEqual(he["wavelength_nm"], 587.562)
        self.assertEqual(he["feature_type"], "chromospheric_emission")
        self.assertEqual(he["label"], "He I D3 — 1868 solar discovery")
        self.assertIn("1868", he["explanation"])


if __name__ == "__main__":
    unittest.main()
