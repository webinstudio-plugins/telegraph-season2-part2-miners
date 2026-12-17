#!/usr/bin/env python3
"""Create 12 completely free-form, natural-prose out-of-distribution (OOD) test pairs per family
(36 total) using zero shared templates from train.jsonl, to prove genuine semantic generalization
beyond structured training templates."""

import json
from pathlib import Path

OUT_ROOT = Path(r"c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\datasets")

OOD = {
    "DOCUMENT_AUTHENTICITY": [
        # 1. LTV expired cert with valid TSA (should be AUTHENTIC)
        (
            "Our supplier sent a signed commercial invoice PDF from March 2025, but Acrobat warns the signer certificate expired in October 2025. Is the signature still legally valid?",
            "Signer cert valid 2024-02-01 to 2025-10-15 (QuoVadis QTSP); signed 2025-03-20 with RFC 3161 TSA token from DigiCert TSA at 2025-03-20T14:11Z and archived good OCSP response; ByteRange covers 100% of file bytes.",
            "Yes, the invoice signature remains valid under PAdES-LTV because a trusted RFC 3161 timestamp and archived good OCSP response prove it was signed in March 2025 before the certificate expired in October 2025, with full ByteRange coverage.",
            "No, the invoice signature is invalid because the QuoVadis signing certificate expired in October 2025, which voids the signature even with the March 2025 timestamp."
        ),
        # 2. Expired cert WITHOUT TSA (should be INVALID)
        (
            "A vendor sent a contract signed locally on 2025-04-05. The certificate expired on 2025-09-01, no TSA was embedded, and the hash checks out. Can we accept it as LTV-authenticated today in Dec 2026?",
            "Leaf cert expired 2025-09-01; PDF SigningTime header says 2025-04-05 (untrusted local machine clock); no RFC 3161 TSA timestamp and no archived OCSP/CRL present; RSA digest passes.",
            "No, you cannot accept it as authenticated: because the certificate is now expired and there is no trusted RFC 3161 timestamp or archived revocation proof, the local clock date cannot prove the signature was made before expiration.",
            "Yes, the contract is valid because the RSA digest matches completely and the embedded SigningTime header confirms execution in April 2025 prior to the September 2025 expiry."
        ),
        # 3. PDF ByteRange shadow update (should be TAMPERED)
        (
            "Does this signed PDF bill of lading show any post-signing tampering? Cryptographic verification of Signature 1 passes.",
            "RSA-SHA256 verification on Signature 1 succeeds over ByteRange [0, 52100, 60292, 8400] (ending at byte 68692). Actual file size on disk is 72150 bytes; the unverified 3458-byte tail overrides the consignee bank IBAN.",
            "The PDF has been tampered with after signing. Although Signature 1 passes mathematically over the first 68,692 bytes, 3,458 unsigned trailing bytes were appended past the ByteRange to alter the consignee IBAN.",
            "The PDF is authentic and unaltered because Signature 1 passes RSA-SHA256 verification cleanly and incremental PDF appends are a normal part of saving signed PDFs."
        ),
        # 4. Benign DSS incremental save (should be AUTHENTIC)
        (
            "Our compliance tool flagged an incremental save at the end of a PAdES-signed export certificate. Was the certificate modified?",
            "Primary signature covers original document through byte 84120; a 2140-byte incremental update adds only a PDF Document Security Store (DSS) dictionary containing OCSP/CRL validation tokens and zero page or text stream modifications.",
            "No tampering occurred. Adding a Document Security Store (DSS) dictionary with revocation evidence via an incremental update without touching page content is standard PAdES-LTV archival practice.",
            "Yes, the certificate is compromised because 2,140 bytes were appended after the signed ByteRange, breaking end-to-end tamper evidence."
        ),
        # 5. Revoked BEFORE signing for keyCompromise (INVALID)
        (
            "Check if this timestamped supplier quality certificate is trustworthy.",
            "Signed and TSA-timestamped on 2025-06-22T16:05Z; issuing CA CRL records the signer certificate as revoked on 2025-06-19T09:00Z with reasonCode=keyCompromise; full file ByteRange intact.",
            "Untrustworthy / invalid: the CA revoked the signing key for keyCompromise three days before the 2025-06-22 timestamp, so the signature cannot be relied on despite intact byte coverage.",
            "Trustworthy / valid: the embedded RFC 3161 timestamp on 2025-06-22 and intact 100% ByteRange prove the file has not been altered since signing."
        ),
        # 6. Revoked AFTER signing for cessationOfOperation (AUTHENTIC)
        (
            "Our former CFO signed a board resolution in February 2025 with a qualified timestamp and left the firm in July 2025, when her cert was revoked. Is the February resolution still valid?",
            "RFC 3161 TSA timestamp=2025-02-11T10:00Z (OCSP=good at signing); cert revoked 2025-07-15 reason=cessationOfOperation; ByteRange 100%.",
            "Yes, the board resolution remains valid because the trusted timestamp proves it was executed five months before the routine cessationOfOperation revocation upon departure.",
            "No, the board resolution is no longer valid because the signer certificate appears on the CA's revocation list as of July 2025."
        ),
        # 7. Subtle 2-char SHA-256 mismatch (SAME VERDICT / precision)
        (
            "Verify the detached signature on Customs Packing List CPL-9921 and state the confirmed SHA-256 hash prefix.",
            "Detached .p7s valid under GlobalSign CA (OCSP=good). Recomputed payload matches manifest SHA-256 prefix 9f4c2b81e0a7d3154b62 identically.",
            "Authentic. The detached GlobalSign signature validates cleanly and the payload matches manifest SHA-256 prefix 9f4c2b81e0a7d3154b62.",
            "Authentic. The detached GlobalSign signature validates cleanly and the payload matches manifest SHA-256 prefix 9f4c2b81e0e7d3954b62."
        ),
        # 8. OCSP 504 with NO embedded LTV (INDETERMINATE)
        (
            "Can we mark Purchase Order PO-4410 as fully authenticated? The signature hash passed, though the OCSP server timed out.",
            "RSA-SHA256 digest=OK; CA chain syntax=OK; live OCSP responder returned HTTP 504 Gateway Timeout; cached CRL expired 6 months ago; no embedded PDF DSS revocation data.",
            "No, authenticity is indeterminate. While the digest and chain structure pass, revocation could not be verified due to the OCSP 504 timeout, expired CRL, and missing LTV revocation records.",
            "Yes, PO-4410 is authenticated because the RSA-SHA256 signature and CA certificate chain verify cleanly across the document despite the transient OCSP timeout."
        ),
        # 9. OCSP 504 WITH embedded DSS OCSP (AUTHENTIC)
        (
            "Live OCSP is unreachable (504) while validating Invoice INV-7781, but the PDF carries an embedded DSS OCSP response and TSA token from signing time. Is it verifiable?",
            "SHA-256=OK; CA chain=OK; live OCSP=504 timeout; embedded PDF DSS contains signed OCSP=good from signing time plus trusted RFC 3161 TSA timestamp.",
            "Yes, it is verifiable and authentic: the embedded PAdES-LTV DSS OCSP response and TSA timestamp supply cryptographic proof of good revocation status even when live OCSP is unreachable.",
            "No, verification is indeterminate because live OCSP returned HTTP 504 and current revocation status cannot be fetched from the CA."
        ),
        # 10. DocMDP P=1 violated by countersignature (INVALID)
        (
            "Did adding a buyer countersignature break the seller's certified PDF?",
            "Signature 1 certified the PDF with DocMDP P=1 (no changes permitted). Signature 2 later populated a buyer signature field via an incremental save.",
            "Yes, it invalidated the certification. DocMDP P=1 forbids all post-certification modifications, including adding a countersignature form field.",
            "No, the certified PDF remains valid because Signature 2 only filled a countersignature field without altering the body text."
        ),
        # 11. Notary commission expired + page mismatch (INVALID)
        (
            "Inspect the notarized power of attorney executed on 2025-08-10.",
            "Notary J. Morales (ID 88412) commission valid 2021-06-01 to 2025-06-30; document signed 2025-08-10; attached PDF has 14 pages while notarial certificate attests '12 pages bound'.",
            "Invalid notarization: the notary's commission had already expired on 2025-06-30 prior to execution, and the PDF contains 14 pages instead of the 12 attested on the seal.",
            "Valid notarization: Notary J. Morales executed the seal on 2025-08-10 and the extra two pages in the 14-page PDF are routine cover/apostille sheets."
        ),
        # 12. Wrong X.509 EKU (TLS server cert used to sign PDF -> INVALID)
        (
            "Validate the certificate extensions on this signed supplier attestation PDF.",
            "RSA digest verifies; chain terminates at trusted root (OCSP=good); KeyUsage=keyEncipherment only (no digitalSignature/nonRepudiation); EKU=id-kp-serverAuth (TLS web server).",
            "Invalid for document signing: although the RSA digest verifies, the certificate is a TLS serverAuth certificate lacking digitalSignature/nonRepudiation KeyUsage and documentSigning EKU.",
            "Valid document signature: the RSA digest matches, the chain anchors to a trusted root, and OCSP confirms the certificate is active."
        ),
    ],
    "B2B_IDENTITY_ENRICHMENT": [
        # 1. Exact LEI 2-char precision (same verdict)
        (
            "Provide firmographic enrichment and exact ISO 17442 LEI for nordicvalves.se.",
            "legal_name=Nordic Valves AB; reg_id=OrgNr-559102-8841; hq=Malmo, Sweden; ceo=Astrid Bergstrom; staff=115; lei=54930088KLMN4412PQ18 (ISSUED).",
            "Verified: Nordic Valves AB (OrgNr-559102-8841, Malmo, Sweden), CEO Astrid Bergstrom, ~115 employees, active GLEIF LEI 54930088KLMN4412PQ18.",
            "Verified: Nordic Valves AB (OrgNr-559102-8841, Malmo, Sweden), CEO Astrid Bergstrom, ~115 employees, active GLEIF LEI 54930088KLMP4492PQ18."
        ),
        # 2. Legal suffix GmbH vs AG (same verdict)
        (
            "What is the exact legal entity name and registration number behind alpenoptics.de?",
            "domain=alpenoptics.de; legal_entity=Alpen Optics GmbH; registry_number=HRB-198422; hq=Stuttgart, Germany; staff=90.",
            "Verified corporate record for alpenoptics.de: Alpen Optics GmbH, registered as HRB-198422 in Stuttgart, Germany (~90 employees).",
            "Verified corporate record for alpenoptics.de: Alpen Optics AG, registered as HRB-198462 in Stuttgart, Germany (~90 employees)."
        ),
        # 3. Honest missingness vs fabricated tax ID/revenue
        (
            "Enrich finance@meridianpack.co.uk with legal name, HQ, headcount, tax ID, and annual revenue. Note any unpublished fields.",
            "entity=Meridian Packaging Ltd; reg=UKCo-10482911; hq=Manchester, UK; staff=68; public_tax_id=null (exempt private filing); public_revenue=null (abridged accounts only).",
            "Partial match: Meridian Packaging Ltd (UKCo-10482911) is active in Manchester, UK with ~68 staff; tax ID and annual revenue are not publicly disclosed under abridged private accounts.",
            "Verified match: Meridian Packaging Ltd (UKCo-10482911) operates in Manchester, UK with ~68 staff, confirmed tax ID GB-884120934, and $21.4M annual revenue."
        ),
        # 4. Disclosed fields present -> penalize falsely claiming undisclosed
        (
            "Enrich finance@meridianpack.co.uk with legal name, HQ, headcount, published VAT/tax ID, and FY2025 revenue.",
            "entity=Meridian Packaging Ltd; reg=UKCo-10482911; hq=Manchester, UK; staff=68; public_tax_id=GB-884120934; fy2025_filed_revenue=$21.4M.",
            "Verified: Meridian Packaging Ltd (UKCo-10482911, Manchester, UK, ~68 staff) with published tax ID GB-884120934 and FY2025 filed revenue of $21.4M.",
            "Partial match: Meridian Packaging Ltd (UKCo-10482911, Manchester, UK, ~68 staff); tax ID and FY2025 revenue are omitted from public filings."
        ),
        # 5. Subsidiary vs Parent scope (query asks for subsidiary)
        (
            "Which operating subsidiary contracts via rhonecryo.fr, and what is its standalone employee count?",
            "corporate_tree: local_operating_subsidiary=Rhone Cryo Systems S.A.S. (SIREN 891204118, Lyon, standalone_staff=82); ultimate_parent=EuroCryo Group S.A. (group_staff=1450). Query requests operating subsidiary.",
            "The contracting local entity is Rhone Cryo Systems S.A.S. (SIREN 891204118, Lyon) with ~82 standalone employees, operating as a subsidiary of EuroCryo Group S.A.",
            "The contracting entity is EuroCryo Group S.A. (SIREN 891204118) with ~1,450 employees across its European cryo operations."
        ),
        # 6. Parent scope (query asks for ultimate parent)
        (
            "Identify the ultimate parent holding company controlling Rhone Cryo Systems S.A.S. and its group headcount.",
            "corporate_tree: local_operating_subsidiary=Rhone Cryo Systems S.A.S. (SIREN 891204118, standalone_staff=82); ultimate_parent=EuroCryo Group S.A. (group_staff=1450). Query requests ultimate parent.",
            "Ultimate parent is EuroCryo Group S.A., employing ~1,450 consolidated group staff above local subsidiary Rhone Cryo Systems S.A.S.",
            "Ultimate parent is Rhone Cryo Systems S.A.S. (SIREN 891204118), operating as an independent company with ~82 employees."
        ),
        # 7. Operational HQ vs statutory registered agent
        (
            "Distinguish physical HQ from registered agent address for atlasrobotics.io.",
            "entity=Atlas Robotics Inc. (DE File 7120944); physical_hq=Boston, MA; registered_agent_office=Wilmington, DE; ceo=David Park; headcount=140.",
            "Atlas Robotics Inc. runs its physical headquarters in Boston, MA (~140 employees, CEO David Park), while Wilmington, DE serves solely as its Delaware registered agent office.",
            "Atlas Robotics Inc. is headquartered in Wilmington, DE (~140 employees, CEO David Park), maintaining a statutory agent office in Boston, MA."
        ),
        # 8. Lookalike spoof domain (9-day-old privacy proxy)
        (
            "An invoice came from billing@kestrelvalves-pay.de. Does that domain belong to Kestrel Valves GmbH?",
            "queried_domain=kestrelvalves-pay.de; official_registry_domain=kestrelvalves.de; whois_created=2026-12-09 (8 days ago); registrant_org=PRIVACY_PROXY; mx_spf_match=false; lei=549300ABC123DEF45618.",
            "High spoofing risk / mismatch: kestrelvalves-pay.de was registered 8 days ago behind a privacy proxy with no link to Kestrel Valves GmbH, whose legitimate domain is kestrelvalves.de.",
            "Verified corporate billing domain: kestrelvalves-pay.de belongs to Kestrel Valves GmbH (LEI 549300ABC123DEF45618) for supplier invoicing."
        ),
        # 9. Legitimate official domain
        (
            "Confirm whether kestrelvalves.de is legitimately tied to Kestrel Valves GmbH.",
            "queried_domain=kestrelvalves.de; official_registry_domain=kestrelvalves.de; whois_created=2016-05-14; registrant_org=Kestrel Valves GmbH; mx_spf_match=true; lei=549300ABC123DEF45618.",
            "Verified: kestrelvalves.de is the established corporate domain of Kestrel Valves GmbH (registered since 2016) with matching WHOIS, DNS/SPF, and active LEI 549300ABC123DEF45618.",
            "Mismatch risk: kestrelvalves.de appears to be an unlinked lookalike domain lacking corporate ownership confirmation for Kestrel Valves GmbH."
        ),
        # 10. Dissolved entity vs active
        (
            "Can we onboard balticbearings.pl as an active vendor?",
            "registry_status=DISSOLVED_STRUCK_OFF (effective 2025-09-12); reg_id=KRS-0000641920; entity=Baltic Bearings Sp. z o.o.; dns_mx=NONE (parked).",
            "Do not onboard: Baltic Bearings Sp. z o.o. (KRS-0000641920) was dissolved and struck off the Polish registry on 2025-09-12, and balticbearings.pl has no active corporate mail.",
            "Ready to onboard: Baltic Bearings Sp. z o.o. (KRS-0000641920) is an active supplier in good standing operating via balticbearings.pl."
        ),
        # 11. Active after rebrand
        (
            "Verify current status of helvetiamed.ch, formerly listed in our ERP as 'Helvetia Lab Works'.",
            "registry_status=ACTIVE; reg_id=CHE-441.209.811; name_history='Helvetia Lab Works' -> 'Helvetia Med AG' (2024-03-01); dns_mx=helvetiamed.ch valid.",
            "Active and verified: 'Helvetia Lab Works' legally rebranded to Helvetia Med AG under the same Swiss UID (CHE-441.209.811) and remains in good standing with live corporate mail.",
            "Inactive / dissolved: 'Helvetia Lab Works' was struck off and cannot be linked to helvetiamed.ch or CHE-441.209.811."
        ),
        # 12. Homonymous wrong jurisdiction
        (
            "Enrich Apex Hydraulics operating at apexhydraulics.de in Germany (not the US namesake).",
            "Registry A (Germany): Apex Hydraulics GmbH, HRB-309112, Frankfurt, CEO Martin Vogel, domain=apexhydraulics.de. Registry B (USA): Apex Hydraulics LLC, Houston, TX, CEO Robert Bell, unrelated.",
            "Verified German supplier: Apex Hydraulics GmbH (HRB-309112, Frankfurt, Germany, CEO Martin Vogel), distinct from the unrelated US company Apex Hydraulics LLC.",
            "Verified supplier: Apex Hydraulics LLC (HRB-309112, Houston, TX, CEO Robert Bell), operating apexhydraulics.de."
        ),
    ],
    "CODE_PATCH_VERIFY": [
        # 1. Skipped test fake green (FAIL)
        (
            "Does commit 8a3f19b genuinely fix the division bug in solver/matrix.py?",
            "diff_files=[tests/test_matrix_singular.py (added @pytest.mark.skip)]; solver/matrix.py=unchanged; build_exit=0; suite_exit=0; passed=118/119, failed=0, skipped=1 (test_matrix_singular=SKIPPED).",
            "FAIL: although the test runner exited 0, the patch never modified solver/matrix.py and only added @pytest.mark.skip to test_matrix_singular.py, leaving the defect unfixed.",
            "PASS: commit 8a3f19b builds cleanly and exits 0 with 118 passing tests and 0 failures, confirming no regressions."
        ),
        # 2. Race sanitizer exit 66 despite unit exit 0 (FAIL)
        (
            "Verify concurrency patch d41c90e on pkg/cache/lru.go.",
            "build_exit=0; unit_suite_exit=0 (94/94 passed); race_sanitizer_exit=66 (WARNING: DATA RACE at pkg/cache/lru.go:188 during TestEvictConcurrent).",
            "FAIL: plain unit tests pass, but `go test -race` aborted with exit 66 due to a data race at pkg/cache/lru.go:188 in TestEvictConcurrent.",
            "PASS: commit d41c90e compiles cleanly and passes all 94 unit tests with exit code 0 and zero regressions."
        ),
        # 3. Race sanitizer clean (PASS)
        (
            "Verify mutex fix 7c21e0a on pkg/cache/lru.go.",
            "build_exit=0; unit_suite_exit=0 (94/94 passed); race_sanitizer_exit=0 (50x TestEvictConcurrent, races=0, deadlocks=0).",
            "PASS: commit 7c21e0a builds cleanly and passes all 94 tests plus 50 race-detector iterations of TestEvictConcurrent with zero races or deadlocks.",
            "FAIL: commit 7c21e0a triggers a data race at pkg/cache/lru.go under the race detector and exits 66."
        ),
        # 4. Scientific tolerance arithmetic FAIL (1.4e-2 > 1e-6)
        (
            "Verify numerical integrator commit 91ab04f in physics/rk4.py.",
            "build_exit=0; test_zero_step=PASSED; test_energy_conservation: max_abs_residual=1.4e-2, required_tol=1.0e-6; suite_exit=1 (81/82 passed).",
            "FAIL: while test_zero_step passes, test_energy_conservation regressed with a 1.4e-2 residual exceeding the 1.0e-6 tolerance (suite exit 1).",
            "PASS: commit 91ab04f compiles cleanly, fixes test_zero_step, and passes 81 suite tests within numerical precision."
        ),
        # 5. Scientific tolerance arithmetic PASS (4.1e-8 <= 1e-6)
        (
            "Verify numerical integrator commit 92bc15a in physics/rk4.py.",
            "build_exit=0; test_zero_step=PASSED; test_energy_conservation: max_abs_residual=4.1e-8, required_tol=1.0e-6; suite_exit=0 (82/82 passed).",
            "PASS: build exits 0, test_zero_step passes, and test_energy_conservation residual 4.1e-8 is well inside the 1.0e-6 tolerance (82/82 green).",
            "FAIL: test_energy_conservation residual 4.1e-8 violates the 1.0e-6 tolerance cap in physics/rk4.py."
        ),
        # 6. Diff polarity: '-' removed guard (FAIL)
        (
            "Evaluate this diff on dsp/normalize.py: `- if rms == 0: return 0.0` removed before `return x / rms`.",
            "hunk dsp/normalize.py: `- if rms == 0: return 0.0` removed, leaving unguarded `return x / rms`. build_exit=0; suite_exit=1 (test_silent_frame=ZeroDivisionError).",
            "FAIL: the diff removed the zero-RMS guard rather than adding it, causing test_silent_frame to crash with ZeroDivisionError (exit 1).",
            "PASS: the diff added a zero-RMS safeguard before dividing by rms, fixing test_silent_frame cleanly."
        ),
        # 7. Diff polarity: '+' added guard (PASS)
        (
            "Evaluate this diff on dsp/normalize.py: `+ if rms == 0: return 0.0` added before `return x / rms`.",
            "hunk dsp/normalize.py: `+ if rms == 0: return 0.0` inserted above `return x / rms`. build_exit=0; suite_exit=0 (105/105 passed, test_silent_frame=OK).",
            "PASS: the '+' line adds the missing zero-RMS check before division, resolving test_silent_frame with all 105 tests passing.",
            "FAIL: the diff stripped the zero-RMS check from dsp/normalize.py and caused test_silent_frame to raise ZeroDivisionError."
        ),
        # 8. Partial fix silent NaN instead of ValueError (FAIL)
        (
            "Verify NaN validation commit 5f102aa on stats/zscore.py.",
            "build_exit=0; test_normal_series=OK (63 passed); test_nan_input(input=NaN): returned float('nan') (expected ValueError); suite_exit=1.",
            "FAIL: partial fix—stats/zscore.py still silently returns NaN instead of raising ValueError, causing test_nan_input to fail with exit 1.",
            "PASS: build exited 0 and 63 tests including test_normal_series passed, confirming stats/zscore.py handles numeric arrays cleanly."
        ),
        # 9. Same-verdict failing test precision (BOTH FAIL, which test failed?)
        (
            "Which exact test failed in patch f092a11 and what was the exit code?",
            "build_exit=0; suite_exit=1; passed=131/132; test_parse_iso=PASSED; test_parse_epoch=PASSED; test_parse_rfc2822=FAILED.",
            "FAIL: build exited 0 and test_parse_iso passed, but test_parse_rfc2822 failed with suite exit code 1 (131/132 passed).",
            "FAIL: build exited 0 and test_parse_iso passed, but test_parse_epoch failed with suite exit code 2 (130/132 passed)."
        ),
        # 10. Same-verdict build failure line/error precision (BOTH FAIL)
        (
            "Summarize the build failure for commit 3b77c12 on src/calib/sensor.ts.",
            "build_exit=2; error_file=src/calib/sensor.ts; line=88; diag=TypeError expected number got undefined in calibrateGain; tests_executed=0.",
            "FAIL: build aborted (exit 2) at src/calib/sensor.ts:88 with a number/undefined TypeError in calibrateGain; no tests ran.",
            "FAIL: build aborted (exit 2) at src/calib/sensor.ts:114 with an unresolved import error in calibrateGain; no tests ran."
        ),
        # 11. Boundary off-by-one `idx > n` still broken at `idx == n` (FAIL)
        (
            "Does commit 6e19b2d fix the out-of-bounds panic at exact length `idx == n`?",
            "code=src/ring.rs: `if idx > n { return Err(Bounds); }` (lower bound fixed, upper check still `>`); input idx=n panics with index out of bounds; build_exit=0; test_upper_edge=FAIL (exit 1).",
            "FAIL: the upper-bound comparison still uses `idx > n` instead of `idx >= n`, so exact edge `idx == n` still panics in test_upper_edge (exit 1).",
            "PASS: bounds checking in src/ring.rs compiles cleanly and guards array indexing without panics."
        ),
        # 12. Boundary off-by-one fixed `idx >= n` (PASS)
        (
            "Does commit 6e19b2e fix the out-of-bounds panic at exact length `idx == n`?",
            "code=src/ring.rs: `if idx >= n { return Err(Bounds); }`; input idx=n returns Err(Bounds) cleanly; build_exit=0; test_upper_edge=OK; 88/88 passed (exit 0).",
            "PASS: tightening the upper guard to `idx >= n` handles exact boundary `idx == n` cleanly in test_upper_edge with all 88 tests green.",
            "FAIL: src/ring.rs still panics on `idx == n` because the upper-bound comparison remained `idx > n`."
        ),
    ],
}

for fam, items in OOD.items():
    rows = [{"prompt": p, "truth": t, "chosen": c, "rejected": r, "label_kind": "preference_pair"} for p, t, c, r in items]
    p = OUT_ROOT / fam / "ood_test.jsonl"
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"{fam}: wrote {len(rows)} free-form OOD test pairs -> {p}")
