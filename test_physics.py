"""Unit tests for materials_db.py and physics_engine.py (Milestone 1)."""

import math
import unittest

from materials_db import MATERIALS, MATERIALS_BY_ID, get_material, list_materials
from physics_engine import (
    HC_EV_NM,
    calculate_spectral_ranges,
    classify_spectral_region,
    classify_visible_eligibility,
    cutoff_wavelength_nm,
    evaluate_photon,
    identify_material,
    photon_energy_ev,
    simulate_system,
)


class TestMaterialDatabase(unittest.TestCase):
    """Verify the seven approved ~300 K material presets and metadata."""

    def test_seven_approved_materials_present(self) -> None:
        self.assertEqual(len(MATERIALS), 7)
        expected_ids = ["sio2", "gan", "cds", "gap", "gaas", "si", "ge"]
        self.assertEqual([m.id for m in MATERIALS], expected_ids)
        self.assertEqual(len(list_materials()), 7)
        self.assertEqual(set(MATERIALS_BY_ID.keys()), set(expected_ids))

    def test_material_band_gaps_and_classifications(self) -> None:
        sio2 = get_material("sio2")
        self.assertEqual(sio2.formula, "SiO2")
        self.assertEqual(sio2.band_gap_ev, 9.00)
        self.assertEqual(sio2.category, "Reference insulator")
        self.assertEqual(sio2.band_gap_type, "Not applicable")

        gan = get_material("GAN")
        self.assertEqual(gan.band_gap_ev, 3.44)
        self.assertEqual(gan.band_gap_type, "Direct")
        self.assertEqual(gan.crystal_structure, "Hexagonal Wurtzite")
        self.assertEqual(
            gan.source_urls,
            ("https://www.ioffe.ru/SVA/NSM/Semicond/GaN/bandstr.html",),
        )

        expected_structures = {
            "sio2": "Amorphous",
            "gan": "Hexagonal Wurtzite",
            "cds": "Hexagonal Wurtzite",
            "gap": "Cubic Zinc Blende",
            "gaas": "Cubic Zinc Blende",
            "si": "Diamond Cubic",
            "ge": "Diamond Cubic",
        }
        for mid, structure in expected_structures.items():
            mat = get_material(mid)
            self.assertEqual(mat.crystal_structure, structure)
            as_dict = mat.to_dict()
            self.assertIsInstance(as_dict["source_urls"], list)
            if mid == "sio2":
                self.assertEqual(as_dict["source_urls"], [])
            else:
                self.assertGreaterEqual(len(as_dict["source_urls"]), 1)

        cds = get_material("cds")
        self.assertEqual(cds.band_gap_ev, 2.42)
        self.assertEqual(cds.band_gap_type, "Direct")
        self.assertIn("2.41", cds.notes)
        self.assertIn("2.56", cds.notes)

        for indirect_id in ("gap", "si", "ge"):
            mat = get_material(indirect_id)
            self.assertEqual(mat.band_gap_type, "Indirect")
            self.assertIn("phonon", mat.notes.lower())

    def test_unknown_material_raises(self) -> None:
        with self.assertRaises(KeyError):
            get_material("diamond")
        with self.assertRaises(TypeError):
            get_material(123)  # type: ignore[arg-type]


