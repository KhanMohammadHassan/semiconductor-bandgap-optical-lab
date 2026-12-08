"""Reference material database for the Semiconductor Light Absorption Simulator.

Contains the seven approved ~300 K material presets (one reference insulator
and six semiconductors) with explicit band-gap types, crystal structures where
verified, bibliographic source notes, and model-scope disclosures.
"""

from dataclasses import asdict, dataclass
from typing import Any, Dict, List, Optional, Tuple


@dataclass(frozen=True)
class MaterialPreset:
    """Immutable metadata record for an approved reference material at ~300 K."""

    id: str
    name: str
    formula: str
    band_gap_ev: float
    category: str
    band_gap_type: str
    reference_temperature_k: float
    temperature_note: str
    crystal_structure: Optional[str]
    source_reference: str
    source_urls: Tuple[str, ...]
    source_verification_status: str
    notes: str

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-serializable dictionary representation of this preset."""
        data = asdict(self)
        data["source_urls"] = list(self.source_urls)
        return data


MATERIALS: Tuple[MaterialPreset, ...] = (
    MaterialPreset(
        id="sio2",
        name="Fused Silica",
        formula="SiO2",
        band_gap_ev=9.00,
        category="Reference insulator",
        band_gap_type="Not applicable",
        reference_temperature_k=300.0,
        temperature_note="Approximately 300 K (room temperature)",
        crystal_structure="Amorphous",
        source_reference=(
            "Sze and Ng, Physics of Semiconductor Devices, 3rd edition; "
            "amorphous SiO2 optical-edge literature"
        ),
        source_urls=(),
        source_verification_status=(
            "Selected project reference value from technical audit; exact "
            "edition page numbers and citation identifiers were not fetched or "
            "verified locally."
        ),
        notes=(
            "Reference insulator included to demonstrate optical transparency "
            "across UV-visible-IR wavelengths; not a semiconductor. Its 9.00 eV "
            "selected project reference gap places the cutoff in the deep UV "
            "(~137.7602 nm), below the 200-2000 nm plotting domain."
        ),
    ),
    MaterialPreset(
        id="gan",
        name="Gallium Nitride",
        formula="GaN",
        band_gap_ev=3.44,
        category="Semiconductor",
        band_gap_type="Direct",
        reference_temperature_k=300.0,
        temperature_note="Approximately 300 K",
        crystal_structure="Hexagonal Wurtzite",
        source_reference="Ioffe NSM Archive (selected Wurtzite GaN reference value)",
        source_urls=(
            "https://www.ioffe.ru/SVA/NSM/Semicond/GaN/bandstr.html",
        ),
        source_verification_status=(
            "Crystal structure and reference URL supplied by technical audit "
            "(selected project reference value, not a universal constant); "
            "external URL was not fetched locally."
        ),
        notes=(
            "Wide-band-gap direct semiconductor (Hexagonal Wurtzite, 3.44 eV "
            "selected project reference). The simplified engine evaluates only "
            "the energetic threshold (E_ph >= E_g) and does not compute "
            "absorption coefficients, reflectance, or transmission intensity."
        ),
    ),
    MaterialPreset(
        id="cds",
        name="Cadmium Sulfide",
        formula="CdS",
        band_gap_ev=2.42,
        category="Semiconductor",
        band_gap_type="Direct",
        reference_temperature_k=300.0,
        temperature_note="Approximately 300 K",
        crystal_structure="Hexagonal Wurtzite",
        source_reference=(
            "Bulk hexagonal Wurtzite CdS reference data at ~300 K"
        ),
        source_urls=(
            "https://www.mdpi.com/2673-6497/6/4/61",
        ),
        source_verification_status=(
            "Crystal structure and reference URL supplied by technical audit "
            "(selected project reference value, not a universal constant); "
            "external URL was not fetched locally."
        ),
        notes=(
            "Uses the selected bulk hexagonal Wurtzite value of 2.42 eV. "
            "Thin-film or mixed-phase CdS literature reports varying values of "
            "approximately 2.41-2.56 eV. The core engine evaluates only "
            "energetic eligibility (E_ph >= E_g) without modeling absorption "
            "coefficients or reflectance."
        ),
    ),
    MaterialPreset(
        id="gap",
        name="Gallium Phosphide",
        formula="GaP",
        band_gap_ev=2.26,
        category="Semiconductor",
        band_gap_type="Indirect",
        reference_temperature_k=300.0,
        temperature_note="Approximately 300 K",
        crystal_structure="Cubic Zinc Blende",
        source_reference="Ioffe NSM Archive (selected GaP reference value)",
        source_urls=(
            "https://www.ioffe.ru/SVA/NSM/Semicond/GaP/basic.html",
            "https://www.ioffe.ru/SVA/NSM/Semicond/GaP/bandstr.html",
        ),
        source_verification_status=(
            "Crystal structure and reference URLs supplied by technical audit "
            "(selected project reference value, not a universal constant); "
            "external URLs were not fetched locally."
        ),
        notes=(
            "Indirect-band-gap semiconductor (Cubic Zinc Blende): optical "
            "transitions near the gap require phonon assistance to conserve "
            "crystal momentum. Limitation: the core engine applies the same "
            "simplified energetic threshold (E_ph >= E_g) to direct and "
            "indirect materials and does not model phonon broadening or "
            "transition-probability differences."
        ),
    ),
    MaterialPreset(
        id="gaas",
        name="Gallium Arsenide",
        formula="GaAs",
        band_gap_ev=1.42,
        category="Semiconductor",
        band_gap_type="Direct",
        reference_temperature_k=300.0,
        temperature_note="Approximately 300 K",
        crystal_structure="Cubic Zinc Blende",
        source_reference="Ioffe NSM Archive (selected GaAs reference value)",
        source_urls=(
            "https://www.ioffe.ru/SVA/NSM/Semicond/GaAs/basic.html",
            "https://www.ioffe.ru/SVA/NSM/Semicond/GaAs/bandstr.html",
        ),
        source_verification_status=(
            "Crystal structure and reference URLs supplied by technical audit "
            "(selected project reference value, not a universal constant); "
            "external URLs were not fetched locally."
        ),
        notes=(
            "Direct-band-gap semiconductor (Cubic Zinc Blende) with cutoff in "
            "the near-infrared (~873.1282 nm). The simplified engine evaluates "
            "only energetic eligibility (E_ph >= E_g) and does not compute "
            "absorption percentages or reflectance."
        ),
    ),
    MaterialPreset(
        id="si",
        name="Silicon",
        formula="Si",
        band_gap_ev=1.12,
        category="Semiconductor",
        band_gap_type="Indirect",
        reference_temperature_k=300.0,
        temperature_note="Approximately 300 K",
        crystal_structure="Diamond Cubic",
        source_reference="Ioffe NSM Archive (selected Si reference value)",
        source_urls=(
            "https://www.ioffe.ru/SVA/NSM/Semicond/Si/basic.html",
            "https://www.ioffe.ru/SVA/NSM/Semicond/Si/bandstr.html",
        ),
        source_verification_status=(
            "Crystal structure and reference URLs supplied by technical audit "
            "(selected project reference value, not a universal constant); "
            "external URLs were not fetched locally."
        ),
        notes=(
            "Indirect-band-gap semiconductor (Diamond Cubic): optical "
            "transitions near the gap require phonon assistance to conserve "
            "crystal momentum. Limitation: the core engine applies the same "
            "simplified energetic threshold (E_ph >= E_g) to direct and "
            "indirect materials and does not model phonon broadening or "
            "indirect absorption-edge shapes."
        ),
    ),
    MaterialPreset(
        id="ge",
        name="Germanium",
        formula="Ge",
        band_gap_ev=0.66,
        category="Semiconductor",
        band_gap_type="Indirect",
        reference_temperature_k=300.0,
        temperature_note="Approximately 300 K",
        crystal_structure="Diamond Cubic",
        source_reference="Ioffe NSM Archive (selected Ge reference value)",
        source_urls=(
            "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/basic.html",
            "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/bandstr.html",
        ),
        source_verification_status=(
            "Crystal structure and reference URLs supplied by technical audit "
            "(selected project reference value, not a universal constant); "
            "external URLs were not fetched locally."
        ),
        notes=(
            "Indirect-band-gap semiconductor (Diamond Cubic) with cutoff in "
            "the short-wave infrared (~1878.5485 nm): optical transitions near "
            "the gap require phonon assistance to conserve crystal momentum. "
            "Limitation: the core engine applies the same simplified energetic "
            "threshold (E_ph >= E_g) to direct and indirect materials and does "
            "not model phonon broadening or absorption coefficients."
        ),
    ),
)

MATERIALS_BY_ID: Dict[str, MaterialPreset] = {
    material.id: material for material in MATERIALS
}


def list_materials() -> List[MaterialPreset]:
    """Return all approved reference materials in canonical order."""
    return list(MATERIALS)


def get_material(material_id: str) -> MaterialPreset:
    """Return a material preset by its stable ID (case-insensitive).

    Raises:
        TypeError: If ``material_id`` is not a string.
        KeyError: If no preset matches the normalized ID.
    """
    if not isinstance(material_id, str):
        raise TypeError(f"material_id must be a string, got {type(material_id).__name__}.")
    normalized = material_id.strip().lower()
    if normalized not in MATERIALS_BY_ID:
        available = ", ".join(MATERIALS_BY_ID.keys())
        raise KeyError(
            f"Unknown material ID {material_id!r}. Available IDs: {available}."
        )
    return MATERIALS_BY_ID[normalized]
