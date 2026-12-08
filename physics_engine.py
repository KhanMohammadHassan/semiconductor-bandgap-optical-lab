"""Authoritative physics calculation engine for the Band-Gap Simulator.

Implements the Simplified Band-Gap Absorption-Eligibility Model using exact
2019 SI-defined physical constants. Independent of UI, graphics, and web layers.

Scientific scope note:
This module evaluates energetic eligibility (E_ph >= E_g, equivalently
lambda <= lambda_c). It does not compute Beer-Lambert attenuation, absorption
coefficients, surface reflectance, or measured transmission percentages.
"""

import math
from typing import Any, Dict, List, Optional

from materials_db import MATERIALS

# Exact 2019 SI-defined constants:
# Planck constant h (J*s), speed of light in vacuum c (m/s), elementary charge e (C)
PLANCK_CONSTANT_J_S: float = 6.62607015e-34
SPEED_OF_LIGHT_M_S: float = 299792458.0
ELEMENTARY_CHARGE_C: float = 1.602176634e-19

# Conversion factor (hc / e) * 10^9 so that E_ph (eV) = HC_EV_NM / lambda (nm)
# Approximately 1239.8419843320026 eV*nm
HC_EV_NM: float = (
    PLANCK_CONSTANT_J_S * SPEED_OF_LIGHT_M_S / ELEMENTARY_CHARGE_C
) * 1e9

DEFAULT_MIN_WAVELENGTH_NM: float = 200.0
DEFAULT_MAX_WAVELENGTH_NM: float = 2000.0
VISIBLE_MIN_WAVELENGTH_NM: float = 380.0
VISIBLE_MAX_WAVELENGTH_NM: float = 750.0
DISPLAY_PRECISION_HALF_STEP_NM: float = 0.005
DEFAULT_IDENTIFY_TOLERANCE_EV: float = 0.05

# Tolerance used only to absorb IEEE-754 binary64 subtraction noise at exact
# decimal tolerance boundaries (e.g., abs(1.47 - 1.42) = 0.050000000000000044).
_FLOAT_BOUNDARY_EPS: float = 1e-12