class TestConstantsAndBasicEquations(unittest.TestCase):
    """Verify SI-derived conversion constant, photon energy, and cutoff calculations."""

    def test_hc_ev_nm_constant(self) -> None:
        expected = (6.62607015e-34 * 299792458.0 / 1.602176634e-19) * 1e9
        self.assertAlmostEqual(HC_EV_NM, 1239.8419843320026, places=12)
        self.assertAlmostEqual(HC_EV_NM, expected, places=15)

    def test_photon_energy_representative_wavelengths(self) -> None:
        cases = [
            (200.0, HC_EV_NM / 200.0),
            (380.0, HC_EV_NM / 380.0),
            (550.0, HC_EV_NM / 550.0),
            (750.0, HC_EV_NM / 750.0),
            (2000.0, HC_EV_NM / 2000.0),
        ]
        for wavelength_nm, expected_ev in cases:
            with self.subTest(wavelength_nm=wavelength_nm):
                result = photon_energy_ev(wavelength_nm)
                self.assertAlmostEqual(result, expected_ev, places=12)

        self.assertAlmostEqual(photon_energy_ev(200.0), 6.1992099, places=6)
        self.assertAlmostEqual(photon_energy_ev(380.0), 3.2627421, places=6)
        self.assertAlmostEqual(photon_energy_ev(550.0), 2.2542582, places=6)
        self.assertAlmostEqual(photon_energy_ev(750.0), 1.6531226, places=6)
        self.assertAlmostEqual(photon_energy_ev(2000.0), 0.6199210, places=6)

    def test_preset_cutoff_wavelengths_rounded_to_two_decimals(self) -> None:
        expected_cutoffs = {
            "sio2": 137.76,
            "gan": 360.42,
            "cds": 512.33,
            "gap": 548.60,
            "gaas": 873.13,
            "si": 1107.00,
            "ge": 1878.55,
        }
        for material_id, expected_rounded in expected_cutoffs.items():
            with self.subTest(material_id=material_id):
                material = get_material(material_id)
                exact_cutoff = cutoff_wavelength_nm(material.band_gap_ev)
                self.assertEqual(round(exact_cutoff, 2), expected_rounded)


class TestAbsorptionEligibility(unittest.TestCase):
    """Verify photon evaluation rules and GaAs rounding boundary behaviour."""

    def test_eligibility_across_regimes_and_material_types(self) -> None:
        # Direct gap (CdS: 2.42 eV, cutoff ~512.33 nm)
        cds_eg = get_material("cds").band_gap_ev
        cds_cutoff = cutoff_wavelength_nm(cds_eg)
        # Below-gap photon preserves negative signed energy_difference_ev
        below_gap = evaluate_photon(650.0, cds_eg)
        self.assertFalse(below_gap["absorption_eligible"])
        self.assertLess(below_gap["energy_difference_ev"], 0.0)
        self.assertEqual(below_gap["spectral_region"], "visible")

        # Above-gap photon preserves positive signed energy_difference_ev
        above_gap = evaluate_photon(400.0, cds_eg)
        self.assertTrue(above_gap["absorption_eligible"])
        self.assertGreater(above_gap["energy_difference_ev"], 0.0)
        self.assertEqual(above_gap["spectral_region"], "visible")

        # Indirect gap (Si: 1.12 eV, cutoff ~1107.00 nm)
        si_eg = get_material("si").band_gap_ev
        si_cutoff = cutoff_wavelength_nm(si_eg)
        self.assertTrue(evaluate_photon(500.0, si_eg)["absorption_eligible"])
        self.assertTrue(evaluate_photon(si_cutoff, si_eg)["absorption_eligible"])
        self.assertFalse(evaluate_photon(1500.0, si_eg)["absorption_eligible"])

        # Custom band gap (2.00 eV, cutoff ~619.92 nm)
        custom_eg = 2.00
        self.assertTrue(evaluate_photon(500.0, custom_eg)["absorption_eligible"])
        self.assertFalse(evaluate_photon(700.0, custom_eg)["absorption_eligible"])

    def test_gaas_rounding_and_display_precision_boundary(self) -> None:
        gaas_eg = 1.42
        exact_cutoff = cutoff_wavelength_nm(gaas_eg)
        self.assertAlmostEqual(exact_cutoff, 873.12815798, places=6)

        # Exact cutoff: eligible in strict mode
        res_exact = evaluate_photon(exact_cutoff, gaas_eg)
        self.assertTrue(res_exact["absorption_eligible"])
        self.assertEqual(res_exact["comparison_mode"], "strict_exact")

        # Slightly below exact cutoff: eligible
        res_below = evaluate_photon(exact_cutoff - 1e-4, gaas_eg)
        self.assertTrue(res_below["absorption_eligible"])

        # Slightly above exact cutoff: not eligible under strict mode
        res_above = evaluate_photon(exact_cutoff + 1e-4, gaas_eg)
        self.assertFalse(res_above["absorption_eligible"])

        # Displayed 873.13 nm under strict default mode -> NOT eligible
        res_873_13_strict = evaluate_photon(873.13, gaas_eg)
        self.assertFalse(res_873_13_strict["absorption_eligible"])
        self.assertFalse(res_873_13_strict["match_display_precision"])

        # Displayed 873.13 nm with explicit display-precision mode -> eligible
        res_873_13_display = evaluate_photon(
            873.13, gaas_eg, match_display_precision=True
        )
        self.assertTrue(res_873_13_display["absorption_eligible"])
        self.assertEqual(res_873_13_display["comparison_mode"], "display_precision")

        # Exact half-step boundary (+0.005 nm)
        half_step_wl = exact_cutoff + 0.005
        self.assertFalse(evaluate_photon(half_step_wl, gaas_eg)["absorption_eligible"])
        self.assertTrue(
            evaluate_photon(
                half_step_wl, gaas_eg, match_display_precision=True
            )["absorption_eligible"]
        )

        # Beyond half-step (+0.0051 nm) -> NOT eligible even in display-precision mode
        beyond_half_step = exact_cutoff + 0.0051
        self.assertFalse(
            evaluate_photon(
                beyond_half_step, gaas_eg, match_display_precision=True
            )["absorption_eligible"]
        )


