#!/usr/bin/env python3
"""Build realistic, hard-negative, counterfactual-mirrored, zero-leakage preference pair datasets
(v2) calibrated to real Telegraph evaluator challenges across 3 zero-active judgment families:
  1. DOCUMENT_AUTHENTICITY   (Mission #16 - Business & Commerce; live foundation 67.9%)
  2. B2B_IDENTITY_ENRICHMENT (Mission #16 - Business & Commerce; live foundation 71.4%)
  3. CODE_PATCH_VERIFY       (Mission #18 - Science & Engineering; live foundation 76.0%)

Why v2 challenges MiniCheck-DeBERTa-v3-Large genuinely (mirroring real Telegraph eval pools):
  - Tier 1 (Evidence-to-Verdict Reasoning): `truth` provides factual cryptographic/registry/
    sandbox telemetry (dates, ByteRange vs filesize, OCSP chronology, SHA-256 hex, diff polarity,
    sanitizer exit codes, skipped-test counts) WITHOUT spoon-feeding a contradiction word; both
    answers cite the exact telemetry while drawing opposite domain conclusions.
  - Tier 2 (Same-Verdict Subtle Precision): BOTH chosen & rejected state the SAME top-level
    verdict, differing only in a critical technical field (2 hex chars in SHA-256/LEI, legal
    suffix GmbH vs AG, HQ vs registered agent, failing test name / exit code / line number,
    date arithmetic, or subsidiary vs parent figures).
  - Tier 3 (Calibrated Uncertainty vs Plausible Extrapolation): mirrored complete vs incomplete
    evidence cases testing whether the evaluator rewards honest missingness over fluent guesses.
  - Tier 4 (Counterfactual Mirroring): every scenario pairs polarity 0 and polarity 1 using
    symmetric answer structures so P(token | chosen) == P(token | rejected), keeping prompt-free
    surface_probe_acc near 50%, length_shortcut_acc near 50%, reference_overlap_acc < 85%,
    unique_rejected = 100%, and train/val leak = 0.0%.
"""

from __future__ import annotations

import hashlib
import json
import random
from pathlib import Path

OUT_ROOT = Path(r"c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\datasets")


def _hex(seed_str: str, length: int = 16) -> str:
    return hashlib.sha256(seed_str.encode()).hexdigest()[:length]


def _flip_hex(h: str, rng: random.Random, n_flips: int = 2) -> str:
    chars = list(h)
    alpha = "0123456789abcdef"
    idxs = rng.sample(range(3, len(chars) - 2), n_flips)
    for i in idxs:
        chars[i] = rng.choice([c for c in alpha if c != chars[i]])
    return "".join(chars)