def _validate_finite_number(value: float, name: str) -> float:
    """Validate that value is a real, finite number (excluding bools)."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{name} must be a real number, got {type(value).__name__}.")
    numeric = float(value)
    if math.isnan(numeric) or math.isinf(numeric):
        raise ValueError(f"{name} must be finite, got {value!r}.")
    return numeric


def _validate_positive_finite(value: float, name: str) -> float:
    """Validate that value is strictly positive (> 0) and finite."""
    numeric = _validate_finite_number(value, name)
    if numeric <= 0.0:
        raise ValueError(f"{name} must be positive (> 0), got {value!r}.")
    return numeric


def _validate_nonnegative_finite(value: float, name: str) -> float:
    """Validate that value is nonnegative (>= 0) and finite."""
    numeric = _validate_finite_number(value, name)
    if numeric < 0.0:
        raise ValueError(f"{name} must be nonnegative (>= 0), got {value!r}.")
    return numeric


def photon_energy_ev(wavelength_nm: float) -> float:
    """Calculate incident photon energy in eV from wavelength in nm.

    Uses E_ph = (h * c / e) * 10^9 / lambda = HC_EV_NM / wavelength_nm.
    """
    wavelength = _validate_positive_finite(wavelength_nm, "wavelength_nm")
    return HC_EV_NM / wavelength


def cutoff_wavelength_nm(band_gap_ev: float) -> float:
    """Calculate exact theoretical cutoff wavelength in nm from band gap in eV.

    Uses lambda_c = HC_EV_NM / band_gap_ev. The returned value is unrounded.
    """
    band_gap = _validate_positive_finite(band_gap_ev, "band_gap_ev")
    return HC_EV_NM / band_gap


def classify_spectral_region(wavelength_nm: float) -> str:
    """Classify a wavelength in nm into ultraviolet, visible, or infrared_swir.

    Rules:
        - ``wavelength_nm < 380.0`` -> ``"ultraviolet"``
        - ``380.0 <= wavelength_nm <= 750.0`` -> ``"visible"``
        - ``wavelength_nm > 750.0`` -> ``"infrared_swir"``
    """
    wavelength = _validate_positive_finite(wavelength_nm, "wavelength_nm")
    if wavelength < VISIBLE_MIN_WAVELENGTH_NM:
        return "ultraviolet"
    if wavelength <= VISIBLE_MAX_WAVELENGTH_NM:
        return "visible"
    return "infrared_swir"


def _clip_interval(
    region_min: float,
    region_max: float,
    domain_min: float,
    domain_max: float,
) -> Optional[List[float]]:
    """Return [start, end] intersection with positive width, or None."""
    start = max(region_min, domain_min)
    end = min(region_max, domain_max)
    if end > start:
        return [start, end]
    return None


def evaluate_photon(
    wavelength_nm: float,
    band_gap_ev: float,
    match_display_precision: bool = False,
) -> Dict[str, Any]:
    """Evaluate whether a photon is energetically eligible for band-to-band absorption.

    By default (``match_display_precision=False``), eligibility uses the strict
    physical comparison ``wavelength_nm <= cutoff_exact_nm``. When
    ``match_display_precision=True``, a wavelength within 0.005 nm above the
    exact cutoff (the half-step for two-decimal display rounding) is also treated
    as eligible for presentation compatibility.
    """
    if not isinstance(match_display_precision, bool):
        raise TypeError(
            "match_display_precision must be a bool, "
            f"got {type(match_display_precision).__name__}."
        )

    wavelength = _validate_positive_finite(wavelength_nm, "wavelength_nm")
    band_gap = _validate_positive_finite(band_gap_ev, "band_gap_ev")

    photon_ev = photon_energy_ev(wavelength)
    cutoff_exact_nm = cutoff_wavelength_nm(band_gap)

    if match_display_precision:
        effective_cutoff_nm = cutoff_exact_nm + DISPLAY_PRECISION_HALF_STEP_NM
        tolerance_nm = DISPLAY_PRECISION_HALF_STEP_NM
        comparison_mode = "display_precision"
    else:
        effective_cutoff_nm = cutoff_exact_nm
        tolerance_nm = 0.0
        comparison_mode = "strict_exact"

    absorption_eligible = wavelength <= effective_cutoff_nm

    if absorption_eligible:
        classification = "Band-to-band absorption energetically allowed"
    else:
        classification = "Below-gap photon (band-to-band absorption not allowed)"

    return {
        "wavelength_nm": wavelength,
        "band_gap_ev": band_gap,
        "photon_energy_ev": photon_ev,
        "cutoff_wavelength_nm": cutoff_exact_nm,
        "energy_difference_ev": photon_ev - band_gap,
        "spectral_region": classify_spectral_region(wavelength),
        "absorption_eligible": absorption_eligible,
        "classification": classification,
        "match_display_precision": match_display_precision,
        "display_precision_tolerance_nm": tolerance_nm,
        "comparison_mode": comparison_mode,
    }


def calculate_spectral_ranges(
    band_gap_ev: float,
    min_wavelength_nm: float = DEFAULT_MIN_WAVELENGTH_NM,
    max_wavelength_nm: float = DEFAULT_MAX_WAVELENGTH_NM,
) -> Dict[str, Any]:
    """Compute absorption-eligible and complementary below-gap intervals in nm.

    The default plotting domain is 200-2000 nm (UV 200-380 nm, Visible
    380-750 nm, IR/SWIR 750-2000 nm).

    Endpoint convention:
        Because absorption eligibility is defined by ``wavelength <= cutoff``,
        ``absorption_eligible_range_nm`` represents the closed interval
        ``[min, cutoff]`` (clipped to the plotting domain), whereas
        ``transmitted_range_nm`` represents the complementary half-open below-gap
        interval ``(cutoff, max]`` (or ``[min, max]`` when cutoff < min). The
        cutoff wavelength itself always belongs to the eligible side.

    Note:
        ``transmitted_range_nm`` marks the below-gap region in this idealized
        eligibility model and never implies measured transmittance percentages.
    """
    band_gap = _validate_positive_finite(band_gap_ev, "band_gap_ev")
    min_wl = _validate_positive_finite(min_wavelength_nm, "min_wavelength_nm")
    max_wl = _validate_positive_finite(max_wavelength_nm, "max_wavelength_nm")
    if min_wl >= max_wl:
        raise ValueError(
            "min_wavelength_nm must be strictly smaller than max_wavelength_nm, "
            f"got min={min_wl!r}, max={max_wl!r}."
        )

    cutoff_nm = cutoff_wavelength_nm(band_gap)
    at_lower_boundary = cutoff_nm == min_wl
    at_upper_boundary = cutoff_nm == max_wl

    if cutoff_nm < min_wl:
        cutoff_position = "below_range"
        absorption_eligible_range: Optional[List[float]] = None
        transmitted_range: Optional[List[float]] = [min_wl, max_wl]
        clipped_to_domain = True
    elif cutoff_nm > max_wl:
        cutoff_position = "above_range"
        absorption_eligible_range = [min_wl, max_wl]
        transmitted_range = None
        clipped_to_domain = True
    else:
        cutoff_position = "within_range"
        absorption_eligible_range = [min_wl, cutoff_nm]
        transmitted_range = None if at_upper_boundary else [cutoff_nm, max_wl]
        clipped_to_domain = False

    return {
        "band_gap_ev": band_gap,
        "cutoff_wavelength_nm": cutoff_nm,
        "plotting_domain_nm": [min_wl, max_wl],
        "spectral_regions_nm": {
            "ultraviolet": _clip_interval(0.0, VISIBLE_MIN_WAVELENGTH_NM, min_wl, max_wl),
            "visible": _clip_interval(
                VISIBLE_MIN_WAVELENGTH_NM, VISIBLE_MAX_WAVELENGTH_NM, min_wl, max_wl
            ),
            "infrared_swir": _clip_interval(
                VISIBLE_MAX_WAVELENGTH_NM, math.inf, min_wl, max_wl
            ),
        },
        "absorption_eligible_range_nm": absorption_eligible_range,
        "transmitted_range_nm": transmitted_range,
        "cutoff_position": cutoff_position,
        "clipped_to_domain": clipped_to_domain,
        "at_lower_boundary": at_lower_boundary,
        "at_upper_boundary": at_upper_boundary,
        "endpoint_convention": (
            "absorption_eligible_range_nm is closed [min, cutoff] (wavelength <= cutoff); "
            "transmitted_range_nm is complementary below-gap (cutoff, max] when "
            "within range, or [min, max] when cutoff < min."
        ),
        "interpretation_note": (
            "transmitted_range_nm denotes the below-gap non-eligible spectral "
            "region in the idealized eligibility model, not measured transmittance."
        ),
    }


def classify_visible_eligibility(band_gap_ev: float) -> str:
    """Classify visible-spectrum (380-750 nm) absorption eligibility.

    Returns one of:
        - "No visible wavelengths eligible" (cutoff < 380 nm)
        - "Partial visible range eligible" (380 nm <= cutoff < 750 nm)
        - "Entire visible range eligible" (cutoff >= 750 nm)
    """
    cutoff_nm = cutoff_wavelength_nm(band_gap_ev)
    if cutoff_nm < VISIBLE_MIN_WAVELENGTH_NM:
        return "No visible wavelengths eligible"
    if cutoff_nm < VISIBLE_MAX_WAVELENGTH_NM:
        return "Partial visible range eligible"
    return "Entire visible range eligible"


def identify_material(
    band_gap_ev: float,
    tolerance_ev: float = DEFAULT_IDENTIFY_TOLERANCE_EV,
) -> Dict[str, Any]:
    """Match an input band-gap energy against the seven approved material presets.

    Uses ``|E_g_input - E_g_material| <= tolerance_ev`` (with 1e-12 eV guard
    for IEEE-754 decimal subtraction noise when ``tolerance_ev > 0``).

    Returns status ``"matched"``, ``"no_match"``, or ``"ambiguous"`` along with
    all candidate materials within tolerance. Never returns an out-of-tolerance
    material as a match.
    """
    band_gap = _validate_positive_finite(band_gap_ev, "band_gap_ev")
    tolerance = _validate_nonnegative_finite(tolerance_ev, "tolerance_ev")

    boundary_limit = tolerance + _FLOAT_BOUNDARY_EPS if tolerance > 0.0 else 0.0
    candidates: List[Dict[str, Any]] = []

    for material in MATERIALS:
        signed_diff = band_gap - material.band_gap_ev
        abs_diff = abs(signed_diff)
        if abs_diff <= boundary_limit:
            candidates.append(
                {
                    "id": material.id,
                    "name": material.name,
                    "formula": material.formula,
                    "band_gap_ev": material.band_gap_ev,
                    "category": material.category,
                    "band_gap_type": material.band_gap_type,
                    "signed_difference_ev": signed_diff,
                    "abs_difference_ev": abs_diff,
                }
            )

    candidates.sort(key=lambda item: item["abs_difference_ev"])

    if len(candidates) == 1:
        status = "matched"
        matched_material: Optional[Dict[str, Any]] = candidates[0]
        note = (
            f"Matched {matched_material['name']} ({matched_material['formula']}) "
            f"within +/-{tolerance:.4g} eV tolerance."
        )
    elif len(candidates) == 0:
        status = "no_match"
        matched_material = None
        note = (
            f"No reference material lies within +/-{tolerance:.4g} eV of "
            f"{band_gap:.4g} eV."
        )
    else:
        status = "ambiguous"
        matched_material = None
        names = ", ".join(c["formula"] for c in candidates)
        note = (
            f"Multiple reference materials ({names}) lie within "
            f"+/-{tolerance:.4g} eV of {band_gap:.4g} eV."
        )

    return {
        "input_band_gap_ev": band_gap,
        "tolerance_ev": tolerance,
        "status": status,
        "matched_material": matched_material,
        "candidates": candidates,
        "note": note,
    }


def simulate_system(
    band_gap_ev: float,
    selected_wavelength_nm: float,
    match_display_precision: bool = False,
    min_wavelength_nm: float = DEFAULT_MIN_WAVELENGTH_NM,
    max_wavelength_nm: float = DEFAULT_MAX_WAVELENGTH_NM,
    tolerance_ev: float = DEFAULT_IDENTIFY_TOLERANCE_EV,
) -> Dict[str, Any]:
    """Run an integrated Milestone 1 simulation by delegating to engine functions."""
    photon_result = evaluate_photon(
        wavelength_nm=selected_wavelength_nm,
        band_gap_ev=band_gap_ev,
        match_display_precision=match_display_precision,
    )
    spectral_ranges = calculate_spectral_ranges(
        band_gap_ev=band_gap_ev,
        min_wavelength_nm=min_wavelength_nm,
        max_wavelength_nm=max_wavelength_nm,
    )
    visible_eligibility = classify_visible_eligibility(band_gap_ev)
    material_identification = identify_material(
        band_gap_ev=band_gap_ev,
        tolerance_ev=tolerance_ev,
    )

    return {
        "band_gap_ev": photon_result["band_gap_ev"],
        "selected_wavelength_nm": photon_result["wavelength_nm"],
        "photon_energy_ev": photon_result["photon_energy_ev"],
        "cutoff_wavelength_nm": photon_result["cutoff_wavelength_nm"],
        "energy_difference_ev": photon_result["energy_difference_ev"],
        "spectral_region": photon_result["spectral_region"],
        "absorption_eligible": photon_result["absorption_eligible"],
        "photon_classification": photon_result["classification"],
        "photon_evaluation": photon_result,
        "spectral_ranges": spectral_ranges,
        "visible_eligibility": visible_eligibility,
        "material_identification": material_identification,
    }