class TestSpectralRangesAndVisibleClassification(unittest.TestCase):
    """Verify spectral interval clipping, off-scale cases, and visible classification."""

    def test_off_scale_below_domain_fused_silica(self) -> None:
        sio2_eg = get_material("sio2").band_gap_ev
        ranges = calculate_spectral_ranges(sio2_eg)
        self.assertEqual(ranges["cutoff_position"], "below_range")
        self.assertIsNone(ranges["absorption_eligible_range_nm"])
        self.assertEqual(ranges["transmitted_range_nm"], [200.0, 2000.0])
        self.assertTrue(ranges["clipped_to_domain"])

    def test_within_domain_cds(self) -> None:
        cds_eg = get_material("cds").band_gap_ev
        cutoff = cutoff_wavelength_nm(cds_eg)
        ranges = calculate_spectral_ranges(cds_eg)
        self.assertEqual(ranges["cutoff_position"], "within_range")
        self.assertEqual(ranges["absorption_eligible_range_nm"], [200.0, cutoff])
        self.assertEqual(ranges["transmitted_range_nm"], [cutoff, 2000.0])
        self.assertFalse(ranges["clipped_to_domain"])

    def test_off_scale_above_domain_custom_small_bandgap(self) -> None:
        small_eg = 0.50  # cutoff ~2479.68 nm > 2000 nm
        ranges = calculate_spectral_ranges(small_eg)
        self.assertEqual(ranges["cutoff_position"], "above_range")
        self.assertEqual(ranges["absorption_eligible_range_nm"], [200.0, 2000.0])
        self.assertIsNone(ranges["transmitted_range_nm"])
        self.assertTrue(ranges["clipped_to_domain"])

    def test_exact_plotting_domain_boundaries(self) -> None:
        # Cutoff exactly at 200.0 nm
        eg_at_200 = HC_EV_NM / 200.0
        ranges_200 = calculate_spectral_ranges(eg_at_200)
        self.assertEqual(ranges_200["cutoff_position"], "within_range")
        self.assertTrue(ranges_200["at_lower_boundary"])
        self.assertEqual(ranges_200["absorption_eligible_range_nm"], [200.0, 200.0])
        self.assertEqual(ranges_200["transmitted_range_nm"], [200.0, 2000.0])

        # Cutoff exactly at 2000.0 nm
        eg_at_2000 = HC_EV_NM / 2000.0
        ranges_2000 = calculate_spectral_ranges(eg_at_2000)
        self.assertEqual(ranges_2000["cutoff_position"], "within_range")
        self.assertTrue(ranges_2000["at_upper_boundary"])
        self.assertEqual(ranges_2000["absorption_eligible_range_nm"], [200.0, 2000.0])
        self.assertIsNone(ranges_2000["transmitted_range_nm"])

    def test_spectral_region_classification_and_boundaries(self) -> None:
        self.assertEqual(classify_spectral_region(200.0), "ultraviolet")
        self.assertEqual(classify_spectral_region(379.999), "ultraviolet")
        self.assertEqual(classify_spectral_region(380.0), "visible")
        self.assertEqual(classify_spectral_region(550.0), "visible")
        self.assertEqual(classify_spectral_region(750.0), "visible")
        self.assertEqual(classify_spectral_region(750.001), "infrared_swir")
        self.assertEqual(classify_spectral_region(2000.0), "infrared_swir")

    def test_custom_plotting_domain_clips_spectral_regions(self) -> None:
        # 400-600 nm lies strictly inside visible
        r_vis = calculate_spectral_ranges(2.42, min_wavelength_nm=400.0, max_wavelength_nm=600.0)
        self.assertEqual(
            r_vis["spectral_regions_nm"],
            {"ultraviolet": None, "visible": [400.0, 600.0], "infrared_swir": None},
        )

        # 300-1000 nm spans UV, visible, and IR
        r_all = calculate_spectral_ranges(2.42, min_wavelength_nm=300.0, max_wavelength_nm=1000.0)
        self.assertEqual(
            r_all["spectral_regions_nm"],
            {
                "ultraviolet": [300.0, 380.0],
                "visible": [380.0, 750.0],
                "infrared_swir": [750.0, 1000.0],
            },
        )

        # Exact visible bounds 380-750 nm: zero-width UV and IR should be None
        r_exact = calculate_spectral_ranges(2.42, min_wavelength_nm=380.0, max_wavelength_nm=750.0)
        self.assertEqual(
            r_exact["spectral_regions_nm"],
            {"ultraviolet": None, "visible": [380.0, 750.0], "infrared_swir": None},
        )

    def test_visible_eligibility_classifications_and_boundaries(self) -> None:
        # Presets across all three regimes
        self.assertEqual(
            classify_visible_eligibility(get_material("sio2").band_gap_ev),
            "No visible wavelengths eligible",
        )
        self.assertEqual(
            classify_visible_eligibility(get_material("gan").band_gap_ev),
            "No visible wavelengths eligible",
        )
        self.assertEqual(
            classify_visible_eligibility(get_material("cds").band_gap_ev),
            "Partial visible range eligible",
        )
        self.assertEqual(
            classify_visible_eligibility(get_material("gaas").band_gap_ev),
            "Entire visible range eligible",
        )

        # Exact 380 nm boundary -> Partial visible range eligible
        eg_380 = HC_EV_NM / 380.0
        self.assertEqual(
            classify_visible_eligibility(eg_380),
            "Partial visible range eligible",
        )
        # Just below 380 nm (higher Eg) -> No visible wavelengths eligible
        self.assertEqual(
            classify_visible_eligibility(HC_EV_NM / 379.99),
            "No visible wavelengths eligible",
        )

        # Exact 750 nm boundary -> Entire visible range eligible
        eg_750 = HC_EV_NM / 750.0
        self.assertEqual(
            classify_visible_eligibility(eg_750),
            "Entire visible range eligible",
        )
        # Just below 750 nm (higher Eg) -> Partial visible range eligible
        self.assertEqual(
            classify_visible_eligibility(HC_EV_NM / 749.99),
            "Partial visible range eligible",
        )