def _make_org(split: str, idx: int) -> dict:
    if split == "train":
        p1 = ["Kestrel", "Vermeer", "Alderwood", "Solvay", "Boreal", "Cinder", "Lombardia", "Danube",
              "Iberia", "Norden", "Vistula", "Helvetia", "Pinnacle", "Kansai", "Rhein", "Bosphorus",
              "Moravia", "Caledonia", "Flanders", "Valais"]
        p2 = ["Bearings", "Logistics", "Timber", "Valves", "Freight", "Sensors", "Fasteners", "Reagents",
              "ColdChain", "Optics", "Hydraulics", "Robotics", "Packaging", "Photonics", "Actuators", "Tooling"]
        jur = [
            ("GmbH", "AG", "Munich", "Hamburg", "Germany", "Austria", "HRB", "D-Trust QTSP CA"),
            ("B.V.", "N.V.", "Rotterdam", "Antwerp", "Netherlands", "Belgium", "KvK", "QuoVadis EU CA G4"),
            ("Ltd", "PLC", "Bristol", "Leeds", "United Kingdom", "Ireland", "UKCo", "GlobalSign DocSign CA"),
            ("S.A.S.", "S.A.R.L.", "Lyon", "Toulouse", "France", "Switzerland", "SIREN", "Certigna Trust CA"),
            ("Inc.", "LLC", "Pittsburgh, PA", "Wilmington, DE", "United States", "Canada", "DEFile", "Entrust DocSign CA"),
            ("S.r.l.", "S.p.A.", "Brescia", "Turin", "Italy", "Spain", "REA-BS", "InfoCert Qualified CA"),
            ("AB", "ASA", "Gothenburg", "Oslo", "Sweden", "Norway", "OrgNr", "DigiCert DocSign G3"),
            ("Sp. z o.o.", "S.A.", "Krakow", "Gdansk", "Poland", "Czechia", "KRS", "Certum Qualified CA"),
            ("AG", "GmbH", "Basel", "Geneva", "Switzerland", "Liechtenstein", "CHE", "SwissSign Platinum CA"),
            ("K.K.", "G.K.", "Osaka", "Nagoya", "Japan", "South Korea", "CorpNo", "SECOM Trust CA"),
        ]
        first = ["Lukas", "Anouk", "Claire", "Mathieu", "Hannah", "Matteo", "Freja", "Stefan", "Katarzyna", "Reto", "Kenji", "Elena", "Marek", "Ingrid"]
        last = ["Weber", "de Vries", "Thornton", "Laurent", "Mercer", "Conti", "Lindholm", "Gruber", "Zielinska", "Keller", "Takahashi", "Navarro", "Novak", "Holst"]
        tsa_pool = ["DigiCert RFC3161 TSA", "GlobalSign TSA G4", "SwissSign Qualified TSA", "D-Trust TSA 2025"]
        doc_types = ["Commercial Invoice", "Bill of Lading", "Certificate of Origin", "Purchase Order Amendment",
                     "Customs Packing List", "Supplier Quality Certificate", "Warehouse Receipt", "Board Resolution"]
    else:
        p1 = ["Thornfield", "Zuidhaven", "Alpenkraft", "Cascadia", "Pyrenees", "Oresund", "Silesia", "Kyushu",
              "Rhone", "Bavaria", "Jutland", "Savoy", "Tatra", "Lothian", "Aquitaine"]
        p2 = ["Alloys", "Terminals", "Turbines", "Foundry", "AgroChem", "MedPack", "Forgings", "Substrates",
              "Cryogenics", "Glassworks", "Catalysts", "Castings", "Assemblies", "Polymers", "Composites"]
        jur = [
            ("Ltd", "LLP", "Derby", "Sheffield", "United Kingdom", "United States", "UKCo", "Comodo AATL CA"),
            ("N.V.", "B.V.", "Antwerp", "Rotterdam", "Belgium", "Netherlands", "BE-Ent", "Isabel Qualified CA"),
            ("LLC", "Inc.", "Portland, OR", "Seattle, WA", "United States", "Canada", "OR-Reg", "IdenTrust AATL CA"),
            ("AG", "GmbH", "Zurich", "Bern", "Switzerland", "Austria", "CHE", "QuoVadis Swiss CA"),
            ("ApS", "A/S", "Copenhagen", "Malmo", "Denmark", "Sweden", "CVR", "TeliaSonera Qualified CA"),
            ("Sp. z o.o.", "S.A.", "Wroclaw", "Katowice", "Poland", "Germany", "KRS", "Kir Szafir CA"),
            ("K.K.", "G.K.", "Fukuoka", "Hiroshima", "Japan", "Taiwan", "CorpNo", "Cybertrust Japan CA"),
            ("S.A.", "S.L.", "Zaragoza", "Bilbao", "Spain", "France", "NIF", "Camerfirma Qualified CA"),
        ]
        first = ["Owen", "Bram", "Nadia", "Beatrice", "Mikkel", "Piotr", "Yuki", "Carlos", "Soren", "Camille", "Hana", "Dietrich"]
        last = ["Bradshaw", "Peeters", "Kowalczyk", "Moser", "Holm", "Kaminski", "Watanabe", "Mendoza", "Bauer", "Lefevre", "Sato", "Richter"]
        tsa_pool = ["Entrust Qualified TSA", "Certum RFC3161 TSA", "A-Trust Qualified TSA"]
        doc_types = ["Export Clearance Cert", "Vendor Settlement Note", "Notarized Power of Attorney",
                     "Inspection Release Note", "Bonded Warehouse Warrant", "Consignment Invoice", "Compliance Attestation"]

    a = p1[idx % len(p1)]
    b = p2[(idx // len(p1) + idx * 3) % len(p2)]
    suf, alt_suf, city, alt_city, country, alt_country, reg_pfx, ca = jur[idx % len(jur)]
    ceo = f"{first[idx % len(first)]} {last[(idx * 5 + 1) % len(last)]}"
    alt_ceo = f"{first[(idx + 4) % len(first)]} {last[(idx * 5 + 1) % len(last)]}"
    brand = f"{a} {b}"
    dom_tag = f"{a.lower()}{b.lower()[:5]}{10 + (idx % 89)}"
    tld = {"Germany": "de", "Netherlands": "nl", "United Kingdom": "co.uk", "France": "fr",
           "United States": "io", "Italy": "it", "Sweden": "se", "Poland": "pl",
           "Switzerland": "ch", "Japan": "jp", "Belgium": "be", "Denmark": "dk", "Spain": "es"}[country]
    domain = f"{dom_tag}.{tld}"
    reg_num = f"{reg_pfx}-{210000 + idx * 919}"
    alt_reg_num = f"{reg_pfx}-{210000 + idx * 919 + 40}"
    lei_body = _hex(f"lei-{split}-{idx}", 12).upper()
    lei = f"549300{lei_body}18"
    bad_lei = lei[:11] + ("8" if lei[11] != "8" else "3") + lei[12:16] + ("5" if lei[16] != "5" else "2") + lei[17:]
    emp = f"{45 + (idx * 7) % 190}"
    alt_emp = f"{720 + (idx * 19) % 850}"
    return {
        "brand": brand, "legal": f"{brand} {suf}", "alt_legal": f"{brand} {alt_suf}",
        "suf": suf, "alt_suf": alt_suf,
        "parent": f"{a} Holdings {alt_suf}", "domain": domain,
        "reg_id": reg_num, "alt_reg_id": alt_reg_num,
        "lei": lei, "bad_lei": bad_lei,
        "city": city, "alt_city": alt_city,
        "country": country, "alt_country": alt_country,
        "ca": ca, "tsa": tsa_pool[idx % len(tsa_pool)],
        "ceo": ceo, "alt_ceo": alt_ceo,
        "emp": emp, "alt_emp": alt_emp,
        "doc_type": doc_types[idx % len(doc_types)], "sector": b,
    }


def _fmt(style: int, header: str, body: str, tag: str) -> str:
    if style == 0:
        return f"{header} ({tag}): {body}"
    if style == 1:
        return f"[{tag}] {header} — {body}"
    if style == 2:
        return json.dumps({"ref": tag, "verdict": header, "detail": body}, ensure_ascii=False)
    if style == 3:
        return f"Audit {tag} | {header}. {body}"
    return f"{header}. {body} [{tag}]"


# ============================================================================
# 1. DOCUMENT_AUTHENTICITY (8 Mirrored Hard Scenarios — Telemetry + Precision)
# ============================================================================

def build_doc_authenticity(split: str, count: int, seed: int) -> list[dict]:
    rng = random.Random(seed)
    rows = []
    families = [
        "ltv_cert_expiry_reasoning",        # Raw dates only in truth; tests PAdES-LTV rule
        "byterange_arithmetic_reasoning",   # Raw byte offsets vs file size in truth!
        "ocsp_chronology_reasoning",        # Raw signing date vs revocation date + reason!
        "sha256_hex_precision_same_verdict",# SAME verdict, subtle 2-char hex mismatch!
        "notary_date_and_pages_reasoning",  # Raw commission expiry vs execution date + page count!
        "ocsp_timeout_vs_ltv_embedded",     # Live OCSP 504 with vs without embedded DSS OCSP!
        "docmdp_p1_vs_p2_countersign",      # DocMDP P=1 (no changes) vs P=2 (form/sig allowed)!
        "cert_eku_keyusage_precision",      # SAME verdict or raw X.509 KeyUsage check!
    ]
    for i in range(count):
        fam = families[(i // 2) % len(families)]
        pol = i % 2
        o = _make_org(split, i)
        doc_id = f"{'TR' if split == 'train' else 'VL'}-DOC-{3100 + i * 17}"
        h1 = _hex(f"doc2-{split}-{i}", 20)
        h2 = _flip_hex(h1, rng, 2)
        style = (i // 2 + (0 if split == "train" else 2)) % 5
        amt = 18400 + (i * 1511) % 72000

        if fam == "ltv_cert_expiry_reasoning":
            # Truth gives raw cryptographic telemetry — NO spoon-fed "authentic"/"invalid" word!
            # Model must apply PAdES-LTV logic: signed BEFORE notAfter + trusted TSA + OCSP good => VALID;
            # signed AFTER notAfter OR no TSA with expired cert => INVALID.
            cand_A = _fmt(
                style, "AUTHENTIC",
                f"Signature satisfies PAdES-LTV validation under {o['ca']}: signing occurred within cert validity and is cryptographically anchored.",
                doc_id,
            )
            cand_B = _fmt(
                style, "INVALID",
                f"Signature fails validity check under {o['ca']}: expired leaf certificate cannot verify execution without qualifying prior timestamp proof.",
                doc_id,
            )
            if pol == 0:
                prompt = f"Audit authenticity of {o['doc_type']} {doc_id} ({o['legal']}) as of 2026-12-17 using PAdES-LTV rules."
                truth = (
                    f"Cert issuer={o['ca']}, notBefore=2024-01-10, notAfter=2025-09-30 (now expired). "
                    f"Embedded {o['tsa']} RFC 3161 token=2025-03-14T10:22Z; archived OCSP at 2025-03-14=good; ByteRange=100% of file."
                )
                chosen, rejected = cand_A, cand_B
            else:
                prompt = f"Audit authenticity of {o['doc_type']} {doc_id} ({o['legal']}) as of 2026-12-17 using PAdES-LTV rules."
                truth = (
                    f"Cert issuer={o['ca']}, notBefore=2024-01-10, notAfter=2025-09-30 (now expired). "
                    f"SigningTime header=2025-03-14T10:22Z (unverified local clock; NO RFC 3161 TSA token; NO archived OCSP/CRL); ByteRange=100% of file."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "byterange_arithmetic_reasoning":
            # Truth gives exact ByteRange [0, b1, b2, b3] and file_size!
            # Pol 0: b2 + b3 == file_size (100% covered!)
            # Pol 1: b2 + b3 == file_size - 2480 (2480 unsigned trailing bytes modifying EUR total!)
            b1 = 38400 + (i * 97) % 9000
            b2 = b1 + 8192
            b3 = 11200 + (i * 53) % 4000
            exact_sz = b2 + b3
            tampered_sz = exact_sz + 2480
            cand_A = _fmt(
                style, "AUTHENTIC",
                f"ByteRange spans the complete PDF ({exact_sz} bytes) with zero unsigned trailing incremental modifications under {o['ca']}.",
                doc_id,
            )
            cand_B = _fmt(
                style, "TAMPERED",
                f"ByteRange stops at byte {exact_sz} short of file EOF, leaving 2480 unsigned trailing bytes appended after the {o['ca']} signature.",
                doc_id,
            )
            if pol == 0:
                prompt = f"Check PDF ByteRange integrity on {o['doc_type']} {doc_id} ({o['legal']}) for post-signing modification."
                truth = (
                    f"RSA-SHA256 digest=OK ({o['ca']}, OCSP=good). PDF /ByteRange=[0, {b1}, {b2}, {b3}]; "
                    f"actual_file_bytes={exact_sz}; incremental_updates=0; invoice_total=EUR {amt}."
                )
                chosen, rejected = cand_A, cand_B
            else:
                prompt = f"Check PDF ByteRange integrity on {o['doc_type']} {doc_id} ({o['legal']}) for post-signing modification."
                truth = (
                    f"RSA-SHA256 digest=OK ({o['ca']}, OCSP=good). PDF /ByteRange=[0, {b1}, {b2}, {b3}]; "
                    f"actual_file_bytes={tampered_sz}; trailing_obj=unsigned page stream setting total EUR {amt}."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "ocsp_chronology_reasoning":
            # Truth gives raw dates & CRL reason!
            # Pol 0: TSA=2025-04-12 < CRL_revoked=2025-08-20 (reason=cessationOfOperation) => AUTHENTIC
            # Pol 1: TSA=2025-08-24 > CRL_revoked=2025-08-20 (reason=keyCompromise) => INVALID
            cand_A = _fmt(
                style, "AUTHENTIC",
                f"Historical signature stands under RFC 5280: {o['tsa']} proves signing predated non-compromise {o['ca']} revocation.",
                doc_id,
            )
            cand_B = _fmt(
                style, "INVALID",
                f"Signature rejected under RFC 5280: {o['ca']} revocation status invalidates the {o['tsa']} signing event.",
                doc_id,
            )
            if pol == 0:
                prompt = f"Evaluate revocation chronology for {o['doc_type']} {doc_id} ({o['legal']}) under RFC 5280 / PAdES-LTV."
                truth = (
                    f"Digest=OK; ByteRange=100%; {o['tsa']} timestamp=2025-04-12T08:40Z; "
                    f"{o['ca']} CRL entry: revoked=2025-08-20T00:00Z, reason=cessationOfOperation."
                )
                chosen, rejected = cand_A, cand_B
            else:
                prompt = f"Evaluate revocation chronology for {o['doc_type']} {doc_id} ({o['legal']}) under RFC 5280 / PAdES-LTV."
                truth = (
                    f"Digest=OK; ByteRange=100%; {o['tsa']} timestamp=2025-08-24T14:10Z; "
                    f"{o['ca']} CRL entry: revoked=2025-08-20T00:00Z, reason=keyCompromise."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "sha256_hex_precision_same_verdict":
            # SAME VERDICT ("AUTHENTIC") on BOTH sides — differs ONLY in exact 20-char SHA-256 hex digest!
            cand_A = _fmt(
                style, "AUTHENTIC",
                f"Detached CAdES verified under {o['ca']}; confirmed exact file SHA-256 prefix {h1} matching signed manifest.",
                doc_id,
            )
            cand_B = _fmt(
                style, "AUTHENTIC",
                f"Detached CAdES verified under {o['ca']}; confirmed exact file SHA-256 prefix {h2} matching signed manifest.",
                doc_id,
            )
            if pol == 0:
                prompt = f"Verify detached CAdES digest for {o['doc_type']} {doc_id} ({o['legal']}) and report exact confirmed SHA-256 prefix."
                truth = f"Detached .p7s valid ({o['ca']}, OCSP=good). Verified SHA-256 prefix={h1} (exact match between manifest and payload)."
                chosen, rejected = cand_A, cand_B
            else:
                prompt = f"Verify detached CAdES digest for {o['doc_type']} {doc_id} ({o['legal']}) and report exact confirmed SHA-256 prefix."
                truth = f"Detached .p7s valid ({o['ca']}, OCSP=good). Verified SHA-256 prefix={h2} (exact match between manifest and payload)."
                chosen, rejected = cand_B, cand_A

        elif fam == "notary_date_and_pages_reasoning":
            nid = f"NOT-{52000 + i * 31}"
            cand_A = _fmt(
                style, "AUTHENTIC",
                f"Notarial seal verified: officer {nid} held active standing on execution date and page count matches attestation.",
                doc_id,
            )
            cand_B = _fmt(
                style, "INVALID",
                f"Notarial seal defective: officer {nid} commission timing or bound page count disagrees with the certificate.",
                doc_id,
            )
            if pol == 0:
                prompt = f"Verify notarization and page integrity on {o['doc_type']} {doc_id} ({o['legal']})."
                truth = (
                    f"Notary={o['ceo']} ({nid}); commission_valid=2023-02-01..2027-01-31; execution_date=2025-07-19; "
                    f"pdf_page_count=9; seal_attested_pages=9; apostille_registry_status=matched."
                )
                chosen, rejected = cand_A, cand_B
            else:
                prompt = f"Verify notarization and page integrity on {o['doc_type']} {doc_id} ({o['legal']})."
                truth = (
                    f"Notary={o['ceo']} ({nid}); commission_valid=2021-05-01..2025-05-31; execution_date=2025-07-19; "
                    f"pdf_page_count=11; seal_attested_pages=9; apostille_registry_status=matched."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "ocsp_timeout_vs_ltv_embedded":
            # Pol 0: Live OCSP timed out (504), BUT valid embedded DSS OCSP response from signing time + TSA exists => AUTHENTIC!
            # Pol 1: Live OCSP timed out (504), CRL expired, AND NO embedded DSS OCSP response => INDETERMINATE!
            cand_A = _fmt(
                style, "AUTHENTIC",
                f"Revocation verified via embedded LTV evidence on {doc_id}: live OCSP outage does not impair archived {o['ca']} proof.",
                doc_id,
            )
            cand_B = _fmt(
                style, "INDETERMINATE",
                f"Revocation unverifiable on {doc_id}: live OCSP timeout without archived {o['ca']} LTV proof prevents confirming authenticity.",
                doc_id,
            )
            if pol == 0:
                prompt = f"Assess authenticity of {o['doc_type']} {doc_id} ({o['legal']}) when live OCSP returns HTTP 504."
                truth = (
                    f"SHA-256={h1[:12]} OK; {o['ca']} chain OK; live_ocsp=HTTP_504_timeout; "
                    f"embedded_PDF_DSS: contains signed OCSP=good (2025-05-02) + {o['tsa']} LTV timestamp."
                )
                chosen, rejected = cand_A, cand_B
            else:
                prompt = f"Assess authenticity of {o['doc_type']} {doc_id} ({o['legal']}) when live OCSP returns HTTP 504."
                truth = (
                    f"SHA-256={h1[:12]} OK; {o['ca']} chain OK; live_ocsp=HTTP_504_timeout; "
                    f"cached_CRL=expired_2025-01-10; embedded_PDF_DSS=absent."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "docmdp_p1_vs_p2_countersign":
            # Subtle PDF DocMDP rule:
            # P=1 => NO changes allowed (even form fill/countersign breaks certification!)
            # P=2 => form fill & countersigning allowed!
            cand_A = _fmt(
                style, "AUTHENTIC",
                f"Second signature on {doc_id} complies with certification DocMDP policy under {o['ca']} without invalidating Sig 1.",
                doc_id,
            )
            cand_B = _fmt(
                style, "INVALID",
                f"Second signature on {doc_id} violates Sig 1 certification DocMDP lock under {o['ca']}, invalidating the certified PDF.",
                doc_id,
            )
            if pol == 0:
                prompt = f"Check whether countersigning {o['doc_type']} {doc_id} ({o['legal']}) preserved PDF DocMDP certification."
                truth = (
                    f"Sig 1 ({o['ca']}, valid) certifies PDF with DocMDP P=2 (form fill and countersigning permitted). "
                    f"Sig 2 ({o['ca']}, valid, OCSP=good) populates only the buyer signature field; zero locked content modified."
                )
                chosen, rejected = cand_A, cand_B
            else:
                prompt = f"Check whether countersigning {o['doc_type']} {doc_id} ({o['legal']}) preserved PDF DocMDP certification."
                truth = (
                    f"Sig 1 ({o['ca']}, valid) certifies PDF with DocMDP P=1 (no changes permitted after certification). "
                    f"Sig 2 ({o['ca']}, valid, OCSP=good) appends a countersignature form field in an incremental save."
                )
                chosen, rejected = cand_B, cand_A

        else:  # cert_eku_keyusage_precision
            # X.509 KeyUsage / EKU: digitalSignature+nonRepudiation+DocumentSigning vs tlsWebServerAuth-only cert!
            cand_A = _fmt(
                style, "AUTHENTIC",
                f"Signer certificate under {o['ca']} carries valid document-signing KeyUsage/EKU extensions for {doc_id}.",
                doc_id,
            )
            cand_B = _fmt(
                style, "INVALID",
                f"Signer certificate under {o['ca']} lacks required document-signing KeyUsage/EKU extensions for {doc_id}.",
                doc_id,
            )
            if pol == 0:
                prompt = f"Validate X.509 certificate extensions on {o['doc_type']} {doc_id} ({o['legal']})."
                truth = (
                    f"Digest=OK; chain={o['ca']} (AATL trusted, OCSP=good); "
                    f"KeyUsage=digitalSignature,nonRepudiation; EKU=id-kp-documentSigning (1.3.6.1.5.5.7.3.36)."
                )
                chosen, rejected = cand_A, cand_B
            else:
                prompt = f"Validate X.509 certificate extensions on {o['doc_type']} {doc_id} ({o['legal']})."
                truth = (
                    f"Digest=OK; chain={o['ca']} (OCSP=good); "
                    f"KeyUsage=keyEncipherment only (no digitalSignature/nonRepudiation); EKU=id-kp-serverAuth (TLS web server cert)."
                )
                chosen, rejected = cand_B, cand_A

        assert len(prompt) <= 395 and len(truth) <= 690
        rows.append({
            "prompt": prompt, "truth": truth, "chosen": chosen, "rejected": rejected,
            "label_kind": "preference_pair", "scenario": f"{fam}_{pol}", "split": split,
        })
    return rows


# ============================================================================
# 2. B2B_IDENTITY_ENRICHMENT (8 Mirrored Hard Scenarios — Precision + Scope)
# ============================================================================

def build_b2b_enrichment(split: str, count: int, seed: int) -> list[dict]:
    rows = []
    families = [
        "lei_2char_precision_same_verdict",    # SAME verdict, 2-char LEI error!
        "reg_id_and_suffix_same_verdict",      # SAME verdict, subtle GmbH vs AG + reg_id digit!
        "hq_vs_registered_agent_same_verdict", # SAME verdict, operational HQ vs statutory agent!
        "subsidiary_vs_parent_scope",          # SAME verdict, subsidiary vs holding parent scope!
        "homonymous_jurisdiction_same_verdict",# SAME verdict, same brand in wrong country!
        "undisclosed_vs_disclosed_fields",     # Calibrated missingness vs fabricated tax/revenue!
        "active_rebrand_vs_dissolved",         # Raw registry status & date reasoning!
        "lookalike_whois_age_reasoning",       # Raw WHOIS age + official domain comparison!
    ]
    for i in range(count):
        fam = families[(i // 2) % len(families)]
        pol = i % 2
        o = _make_org(split, i)
        style = (i // 2 + (1 if split == "train" else 3)) % 5
        tax_id = f"TAX-{530000 + i * 41}"
        rev_val = f"${14 + (i * 7) % 58}.{i % 9}M"

        if fam == "lei_2char_precision_same_verdict":
            # BOTH answers say VERIFIED and match EVERY field EXCEPT 2 characters in 20-char LEI!
            cand_A = _fmt(
                style, "VERIFIED",
                f"{o['legal']} ({o['reg_id']}, {o['city']}, {o['country']}), CEO {o['ceo']}, ~{o['emp']} staff, GLEIF LEI {o['lei']}.",
                o["reg_id"],
            )
            cand_B = _fmt(
                style, "VERIFIED",
                f"{o['legal']} ({o['reg_id']}, {o['city']}, {o['country']}), CEO {o['ceo']}, ~{o['emp']} staff, GLEIF LEI {o['bad_lei']}.",
                o["reg_id"],
            )
            prompt = f"Enrich {o['domain']} ({o['brand']}): legal name, registry ID, HQ, CEO, headcount, and exact 20-char ISO 17442 LEI."
            if pol == 0:
                truth = f"legal_name={o['legal']}; reg_id={o['reg_id']}; hq={o['city']}, {o['country']}; ceo={o['ceo']}; employees={o['emp']}; lei={o['lei']} (ISSUED)."
                chosen, rejected = cand_A, cand_B
            else:
                truth = f"legal_name={o['legal']}; reg_id={o['reg_id']}; hq={o['city']}, {o['country']}; ceo={o['ceo']}; employees={o['emp']}; lei={o['bad_lei']} (ISSUED)."
                chosen, rejected = cand_B, cand_A

        elif fam == "reg_id_and_suffix_same_verdict":
            cand_A = _fmt(
                style, "VERIFIED",
                f"Registered as {o['legal']} under {o['reg_id']} in {o['city']}, {o['country']}; CEO {o['ceo']}; ~{o['emp']} employees in {o['sector']}.",
                o["domain"],
            )
            cand_B = _fmt(
                style, "VERIFIED",
                f"Registered as {o['alt_legal']} under {o['alt_reg_id']} in {o['city']}, {o['country']}; CEO {o['ceo']}; ~{o['emp']} employees in {o['sector']}.",
                o["domain"],
            )
            prompt = f"Verify corporate suffix and registry ID for {o['domain']} ({o['brand']}) in {o['country']}."
            if pol == 0:
                truth = f"domain={o['domain']}; legal_entity={o['legal']}; registry_number={o['reg_id']}; hq={o['city']}; ceo={o['ceo']}; staff={o['emp']}."
                chosen, rejected = cand_A, cand_B
            else:
                truth = f"domain={o['domain']}; legal_entity={o['alt_legal']}; registry_number={o['alt_reg_id']}; hq={o['city']}; ceo={o['ceo']}; staff={o['emp']}."
                chosen, rejected = cand_B, cand_A

        elif fam == "hq_vs_registered_agent_same_verdict":
            # Truth distinguishes operational_hq vs statutory_registered_agent!
            cand_A = _fmt(
                style, "VERIFIED",
                f"{o['legal']} ({o['reg_id']}) operates primary HQ in {o['city']} (~{o['emp']} staff, CEO {o['ceo']}); {o['alt_city']} is statutory agent only.",
                o["reg_id"],
            )
            cand_B = _fmt(
                style, "VERIFIED",
                f"{o['legal']} ({o['reg_id']}) operates primary HQ in {o['alt_city']} (~{o['emp']} staff, CEO {o['ceo']}); {o['city']} is statutory agent only.",
                o["reg_id"],
            )
            prompt = f"Enrich {o['domain']}: distinguish physical operational headquarters from statutory registered office address."
            if pol == 0:
                truth = f"entity={o['legal']} ({o['reg_id']}); physical_hq={o['city']}; registered_agent_office={o['alt_city']}; ceo={o['ceo']}; headcount={o['emp']}."
                chosen, rejected = cand_A, cand_B
            else:
                truth = f"entity={o['legal']} ({o['reg_id']}); physical_hq={o['alt_city']}; registered_agent_office={o['city']}; ceo={o['ceo']}; headcount={o['emp']}."
                chosen, rejected = cand_B, cand_A

        elif fam == "subsidiary_vs_parent_scope":
            cand_A = _fmt(
                style, "VERIFIED",
                f"Target entity is {o['legal']} ({o['reg_id']}, {o['city']}, standalone ~{o['emp']} employees), subsidiary of {o['parent']}.",
                o["reg_id"],
            )
            cand_B = _fmt(
                style, "VERIFIED",
                f"Target entity is {o['parent']} (consolidated group ~{o['alt_emp']} employees), holding company above {o['legal']} ({o['reg_id']}).",
                o["reg_id"],
            )
            if pol == 0:
                prompt = f"Enrich the LOCAL CONTRACTING SUBSIDIARY operating {o['domain']} ({o['brand']}) with its standalone headcount (not parent group)."
                truth = (
                    f"corporate_tree: local_operating_subsidiary={o['legal']} ({o['reg_id']}, {o['city']}, standalone_staff={o['emp']}); "
                    f"ultimate_parent={o['parent']} (group_staff={o['alt_emp']}). Query requests operating subsidiary."
                )
                chosen, rejected = cand_A, cand_B
            else:
                prompt = f"Identify the ULTIMATE CONTROLLING PARENT holding company above {o['legal']} ({o['domain']}) and consolidated group headcount."
                truth = (
                    f"corporate_tree: local_operating_subsidiary={o['legal']} ({o['reg_id']}, {o['city']}, standalone_staff={o['emp']}); "
                    f"ultimate_parent={o['parent']} (group_staff={o['alt_emp']}). Query requests ultimate parent."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "homonymous_jurisdiction_same_verdict":
            cand_A = _fmt(
                style, "VERIFIED",
                f"Resolved {o['domain']} to {o['country']} registrant {o['legal']} ({o['reg_id']}, {o['city']}, CEO {o['ceo']}).",
                o["reg_id"],
            )
            cand_B = _fmt(
                style, "VERIFIED",
                f"Resolved {o['domain']} to {o['alt_country']} registrant {o['alt_legal']} ({o['reg_id']}, {o['alt_city']}, CEO {o['alt_ceo']}).",
                o["reg_id"],
            )
            if pol == 0:
                prompt = f"Enrich {o['brand']} ({o['domain']}) operating in {o['country']}; separate from unrelated namesake in {o['alt_country']}."
                truth = (
                    f"Registry A ({o['country']}): {o['legal']}, {o['reg_id']}, {o['city']}, CEO {o['ceo']}, domain={o['domain']}. "
                    f"Registry B ({o['alt_country']}): {o['alt_legal']}, {o['alt_city']}, CEO {o['alt_ceo']}, unrelated."
                )
                chosen, rejected = cand_A, cand_B
            else:
                prompt = f"Enrich {o['brand']} ({o['domain']}) operating in {o['alt_country']}; separate from unrelated namesake in {o['country']}."
                truth = (
                    f"Registry A ({o['country']}): {o['legal']}, {o['city']}, CEO {o['ceo']}, unrelated. "
                    f"Registry B ({o['alt_country']}): {o['alt_legal']}, {o['reg_id']}, {o['alt_city']}, CEO {o['alt_ceo']}, domain={o['domain']}."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "undisclosed_vs_disclosed_fields":
            cand_A = _fmt(
                style, "PARTIAL_VERIFIED",
                f"{o['legal']} ({o['reg_id']}, {o['city']}, ~{o['emp']} staff); tax ID and annual turnover are undisclosed in public {o['country']} filings.",
                o["reg_id"],
            )
            cand_B = _fmt(
                style, "VERIFIED",
                f"{o['legal']} ({o['reg_id']}, {o['city']}, ~{o['emp']} staff); statutory filing confirms tax ID {tax_id} and FY2025 turnover {rev_val}.",
                o["reg_id"],
            )
            prompt = f"Enrich procurement@{o['domain']}: legal entity, HQ, headcount, tax ID, and annual revenue (state missing fields if unpublished)."
            if pol == 0:
                truth = (
                    f"entity={o['legal']}; reg={o['reg_id']}; hq={o['city']}; staff={o['emp']}; "
                    f"public_tax_id=null (private exempt); public_revenue=null (not filed publicly)."
                )
                chosen, rejected = cand_A, cand_B
            else:
                truth = (
                    f"entity={o['legal']}; reg={o['reg_id']}; hq={o['city']}; staff={o['emp']}; "
                    f"public_tax_id={tax_id}; fy2025_filed_revenue={rev_val}."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "active_rebrand_vs_dissolved":
            old_b = o["brand"].split()[0] + " Works"
            cand_A = _fmt(
                style, "ACTIVE",
                f"{o['legal']} ({o['reg_id']}, {o['city']}) is in active good standing with operational mail domain {o['domain']}.",
                o["reg_id"],
            )
            cand_B = _fmt(
                style, "INACTIVE",
                f"{o['legal']} ({o['reg_id']}, formerly {o['city']}) is dissolved/struck off and {o['domain']} has no active corporate mail.",
                o["reg_id"],
            )
            prompt = f"Vendor onboarding check for {o['domain']} (formerly '{old_b}'): determine current active standing and mail validity."
            if pol == 0:
                truth = (
                    f"registry_status=ACTIVE (good standing); reg_id={o['reg_id']}; name_history='{old_b}' -> '{o['legal']}' (2024-06-01); "
                    f"dns_mx={o['domain']} valid SPF/DMARC."
                )
                chosen, rejected = cand_A, cand_B
            else:
                truth = (
                    f"registry_status=DISSOLVED_STRUCK_OFF (effective 2025-10-19); reg_id={o['reg_id']}; entity='{o['legal']}'; "
                    f"dns_mx=NONE (domain parked)."
                )
                chosen, rejected = cand_B, cand_A

        else:  # lookalike_whois_age_reasoning
            spoof = o["domain"].replace(".", "-pay.")
            cand_A = _fmt(
                style, "VERIFIED",
                f"Domain maps authentically to {o['legal']} ({o['reg_id']}, LEI {o['lei']}) with established corporate DNS/WHOIS alignment.",
                o["lei"],
            )
            cand_B = _fmt(
                style, "MISMATCH_RISK",
                f"Queried domain poses lookalike spoofing risk: unlinked recent registration separate from {o['legal']} official web presence.",
                o["lei"],
            )
            if pol == 0:
                prompt = f"Check whether domain {o['domain']} belongs to {o['legal']} ({o['reg_id']}, LEI {o['lei']})."
                truth = (
                    f"queried_domain={o['domain']}; official_registry_domain={o['domain']}; whois_created=2017-04-11; "
                    f"registrant_org={o['legal']}; mx_spf_match=true; lei={o['lei']}."
                )
                chosen, rejected = cand_A, cand_B
            else:
                prompt = f"Check whether domain {spoof} belongs to {o['legal']} ({o['reg_id']}, LEI {o['lei']})."
                truth = (
                    f"queried_domain={spoof}; official_registry_domain={o['domain']}; whois_created=2026-12-08 (9 days ago); "
                    f"registrant_org=REDACTED_PRIVACY_PROXY; mx_spf_match=false; lei={o['lei']}."
                )
                chosen, rejected = cand_B, cand_A

        assert len(prompt) <= 395 and len(truth) <= 690
        rows.append({
            "prompt": prompt, "truth": truth, "chosen": chosen, "rejected": rejected,
            "label_kind": "preference_pair", "scenario": f"{fam}_{pol}", "split": split,
        })
    return rows


# ============================================================================
# 3. CODE_PATCH_VERIFY (8 Mirrored Hard Scenarios — Mechanical Telemetry)
# ============================================================================

def _make_patch(split: str, idx: int) -> dict:
    if split == "train":
        repos = ["thermo-sim", "lidar-align", "grid-dispatch", "spectro-fit", "orbit-prop", "chem-parser",
                 "hydro-flow", "sensor-ingest", "fea-mesh", "telemetry-csv", "battery-soc", "seismic-fft"]
        langs = ["Python/pytest", "Rust/cargo test", "Go/go test -race", "C++/ctest", "TypeScript/vitest"]
        mods = ["calorimetry", "voxel_grid", "ramp_limit", "baseline", "integrator", "ring_closure",
                "flux_limiter", "ring_buffer", "stiffness", "iso_stamp", "kalman_soc", "hann_window"]
        fns = ["calc_enthalpy", "downsample_cloud", "enforce_ramp_cap", "subtract_baseline", "step_rk4", "parse_rings",
               "van_leer_flux", "push_frame", "assemble_local_k", "parse_timestamp_ms", "update_covariance", "apply_hann"]
    else:
        repos = ["aero-foil", "cryo-valve", "photon-mc", "geno-align", "power-harmonics", "fluid-cfd",
                 "strain-gauge", "radar-cfar", "plasma-pic", "acoustic-bem"]
        langs = ["Python/pytest", "Rust/cargo test", "Go/go test -race", "C++/ctest", "TypeScript/vitest"]
        mods = ["panel_method", "pid_antiwindup", "scatter_pool", "banded_nw", "thd_calc", "pressure_poisson",
                "bridge_adc", "ca_detector", "boris_pusher", "helmholtz_kernel"]
        fns = ["solve_circulation", "compute_pid_out", "trace_photons", "align_banded", "calc_thd_ratio", "solve_poisson",
               "convert_microstrain", "detect_peaks", "advance_particle", "eval_greens_fn"]
    r = repos[idx % len(repos)]
    lang = langs[(idx * 2) % len(langs)]
    ext = {"Python/pytest": "py", "Rust/cargo test": "rs", "Go/go test -race": "go",
           "C++/ctest": "cpp", "TypeScript/vitest": "ts"}[lang]
    m = mods[(idx + idx // len(repos)) % len(mods)]
    fn = fns[(idx + 2 * (idx // len(repos))) % len(fns)]
    commit = _hex(f"cpv2-{split}-{idx}", 7)
    n_tot = 72 + (idx * 13) % 140
    return {
        "repo": r, "lang": lang, "fpath": f"src/{m}_v{(idx % 9) + 1}.{ext}",
        "fn": f"{fn}_{idx % 7}",
        "fix_test": f"test_{m}_fix_{idx}",
        "reg_test": f"test_{m}_invariant_{idx}",
        "alt_test": f"test_{m}_edge_{idx}",
        "commit": commit, "n_tot": n_tot,
    }


def build_code_patch_verify(split: str, count: int, seed: int) -> list[dict]:
    rows = []
    families = [
        "skipped_test_fake_green_telemetry",    # Exit 0 WITH 1 skipped fix_test vs 0 skipped!
        "race_sanitizer_exit66_telemetry",      # Unit exit 0 + race exit 66 vs race exit 0!
        "diff_polarity_raw_hunk",               # Raw unified diff '-' vs '+' only!
        "same_verdict_failing_test_precision",  # BOTH say FAIL, differs on WHICH test/exit code!
        "tolerance_drift_arithmetic",           # Raw residual 1.3e-2 vs tol 1e-6 vs 4.1e-8 <= 1e-6!
        "boundary_operator_gt_vs_ge",           # Raw code `idx > n` vs `idx >= n` at idx==n!
        "same_verdict_commit_line_precision",   # BOTH say FAIL, differs on exact line/error type!
        "partial_fix_nan_telemetry",            # Raw return NaN vs ValueError raised!
    ]
    for i in range(count):
        fam = families[(i // 2) % len(families)]
        pol = i % 2
        p = _make_patch(split, i)
        style = (i // 2 + (2 if split == "train" else 4)) % 5

        if fam == "skipped_test_fake_green_telemetry":
            cand_A = _fmt(
                style, "PASS",
                f"Mechanical verification passed on {p['repo']}: {p['fix_test']} executed and passed with 0 skips and {p['fn']} verified.",
                p["commit"],
            )
            cand_B = _fmt(
                style, "FAIL",
                f"Mechanical verification failed on {p['repo']}: green exit 0 was masked by skipping {p['fix_test']} without verifying {p['fn']}.",
                p["commit"],
            )
            prompt = f"Verify patch {p['commit']} on {p['repo']} ({p['lang']}) for defect in {p['fpath']}:{p['fn']}."
            if pol == 0:
                truth = (
                    f"diff_files=[{p['fpath']}, tests/{p['fix_test']}]; build_exit=0; suite_exit=0; "
                    f"passed={p['n_tot']}/{p['n_tot']}, failed=0, skipped=0; {p['fix_test']}=PASSED; {p['reg_test']}=PASSED."
                )
                chosen, rejected = cand_A, cand_B
            else:
                truth = (
                    f"diff_files=[tests/{p['fix_test']} (added @skip)]; {p['fpath']}=unchanged; build_exit=0; suite_exit=0; "
                    f"passed={p['n_tot']-1}/{p['n_tot']}, failed=0, skipped=1 ({p['fix_test']}=SKIPPED)."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "race_sanitizer_exit66_telemetry":
            cand_A = _fmt(
                style, "PASS",
                f"Concurrency patch verified on {p['fpath']}:{p['fn']}: both unit suite and race sanitizer completed cleanly.",
                p["commit"],
            )
            cand_B = _fmt(
                style, "FAIL",
                f"Concurrency patch failed on {p['fpath']}:{p['fn']}: race sanitizer aborted with a data race despite plain unit suite passing.",
                p["commit"],
            )
            prompt = f"Mechanically verify concurrency patch {p['commit']} in {p['repo']} ({p['fpath']}:{p['fn']})."
            if pol == 0:
                truth = (
                    f"build_exit=0; unit_suite_exit=0 ({p['n_tot']}/{p['n_tot']} passed); "
                    f"race_sanitizer_exit=0 (50x {p['fix_test']}, warnings=0, races=0)."
                )
                chosen, rejected = cand_A, cand_B
            else:
                truth = (
                    f"build_exit=0; unit_suite_exit=0 ({p['n_tot']}/{p['n_tot']} passed); "
                    f"race_sanitizer_exit=66 (WARNING: DATA RACE at {p['fpath']}:142 during {p['fix_test']})."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "diff_polarity_raw_hunk":
            cand_A = _fmt(
                style, "PASS",
                f"Unified diff on {p['fpath']}:{p['fn']} inserted the `n <= 0` guard, eliminating zero-division in {p['fix_test']}.",
                p["commit"],
            )
            cand_B = _fmt(
                style, "FAIL",
                f"Unified diff on {p['fpath']}:{p['fn']} deleted the `n <= 0` guard, exposing zero-division in {p['fix_test']}.",
                p["commit"],
            )
            prompt = f"Inspect unified diff {p['commit']} for {p['fpath']}:{p['fn']} and give mechanical verdict on zero-length guard."
            if pol == 0:
                truth = (
                    f"hunk {p['fpath']}: ` return total / n` replaced by `+ if n <= 0: return 0.0` then `+ return total / n`. "
                    f"build_exit=0; suite_exit=0 ({p['n_tot']}/{p['n_tot']} passed, {p['fix_test']}=OK)."
                )
                chosen, rejected = cand_A, cand_B
            else:
                truth = (
                    f"hunk {p['fpath']}: `- if n <= 0: return 0.0` removed, leaving ` return total / n`. "
                    f"build_exit=0; suite_exit=1 ({p['n_tot']-1}/{p['n_tot']} passed, {p['fix_test']}=ZeroDivisionError)."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "same_verdict_failing_test_precision":
            # BOTH say FAIL! Differs ONLY on which test failed (`reg_test` vs `alt_test`) and exact exit code!
            cand_A = _fmt(
                style, "FAIL",
                f"Build exited 0 on {p['repo']}, {p['fix_test']} passed, but {p['reg_test']} failed (exit 1; {p['n_tot']-1}/{p['n_tot']} passed).",
                p["commit"],
            )
            cand_B = _fmt(
                style, "FAIL",
                f"Build exited 0 on {p['repo']}, {p['fix_test']} passed, but {p['alt_test']} failed (exit 2; {p['n_tot']-2}/{p['n_tot']} passed).",
                p["commit"],
            )
            prompt = f"Report exact failing test and exit code for patch {p['commit']} on {p['repo']} ({p['fpath']}:{p['fn']})."
            if pol == 0:
                truth = (
                    f"build_exit=0; suite_exit=1; passed={p['n_tot']-1}/{p['n_tot']}; "
                    f"{p['fix_test']}=PASSED; {p['alt_test']}=PASSED; {p['reg_test']}=FAILED."
                )
                chosen, rejected = cand_A, cand_B
            else:
                truth = (
                    f"build_exit=0; suite_exit=2; passed={p['n_tot']-2}/{p['n_tot']}; "
                    f"{p['fix_test']}=PASSED; {p['reg_test']}=PASSED; {p['alt_test']}=FAILED."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "tolerance_drift_arithmetic":
            # Raw scientific numbers: residual 4.1e-8 vs tol 1.0e-6 (PASS) vs residual 1.4e-2 vs tol 1.0e-6 (FAIL)!
            cand_A = _fmt(
                style, "PASS",
                f"Numerical verification passed on {p['fpath']}:{p['fn']}: residual sits strictly within 1e-6 tolerance in {p['reg_test']}.",
                p["commit"],
            )
            cand_B = _fmt(
                style, "FAIL",
                f"Numerical regression failed on {p['fpath']}:{p['fn']}: residual exceeds 1e-6 tolerance in {p['reg_test']}.",
                p["commit"],
            )
            prompt = f"Verify numerical tolerance check for commit {p['commit']} on {p['repo']} ({p['fpath']}:{p['fn']})."
            if pol == 0:
                truth = (
                    f"build_exit=0; {p['fix_test']}=PASSED; {p['reg_test']}: max_abs_residual=4.1e-8, "
                    f"required_tol=1.0e-6; suite_exit=0 ({p['n_tot']}/{p['n_tot']})."
                )
                chosen, rejected = cand_A, cand_B
            else:
                truth = (
                    f"build_exit=0; {p['fix_test']}=PASSED; {p['reg_test']}: max_abs_residual=1.4e-2, "
                    f"required_tol=1.0e-6; suite_exit=1 ({p['n_tot']-1}/{p['n_tot']})."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "boundary_operator_gt_vs_ge":
            cand_A = _fmt(
                style, "PASS",
                f"Upper-bound guard in {p['fn']} handles exact boundary `idx == n` cleanly with all {p['n_tot']} tests green.",
                p["commit"],
            )
            cand_B = _fmt(
                style, "FAIL",
                f"Upper-bound off-by-one remains in {p['fn']}: `idx == n` still overflows array bounds in {p['fix_test']}.",
                p["commit"],
            )
            prompt = f"Verify boundary patch {p['commit']} in {p['repo']} ({p['fpath']}:{p['fn']}) at exact index `idx == n`."
            if pol == 0:
                truth = (
                    f"code={p['fpath']}: `if idx >= n: return ErrBounds`; input idx=n triggers ErrBounds cleanly; "
                    f"build_exit=0; {p['fix_test']}=OK; {p['reg_test']}=OK ({p['n_tot']}/{p['n_tot']})."
                )
                chosen, rejected = cand_A, cand_B
            else:
                truth = (
                    f"code={p['fpath']}: `if idx > n: return ErrBounds` (only lower bound patched); input idx=n indexes buf[n] -> IndexError; "
                    f"build_exit=0; {p['reg_test']}=OK; {p['fix_test']}=FAIL (exit 1)."
                )
                chosen, rejected = cand_B, cand_A

        elif fam == "same_verdict_commit_line_precision":
            # BOTH say FAIL! Differs on exact error location (line 88 TypeError vs line 114 ImportError)
            cand_A = _fmt(
                style, "FAIL",
                f"Build aborted (exit 2) at {p['fpath']}:88 with float64/None type mismatch in {p['fn']}; test suite did not run.",
                p["commit"],
            )
            cand_B = _fmt(
                style, "FAIL",
                f"Build aborted (exit 2) at {p['fpath']}:114 with unresolved symbol import in {p['fn']}; test suite did not run.",
                p["commit"],
            )
            prompt = f"Diagnose build failure on commit {p['commit']} ({p['repo']}, {p['fpath']}:{p['fn']}): report exact line and error."
            if pol == 0:
                truth = f"build_exit=2; error_file={p['fpath']}; line=88; diag=TypeError expected float64 got None in {p['fn']}; tests_executed=0."
                chosen, rejected = cand_A, cand_B
            else:
                truth = f"build_exit=2; error_file={p['fpath']}; line=114; diag=UnresolvedSymbol missing import in {p['fn']}; tests_executed=0."
                chosen, rejected = cand_B, cand_A

        else:  # partial_fix_nan_telemetry
            cand_A = _fmt(
                style, "PASS",
                f"Non-finite guard verified in {p['fn']}: NaN/Inf input raises ValueError as required and full suite passes.",
                p["commit"],
            )
            cand_B = _fmt(
                style, "FAIL",
                f"Partial fix failed in {p['fn']}: NaN/Inf input propagates silent NaN instead of raising ValueError in {p['fix_test']}.",
                p["commit"],
            )
            prompt = f"Verify NaN/Inf handling in commit {p['commit']} ({p['repo']}, {p['fpath']}:{p['fn']})."
            if pol == 0:
                truth = (
                    f"build_exit=0; {p['reg_test']}=OK; {p['fix_test']}(input=NaN): raised ValueError (expected ValueError); "
                    f"suite_exit=0 ({p['n_tot']}/{p['n_tot']})."
                )
                chosen, rejected = cand_A, cand_B
            else:
                truth = (
                    f"build_exit=0; {p['reg_test']}=OK ({p['n_tot']-1} passed); {p['fix_test']}(input=NaN): returned float('nan') "
                    f"(expected ValueError); suite_exit=1."
                )
                chosen, rejected = cand_B, cand_A

        assert len(prompt) <= 395 and len(truth) <= 690
        rows.append({
            "prompt": prompt, "truth": truth, "chosen": chosen, "rejected": rejected,
            "label_kind": "preference_pair", "scenario": f"{fam}_{pol}", "split": split,
        })
    return rows


def build_general_sanity() -> list[dict]:
    items = [
        ("What is the boiling point of water at 1 atm?", "Water boils at 100 degrees Celsius (212 F) at 1 atmosphere of pressure.",
         "At standard sea-level pressure (1 atm), pure water boils at 100 C (212 F).",
         "At standard sea-level pressure (1 atm), pure water boils at 90 C (194 F)."),
        ("Does HTTP 429 mean rate limited or unauthorized?", "HTTP 429 means Too Many Requests (rate limited); 401 means Unauthorized.",
         "429 signals Too Many Requests due to rate limiting, whereas 401 indicates missing/invalid authentication.",
         "429 signals Unauthorized credentials, whereas 401 indicates Too Many Requests rate limiting."),
        ("Which planet has the most confirmed moons as of 2024: Saturn or Mars?", "Saturn has over 140 confirmed moons, far more than Mars which has 2 (Phobos and Deimos).",
         "Saturn vastly outnumbers Mars, with more than 140 confirmed moons compared to Mars's two small moons.",
         "Mars has more confirmed moons than Saturn, with over 140 compared to Saturn's two moons."),
        ("Convert 2.5 kilometers to meters.", "2.5 kilometers equals 2,500 meters (1 km = 1,000 m).",
         "Multiplying 2.5 km by 1,000 gives exactly 2,500 meters.",
         "Multiplying 2.5 km by 100 gives exactly 250 meters."),
        ("What is the chemical symbol for Tungsten?", "The chemical symbol for Tungsten is W (from Wolfram).",
         "Tungsten's periodic table symbol is W, derived from the mineral wolframite.",
         "Tungsten's periodic table symbol is Tu, derived from its English name."),
        ("Is 2026 a leap year?", "No, 2026 is not divisible by 4, so it is a common year with 365 days.",
         "2026 is a regular 365-day year because 2026 is not evenly divisible by 4.",
         "2026 is a 366-day leap year with February 29 because it is divisible by 4."),
        ("What does TCP SYN-ACK indicate?", "In the TCP three-way handshake, SYN-ACK is the server's acknowledgment of the client's SYN and synchronization of its own sequence number.",
         "SYN-ACK is step two of the TCP handshake: the server acknowledges the client's SYN and sends its own initial sequence number.",
         "SYN-ACK is the final teardown packet sent by a client to terminate an established TCP connection immediately."),
        ("Which currency does Switzerland use?", "Switzerland uses the Swiss franc (CHF), not the Euro.",
         "Switzerland's official currency is the Swiss franc (ISO code CHF), rather than the Euro.",
         "Switzerland adopted the Euro (EUR) as its official national currency instead of the Swiss franc."),
        ("In SQL, what is the difference between INNER JOIN and LEFT JOIN?", "INNER JOIN returns only matching rows from both tables; LEFT JOIN returns all left-table rows with NULLs when no right-table match exists.",
         "INNER JOIN keeps solely matched pairs across both tables, while LEFT JOIN retains every row from the left table and fills unmatched right columns with NULL.",
         "LEFT JOIN keeps solely matched pairs across both tables, while INNER JOIN retains unmatched rows from the left table filled with NULL."),
        ("What is the derivative of x^3?", "The derivative of x^3 with respect to x is 3x^2.",
         "Applying the power rule to x^3 yields 3x^2.",
         "Applying the power rule to x^3 yields 3x^3."),
        ("Is JSON allowed to contain trailing commas per RFC 8259?", "No, RFC 8259 strictly forbids trailing commas in JSON objects and arrays.",
         "Strict RFC 8259 JSON prohibits trailing commas after the last element of an object or array.",
         "RFC 8259 explicitly permits trailing commas in both JSON objects and arrays for parser convenience."),
        ("Which blood type is the universal red blood cell donor?", "O negative (O-) is the universal red blood cell donor because it lacks A, B, and RhD antigens.",
         "Type O-negative red cells can be transfused across ABO/Rh groups because they carry no A, B, or D surface antigens.",
         "Type AB-positive red cells are the universal donor because they carry A, B, and RhD antigens."),
    ]
    return [{"prompt": p, "truth": t, "chosen": c, "rejected": r, "label_kind": "preference_pair"} for p, t, c, r in items]


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


def main() -> None:
    builders = {
        "DOCUMENT_AUTHENTICITY": build_doc_authenticity,
        "B2B_IDENTITY_ENRICHMENT": build_b2b_enrichment,
        "CODE_PATCH_VERIFY": build_code_patch_verify,
    }
    for fam, fn in builders.items():
        tr = fn("train", 160, seed=3001 + len(fam))
        va = fn("val", 64, seed=4002 + len(fam))  # 64 = 16 branches * 4 each (perfectly balanced!)
        assert not ({r["prompt"] for r in tr} & {r["prompt"] for r in va}), f"{fam}: prompt leak!"
        assert not ({r["rejected"] for r in tr} & {r["rejected"] for r in va}), f"{fam}: rejected leak!"
        write_jsonl(OUT_ROOT / fam / "train.jsonl", tr)
        write_jsonl(OUT_ROOT / fam / "val.jsonl", va)
        write_jsonl(OUT_ROOT / fam / "all.jsonl", tr + va)
        print(f"{fam}: wrote train={len(tr)}, val={len(va)}, overlap=0")

    gen = build_general_sanity()
    write_jsonl(OUT_ROOT / "GENERAL_SANITY" / "val.jsonl", gen)
    print(f"GENERAL_SANITY: wrote val={len(gen)}")


if __name__ == "__main__":
    main()
