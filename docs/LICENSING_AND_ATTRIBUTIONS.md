# Licensing Checklist & Third-Party Attributions

## 1. Project Codebase Licensing Status

* **Current Repository Status:** **Private Repository — No Root Open-Source License Assigned Yet**
* **Why No Root `LICENSE` Is Included Yet:** This project was created by four First-Year Engineering students for **Physics for Engineers (FE-1BSC2L)** at **Xavier Institute of Engineering, Mumbai**. Choosing an open-source license (such as MIT) and ever switching visibility from `PRIVATE` to `PUBLIC` requires explicit agreement from all four contributors and confirmation of applicable academic/departmental ownership policies.

### Group Consent & Public-Release Checklist
- [ ] Written/recorded consent from **Contributor 1**
- [ ] Written/recorded consent from **Contributor 2**
- [ ] Written/recorded consent from **Contributor 3**
- [ ] Written/recorded consent from **Contributor 4**
- [ ] Confirmation of applicable **Xavier Institute of Engineering (XIE)** academic project ownership policy
- [ ] Removal/redaction of student/faculty evaluation-sheet assets before any future public release (the exact sheet must remain **PRIVATE** only)
- [ ] Agreed root license choice approved by all contributors added as root `LICENSE` prior to any visibility change

---

## 2. Preserved Third-Party Software Licenses

All bundled third-party runtime modules retain their original license files verbatim inside the repository:

| Component | Purpose | Version / Provenance | License | License File |
| :--- | :--- | :--- | :--- | :--- |
| **Three.js** | Offline 3D optical workbench & post-processing | `0.187.0` (`Copyright © 2010-2026 three.js authors`) | **MIT License** | [static/vendor/three/LICENSE](../static/vendor/three/LICENSE) |
| **ascii-magic-art** | Gateway ASCII portal runtime & Harbour Gateway piece | `2026` (`Copyright (c) 2026 ASCII Magic`) | **MIT License** | [static/vendor/ascii-magic-art/LICENSE](../static/vendor/ascii-magic-art/LICENSE) |

---

## 3. Scientific Datasets & Media Assets

* **Optical Constants Dataset (`k(λ)`):** Compiled from [`polyanskiy/refractiveindex.info-database`](https://github.com/polyanskiy/refractiveindex.info-database) (commit `e6d15e364f70de1cad8a96a20f75689f2fba8b21`, `2026-11-07T01:43:35Z`), released under **CC0 1.0 Universal (Public Domain Dedication)** ([refractiveindex.info/about](https://refractiveindex.info/about)). Embedded in [`static/data/reference_spectra.json`](../static/data/reference_spectra.json):
  * $\text{SiO}_2$: D. Franta et al., *Proc. SPIE* **9890**, 989014 (2016)
  * $\text{Si}$: D. Franta et al., *Appl. Surf. Sci.* **421**, 405–419 (2017)
  * $\text{Ge}$: T. N. Nunley et al., *J. Vac. Sci. Technol. B* **34**, 061205 (2016)
  * $\text{GaAs}$: K. Papatryfonos et al., *AIP Adv.* **11**, 025327 (2021) (MBE-grown `x = 0`)
  * $\text{GaP}$: D. E. Aspnes & A. A. Studna, *Phys. Rev. B* **27**, 985–1009 (1983)
  * $\text{CdS}$: R. E. Treharne et al., *J. Phys.: Conf. Ser.* **286**, 012038 (2011) (RF-sputtered thin film)
  * $\text{GaN}$ audit exclusion: T. Kawashima et al., *J. Appl. Phys.* **82**, 3528–3535 (1997) (excluded from bulk plotting due to visible sub-gap $k$ values)
* **Atomic & Solar Reference Tables:** Standard air Fraunhofer wavelengths and telluric bands (`Cambridge University Press 9780521899352`, `EURECA Solar Spectrum`); `He I D3 (587.562 nm)` chromospheric emission history (`Living Reviews in Solar Physics`, `10.12942/lrsp-2014-1`).
* **Band-Gap Presets & Literature Constants:** Documented in [`materials_db.py`](../materials_db.py) (`Ioffe NSM Archive`, `Sze & Ng`).
* **Archival Laboratory Wall Portrait ([`static/assets/solvay_1927.jpg`](../static/assets/solvay_1927.jpg)):** Fifth Solvay International Conference on Electrons and Photons (Brussels, October 1927; photograph by Benjamin Couprie, Institut International de Physique Solvay) — historical public-domain photograph.
* **Project Evaluation Sheet Assets ([`static/assets/xie_project_evaluation_sheet_a4.png`](../static/assets/xie_project_evaluation_sheet_a4.png) & [`static/assets/xie_project_evaluation_sheet.pdf`](../static/assets/xie_project_evaluation_sheet.pdf)):** User-supplied original FE-1BSC2L XIE evaluation sheet preserved **verbatim** for the private demonstration repository (`PRIVATE` repository exception; contains identifying student and faculty details and must not be published publicly without separate authorization/redaction).