class TestMaterialIdentificationAndSimulation(unittest.TestCase):
    """Verify material matching, ambiguity, and integrated simulate_system."""

    def test_unique_match(self) -> None:
        result = identify_material(1.13, tolerance_ev=0.05)
        self.assertEqual(result["status"], "matched")
        self.assertIsNotNone(result["matched_material"])
        self.assertEqual(result["matched_material"]["id"], "si")
        self.assertEqual(len(result["candidates"]), 1)

    def test_no_match_between_cds_and_gap(self) -> None:
        # 2.34 eV is 0.08 eV from both CdS (2.42) and GaP (2.26) -> no_match at 0.05 eV
        result = identify_material(2.34, tolerance_ev=0.05)
        self.assertEqual(result["status"], "no_match")
        self.assertIsNone(result["matched_material"])
        self.assertEqual(result["candidates"], [])

    def test_ambiguous_match(self) -> None:
        # 2.34 eV with 0.10 eV tolerance captures both CdS (2.42) and GaP (2.26)
        result = identify_material(2.34, tolerance_ev=0.10)
        self.assertEqual(result["status"], "ambiguous")
        self.assertIsNone(result["matched_material"])
        candidate_ids = {c["id"] for c in result["candidates"]}
        self.assertEqual(candidate_ids, {"cds", "gap"})

    def test_exact_tolerance_boundary_match(self) -> None:
        # 1.42 + 0.05 = 1.47 eV should still match GaAs at tolerance 0.05 eV
        result = identify_material(1.47, tolerance_ev=0.05)
        self.assertEqual(result["status"], "matched")
        self.assertEqual(result["matched_material"]["id"], "gaas")

        # Zero tolerance exact match
        exact_zero_tol = identify_material(1.42, tolerance_ev=0.0)
        self.assertEqual(exact_zero_tol["status"], "matched")
        self.assertEqual(exact_zero_tol["matched_material"]["id"], "gaas")

    def test_simulate_system_delegation_consistency(self) -> None:
        sim = simulate_system(band_gap_ev=2.42, selected_wavelength_nm=450.0)
        self.assertEqual(sim["band_gap_ev"], 2.42)
        self.assertEqual(sim["selected_wavelength_nm"], 450.0)
        self.assertEqual(sim["photon_energy_ev"], photon_energy_ev(450.0))
        self.assertEqual(sim["cutoff_wavelength_nm"], cutoff_wavelength_nm(2.42))
        self.assertTrue(sim["absorption_eligible"])
        self.assertEqual(sim["visible_eligibility"], "Partial visible range eligible")
        self.assertEqual(sim["material_identification"]["status"], "matched")
        self.assertEqual(
            sim["material_identification"]["matched_material"]["id"], "cds"
        )


class TestInvalidInputs(unittest.TestCase):
    """Verify explicit rejection of zero, negative, NaN, infinity, and bad types."""

    INVALID_POSITIVE = [0, 0.0, -1.0, -500.0, math.nan, math.inf, -math.inf]

    def test_invalid_wavelength_and_band_gap(self) -> None:
        for bad in self.INVALID_POSITIVE:
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    photon_energy_ev(bad)
                with self.assertRaises(ValueError):
                    cutoff_wavelength_nm(bad)
                with self.assertRaises(ValueError):
                    evaluate_photon(bad, 1.42)
                with self.assertRaises(ValueError):
                    evaluate_photon(500.0, bad)
                with self.assertRaises(ValueError):
                    classify_visible_eligibility(bad)
                with self.assertRaises(ValueError):
                    identify_material(bad)
                with self.assertRaises(ValueError):
                    calculate_spectral_ranges(bad)
                with self.assertRaises(ValueError):
                    classify_spectral_region(bad)

    def test_invalid_spectral_domain_bounds(self) -> None:
        for bad in self.INVALID_POSITIVE:
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    calculate_spectral_ranges(1.42, min_wavelength_nm=bad)
                with self.assertRaises(ValueError):
                    calculate_spectral_ranges(1.42, max_wavelength_nm=bad)

        with self.assertRaises(ValueError):
            calculate_spectral_ranges(1.42, min_wavelength_nm=1000.0, max_wavelength_nm=1000.0)
        with self.assertRaises(ValueError):
            calculate_spectral_ranges(1.42, min_wavelength_nm=1500.0, max_wavelength_nm=500.0)

    def test_invalid_tolerance_and_types(self) -> None:
        for bad_tol in [-0.01, -1.0, math.nan, math.inf, -math.inf]:
            with self.subTest(bad_tol=bad_tol):
                with self.assertRaises(ValueError):
                    identify_material(1.42, tolerance_ev=bad_tol)

        with self.assertRaises(TypeError):
            photon_energy_ev(True)  # type: ignore[arg-type]
        with self.assertRaises(TypeError):
            cutoff_wavelength_nm("1.42")  # type: ignore[arg-type]
        with self.assertRaises(TypeError):
            evaluate_photon(500.0, 1.42, match_display_precision="yes")  # type: ignore[arg-type]


if __name__ == "__main__":
    unittest.main()
