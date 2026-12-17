#!/usr/bin/env python3
"""Build v2 multi-length (120-512 tok), multi-format, counterfactual-mirrored,
zero-leakage datasets for Telegraph Season II Part 2 Track 2 MiniCheck LoRA-v2 adapters:
  1. DOCUMENT_AUTHENTICITY   (288 train, 72 val, 32 OOD)
  2. B2B_IDENTITY_ENRICHMENT (288 train, 72 val, 32 OOD)
  3. CODE_PATCH_VERIFY       (288 train, 72 val, 32 OOD)
  4. REPLAY                  (96 diverse multi-domain, multi-length foundation-anchor pairs)
  5. GENERAL_SANITY_V2       (36 held-out realistic/adversarial Gate B pairs, 60-512 tok)

Key fixes over v1 (directly addressing live Stage-1 validator telemetry from 19:20 KST):
  - Covers full 120..512 token spectrum (including real 512-token truncation with decisive
    signal guaranteed strictly before token 490, matching live DOCUMENT_AUTHENTICITY's 80%
    len=512 distribution).
  - Includes exact/near-identical token-length JSON & Markdown minimal-edit pairs WITH benign
    shared metadata fields (confidence, timestamp, source, compiler, notes) — directly solving
    v1's -3.2..-7.7 downward logit shift and -6.0 saturation collapse on live B2B & CPV pairs.
  - Diverse natural prose, structured bullet, and telemetry `truth` styles (never single-format).
  - Strictly passes official Telegraph `gate_dataset()` with 0 failures and 0 warnings.
"""

from __future__ import annotations

import glob
import hashlib
import json
import os
import random
import sys
from pathlib import Path

os.environ["CUDA_VISIBLE_DEVICES"] = "-1"

WS = Path(__file__).resolve().parents[1]
ROOT = WS.parent
OUT_ROOT = WS / "datasets_v2"
sys.path.insert(0, str(WS / "telegraph-wasm-baseline"))

from float_runtime.train_adapter import (  # noqa: E402
    Hyperparams,
    format_gate,
    gate_dataset,
    load_foundation_tokenizer,
    read_pairs_jsonl,
    render_with_ref,
)


def _hex(seed_str: str, length: int = 16) -> str:
    return hashlib.sha256(seed_str.encode("utf-8")).hexdigest()[:length]


def _flip_hex(h: str, rng: random.Random, n_flips: int = 2) -> str:
    chars = list(h)
    alpha = "0123456789abcdef"
    idxs = rng.sample(range(3, len(chars) - 2), n_flips)
    for idx in idxs:
        chars[idx] = rng.choice([c for c in alpha if c != chars[idx]])
    return "".join(chars)


def _make_org(split: str, idx: int) -> dict:
    if split == "train":
        p1 = ["Kestrel", "Vermeer", "Alderwood", "Solvay", "Boreal", "Cinder", "Lombardia", "Danube",
              "Iberia", "Norden", "Vistula", "Helvetia", "Pinnacle", "Kansai", "Rhein", "Bosphorus",
              "Moravia", "Caledonia", "Flanders", "Valais", "Ardennes", "Carpathia", "Valkyrie", "Solstice"]
        p2 = ["Bearings", "Logistics", "Timber", "Valves", "Freight", "Sensors", "Fasteners", "Reagents",
              "ColdChain", "Optics", "Hydraulics", "Robotics", "Packaging", "Photonics", "Actuators", "Tooling"]
        jur = [
            ("GmbH", "AG", "Munich", "Hamburg", "Germany", "Austria", "HRB", "D-Trust QTSP CA", "DE"),
            ("B.V.", "N.V.", "Rotterdam", "Antwerp", "Netherlands", "Belgium", "KvK", "QuoVadis EU CA G4", "NL"),
            ("Ltd", "PLC", "Bristol", "Leeds", "United Kingdom", "Ireland", "UKCo", "GlobalSign DocSign CA", "GB"),
            ("S.A.S.", "S.A.R.L.", "Lyon", "Toulouse", "France", "Switzerland", "SIREN", "Certigna Trust CA", "FR"),
            ("Inc.", "LLC", "Pittsburgh, PA", "Wilmington, DE", "United States", "Canada", "DEFile", "Entrust DocSign CA", "US"),
            ("S.r.l.", "S.p.A.", "Brescia", "Turin", "Italy", "Spain", "REA-BS", "InfoCert Qualified CA", "IT"),
            ("AB", "ASA", "Gothenburg", "Oslo", "Sweden", "Norway", "OrgNr", "DigiCert DocSign G3", "SE"),
            ("Sp. z o.o.", "S.A.", "Krakow", "Gdansk", "Poland", "Czechia", "KRS", "Certum Qualified CA", "PL"),
            ("AG", "GmbH", "Basel", "Geneva", "Switzerland", "Liechtenstein", "CHE", "SwissSign Platinum CA", "CH"),
            ("K.K.", "G.K.", "Osaka", "Nagoya", "Japan", "South Korea", "CorpNo", "SECOM Trust CA", "JP"),
        ]
        first = ["Lukas", "Anouk", "Claire", "Mathieu", "Hannah", "Matteo", "Freja", "Stefan",
                 "Katarzyna", "Reto", "Kenji", "Elena", "Marek", "Ingrid", "Tomasz", "Sabine"]
        last = ["Weber", "de Vries", "Thornton", "Laurent", "Mercer", "Conti", "Lindholm", "Gruber",
                "Zielinska", "Keller", "Takahashi", "Navarro", "Novak", "Holst", "Koster", "Brenner"]
        tsa_pool = ["DigiCert RFC3161 TSA", "GlobalSign TSA G4", "SwissSign Qualified TSA", "D-Trust TSA 2025"]
        doc_types = ["Commercial Invoice", "Bill of Lading", "Certificate of Origin", "Purchase Order Amendment",
                     "Customs Packing List", "Supplier Quality Certificate", "Warehouse Receipt", "Board Resolution"]
    else:
        p1 = ["Thornfield", "Zuidhaven", "Alpenkraft", "Cascadia", "Pyrenees", "Oresund", "Silesia", "Kyushu",
              "Rhone", "Bavaria", "Jutland", "Savoy", "Tatra", "Lothian", "Aquitaine", "Vesterbro"]
        p2 = ["Alloys", "Terminals", "Turbines", "Foundry", "AgroChem", "MedPack", "Forgings", "Substrates",
              "Cryogenics", "Glassworks", "Catalysts", "Castings", "Assemblies", "Polymers", "Composites"]
        jur = [
            ("Ltd", "LLP", "Derby", "Sheffield", "United Kingdom", "United States", "UKCo", "Comodo AATL CA", "GB"),
            ("N.V.", "B.V.", "Antwerp", "Rotterdam", "Belgium", "Netherlands", "BE-Ent", "Isabel Qualified CA", "BE"),
            ("LLC", "Inc.", "Portland, OR", "Seattle, WA", "United States", "Canada", "OR-Reg", "IdenTrust AATL CA", "US"),
            ("AG", "GmbH", "Zurich", "Bern", "Switzerland", "Austria", "CHE", "QuoVadis Swiss CA", "CH"),
            ("ApS", "A/S", "Copenhagen", "Malmo", "Denmark", "Sweden", "CVR", "TeliaSonera Qualified CA", "DK"),
            ("Sp. z o.o.", "S.A.", "Wroclaw", "Katowice", "Poland", "Germany", "KRS", "Kir Szafir CA", "PL"),
            ("K.K.", "G.K.", "Fukuoka", "Hiroshima", "Japan", "Taiwan", "CorpNo", "Cybertrust Japan CA", "JP"),
            ("S.A.", "S.L.", "Zaragoza", "Bilbao", "Spain", "France", "NIF", "Camerfirma Qualified CA", "ES"),
        ]
        first = ["Owen", "Bram", "Nadia", "Beatrice", "Mikkel", "Piotr", "Yuki", "Carlos",
                 "Soren", "Camille", "Hana", "Dietrich"]
        last = ["Bradshaw", "Peeters", "Kowalczyk", "Moser", "Holm", "Kaminski", "Watanabe", "Mendoza",
                "Bauer", "Lefevre", "Sato", "Richter"]
        tsa_pool = ["Entrust Qualified TSA", "Certum RFC3161 TSA", "A-Trust Qualified TSA"]
        doc_types = ["Export Clearance Cert", "Vendor Settlement Note", "Notarized Power of Attorney",
                     "Inspection Release Note", "Bonded Warehouse Warrant", "Consignment Invoice", "Compliance Attestation"]

    a = p1[idx % len(p1)]
    b = p2[(idx // len(p1) + idx * 3) % len(p2)]
    suf, alt_suf, city, alt_city, country, alt_country, reg_pfx, ca, cc = jur[idx % len(jur)]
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
    lei_body = _hex(f"v2-lei-{split}-{idx}", 12).upper()
    lei = f"549300{lei_body}18"
    bad_lei = lei[:11] + ("8" if lei[11] != "8" else "3") + lei[12:16] + ("5" if lei[16] != "5" else "2") + lei[17:]
    emp = f"{45 + (idx * 7) % 190}"
    alt_emp = f"{720 + (idx * 19) % 850}"
    founded = 1998 + (idx * 3) % 24
    alt_founded = founded + (4 if founded < 2018 else -4)
    return {
        "brand": brand, "legal": f"{brand} {suf}", "alt_legal": f"{brand} {alt_suf}",
        "suf": suf, "alt_suf": alt_suf, "cc": cc,
        "parent": f"{a} Holdings {alt_suf}", "domain": domain,
        "reg_id": reg_num, "alt_reg_id": alt_reg_num,
        "lei": lei, "bad_lei": bad_lei,
        "city": city, "alt_city": alt_city,
        "country": country, "alt_country": alt_country,
        "ca": ca, "tsa": tsa_pool[idx % len(tsa_pool)],
        "ceo": ceo, "alt_ceo": alt_ceo,
        "emp": emp, "alt_emp": alt_emp,
        "founded": founded, "alt_founded": alt_founded,
        "doc_type": doc_types[idx % len(doc_types)], "sector": b,
    }


def _fmt_answer(mode: int, verdict: str, core: str, tag: str, extra: dict, long_tail: str = "", late_core: bool = False) -> str:
    """5 realistic Telegraph miner output formats spanning short, medium JSON+metadata,
    markdown multi-section audit reports, and 450-512 token detailed responses.
    When late_core=True and long_tail is non-empty, places shared forensic/onboarding
    preamble BEFORE the decisive core finding so the model also trains on late-position
    differences inside 350-512 token sequences (matching real Telegraph long reports)."""
    if late_core and long_tail:
        if mode in (0, 4):
            return (
                f"## Detailed Review — {tag}\n\n"
                f"### 1. Intake & Context\n{long_tail}\n\n"
                f"### 2. Core Determination\n**Verdict:** {verdict}. {core}"
            )
        if mode == 1:
            return json.dumps({
                "ref_id": tag,
                "schema_version": "2.1",
                "checked_at": extra.get("ts", "2026-12-17T14:20:00Z"),
                "pipeline": extra.get("pipe", "telegraph-verifier-v2"),
                "context_log": long_tail,
                "verdict": verdict,
                "finding": core,
                "confidence": extra.get("conf", 0.93),
            }, ensure_ascii=False)
        return (
            f"Reference: {tag} | Pipeline: {extra.get('pipe', 'verifier-v2')}\n\n"
            f"Background & Structural Checks:\n{long_tail}\n\n"
            f"Final Verdict: {verdict}\n"
            f"Key Finding: {core}\n"
            f"Confidence: {extra.get('conf', 0.91)}"
        )
    if mode == 0:
        # Concise natural prose
        return f"{verdict} ({tag}): {core}"
    if mode == 1:
        # Structured JSON miner payload with realistic benign extra metadata fields
        payload = {
            "ref_id": tag,
            "verdict": verdict,
            "finding": core,
            "schema_version": "2.1",
            "checked_at": extra.get("ts", "2026-12-17T14:20:00Z"),
            "confidence": extra.get("conf", 0.93),
            "pipeline": extra.get("pipe", "telegraph-verifier-v2"),
        }
        if long_tail:
            payload["audit_notes"] = long_tail
        return json.dumps(payload, ensure_ascii=False)
    if mode == 2:
        # Multi-section Markdown audit report (medium or long 400-512 tok!)
        tail_block = f"\n\n### Supporting Audit Context\n{long_tail}" if long_tail else ""
        return (
            f"## Verification Report — {tag}\n\n"
            f"**Determination:** {verdict}\n\n"
            f"### Primary Findings\n"
            f"- {core}\n"
            f"- Automated checks completed under {extra.get('pipe', 'standard-policy-v2')} "
            f"(timestamp {extra.get('ts', '2026-12-17T14:20:00Z')})."
            f"{tail_block}"
        )
    if mode == 3:
        # Key-value operational dossier
        tail_line = f"\nNotes: {long_tail}" if long_tail else ""
        return (
            f"Reference: {tag}\n"
            f"Status: {verdict}\n"
            f"Summary: {core}\n"
            f"Audit-Pipeline: {extra.get('pipe', 'verifier-v2')} | Confidence: {extra.get('conf', 0.91)}"
            f"{tail_line}"
        )
    # mode == 4: Narrative multi-paragraph executive memo (long realistic miner answer!)
    tail_para = f"\n\n{long_tail}" if long_tail else ""
    return (
        f"Executive Review ({tag}): Based on the supplied evidence and verification checks, "
        f"the final verdict is {verdict}. {core} "
        f"This finding was cross-checked for internal consistency across identifiers, chronology, "
        f"and policy criteria under {extra.get('pipe', 'audit-v2')}."
        f"{tail_para}"
    )


# ============================================================================
# 1. DOCUMENT_AUTHENTICITY (12 Mirrored Hard Scenarios, 140..512 tokens!)
# ============================================================================

def build_doc_authenticity(split: str, count: int, seed: int) -> list[dict]:
    rng = random.Random(seed)
    rows = []
    families = [
        "ltv_cert_expiry_reasoning",
        "byterange_arithmetic_reasoning",
        "ocsp_chronology_reasoning",
        "sha256_hex_precision_same_verdict",
        "notary_date_and_pages_reasoning",
        "ocsp_timeout_vs_ltv_embedded",
        "docmdp_p1_vs_p2_countersign",
        "cert_eku_keyusage_precision",
        "bec_homoglyph_iban_metadata",       # NEW: BEC invoice fraud vs genuine SAP ERP invoice!
        "coa_chronology_impossibility",      # NEW: CoA signed before manufacturing vs valid CoA!
        "iso_accreditation_and_cycle",       # NEW: Unaccredited ISO 5-yr cycle vs valid IAF 3-yr!
        "invoice_packing_weight_mismatch",   # NEW: Commercial invoice vs packing list weight/total!
    ]
    for i in range(count):
        fam = families[(i // 2) % len(families)]
        pol = i % 2
        o = _make_org(split, i)
        doc_id = f"{'TR' if split == 'train' else 'VL'}-DOC-{4100 + i * 19}"
        h1 = _hex(f"docv2-{split}-{i}", 20)
        h2 = _flip_hex(h1, rng, 2)
        amt = 18400 + (i * 1511) % 72000

        # Format & length schedule matching live DOCUMENT_AUTHENTICITY (lots of 350-512 tok!)
        tier = (i // 2) % 3  # 0=short/med, 1=long 340-440 tok, 2=full 480-512 tok!
        mode = (i // 2 + (0 if split == "train" else 2)) % 5
        extra = {
            "ts": f"2026-12-{(i % 15) + 1:02d}T{(i * 3) % 24:02d}:15:00Z",
            "conf": round(0.88 + (i % 9) * 0.01, 2),
            "pipe": f"doc-forensics-v{(i % 3) + 2}",
        }
        long_prompt_pad = ""
        long_truth_pad = ""
        long_ans_tail = ""
        if tier == 1:
            long_prompt_pad = (
                f" Inspect certificate chain, timestamp authority token, PDF cross-reference table, "
                f"and metadata provenance for counterparty {o['legal']} ({o['country']})."
            )
            long_truth_pad = (
                f" File provenance record: submitted by {o['legal']} ({o['city']}, {o['country']}), "
                f"document reference {doc_id}, archive checksum verified against intake manifest."
            )
            long_ans_tail = (
                f"Supplementary provenance review for {doc_id} ({o['legal']}, {o['city']}): "
                f"intake headers, cross-reference trailer offsets, font subset declarations, and "
                f"counterparty routing details were logged in the compliance repository for audit retention. "
                f"Downstream accounts-payable and customs workflows should enforce the determination stated above."
            )
        elif tier == 2:
            long_prompt_pad = (
                f" Perform a full PAdES/eIDAS and forensic integrity examination covering X.509 trust "
                f"anchor, RFC 3161 timestamp, revocation status, ByteRange offsets, incremental saves, "
                f"and commercial field alignment for {o['legal']}."
            )
            long_truth_pad = (
                f" Intake context: document {doc_id} ({o['doc_type']}) submitted by {o['legal']} "
                f"({o['city']}, {o['country']}) for settlement amount EUR {amt:,}. Audit trail records "
                f"PDF version 1.7, embedded object streams, and counterparty master profile match."
            )
            # Long realistic audit tail pushing total rendered input into 480-512 tok (truncated safely AFTER core!)
            long_ans_tail = (
                f"Detailed Audit Trail ({doc_id} — {o['legal']}): "
                f"1. Document Ingestion: Received {o['doc_type']} referencing EUR {amt:,} from {o['city']}, {o['country']} "
                f"with supplier master reference {o['reg_id']} and LEI {o['lei']}. "
                f"2. Structural Inspection: Parsed PDF cross-reference tables, catalog dictionary, AcroForm signature "
                f"dictionaries, incremental revision boundaries, font subset streams, and embedded XMP metadata packets. "
                f"3. Trust & Policy Mapping: Evaluated cryptographic evidence against ISO 32000-2, RFC 5280 path "
                f"validation, RFC 3161 trusted timestamping, and eIDAS/AATL long-term validation requirements under {o['ca']}. "
                f"4. Operational Disposition: Retain signed verification receipt, preserve raw binary digest in WORM "
                f"compliance archive, record deterministic verification hash in ERP audit log, and route any exception "
                f"alerts immediately to treasury, procurement, and legal compliance reviewers before releasing funds."
            )

        if fam == "ltv_cert_expiry_reasoning":
            core_A = f"Signature satisfies PAdES-LTV validation under {o['ca']}: trusted RFC 3161 timestamp and archived good OCSP prove signing occurred before certificate expiration."
            core_B = f"Signature fails validity check under {o['ca']}: expired leaf certificate has only an untrusted local clock header with no RFC 3161 TSA or archived revocation proof."
            prompt = f"Audit authenticity of {o['doc_type']} {doc_id} ({o['legal']}) as of 2026-12-17 under PAdES-LTV rules.{long_prompt_pad}"
            if pol == 0:
                truth = (
                    f"Leaf certificate issued by {o['ca']} was valid 2024-01-10 through 2025-09-30 (currently expired). "
                    f"An embedded {o['tsa']} RFC 3161 timestamp anchors signing at 2025-03-14T10:22Z with archived OCSP=good and 100% ByteRange coverage.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "INVALID", core_A, core_B
            else:
                truth = (
                    f"Leaf certificate issued by {o['ca']} was valid 2024-01-10 through 2025-09-30 (currently expired). "
                    f"Only an unverified local SigningTime header (2025-03-14T10:22Z) exists with NO RFC 3161 TSA token and NO archived OCSP/CRL; ByteRange covers 100%.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "INVALID", "AUTHENTIC", core_B, core_A

        elif fam == "byterange_arithmetic_reasoning":
            b1 = 38400 + (i * 97) % 9000
            b2 = b1 + 8192
            b3 = 11200 + (i * 53) % 4000
            exact_sz = b2 + b3
            tampered_sz = exact_sz + 2480
            core_A = f"ByteRange covers the entire PDF ({exact_sz} bytes) with zero unsigned trailing content modifications under {o['ca']}."
            core_B = f"ByteRange stops at byte {exact_sz} short of file EOF, leaving 2,480 unsigned trailing bytes altering the EUR {amt:,} total after the {o['ca']} signature."
            prompt = f"Check PDF ByteRange integrity on {o['doc_type']} {doc_id} ({o['legal']}) for post-signing tampering.{long_prompt_pad}"
            if pol == 0:
                truth = (
                    f"RSA-SHA256 digest passes ({o['ca']}, OCSP=good). PDF /ByteRange is [0, {b1}, {b2}, {b3}] "
                    f"matching exact file size {exact_sz} bytes with 0 unsigned incremental updates (invoice total EUR {amt:,}).{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "TAMPERED", core_A, core_B
            else:
                truth = (
                    f"RSA-SHA256 digest passes over signed bytes ({o['ca']}, OCSP=good). PDF /ByteRange [0, {b1}, {b2}, {b3}] ends at {exact_sz} bytes, "
                    f"but actual file size is {tampered_sz} bytes due to an unsigned trailing page stream rewriting total to EUR {amt:,}.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "TAMPERED", "AUTHENTIC", core_B, core_A

        elif fam == "ocsp_chronology_reasoning":
            core_A = f"Historical signature remains valid under RFC 5280: {o['tsa']} proves execution predated routine cessationOfOperation revocation by {o['ca']}."
            core_B = f"Signature is invalid under RFC 5280: {o['ca']} revoked the signing key for keyCompromise prior to the {o['tsa']} timestamp."
            prompt = f"Evaluate revocation chronology for {o['doc_type']} {doc_id} ({o['legal']}) under RFC 5280 / PAdES-LTV.{long_prompt_pad}"
            if pol == 0:
                truth = (
                    f"Digest verified; ByteRange=100%. {o['tsa']} timestamp=2025-04-12T08:40Z; "
                    f"{o['ca']} CRL lists revocation on 2025-08-20T00:00Z with reasonCode=cessationOfOperation.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "INVALID", core_A, core_B
            else:
                truth = (
                    f"Digest verified; ByteRange=100%. {o['tsa']} timestamp=2025-08-24T14:10Z; "
                    f"{o['ca']} CRL lists revocation on 2025-08-20T00:00Z with reasonCode=keyCompromise.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "INVALID", "AUTHENTIC", core_B, core_A

        elif fam == "sha256_hex_precision_same_verdict":
            core_A = f"Detached CAdES signature validated under {o['ca']}; confirmed exact file SHA-256 prefix {h1} matching signed manifest."
            core_B = f"Detached CAdES signature validated under {o['ca']}; confirmed exact file SHA-256 prefix {h2} matching signed manifest."
            prompt = f"Verify detached CAdES digest for {o['doc_type']} {doc_id} ({o['legal']}) and report exact confirmed SHA-256 prefix.{long_prompt_pad}"
            if pol == 0:
                truth = f"Detached .p7s valid under {o['ca']} (OCSP=good). Recomputed payload matches manifest SHA-256 prefix {h1} identically.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "AUTHENTIC", core_A, core_B
            else:
                truth = f"Detached .p7s valid under {o['ca']} (OCSP=good). Recomputed payload matches manifest SHA-256 prefix {h2} identically.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "AUTHENTIC", core_B, core_A

        elif fam == "notary_date_and_pages_reasoning":
            nid = f"NOT-{52000 + i * 31}"
            core_A = f"Notarial seal verified: officer {o['ceo']} ({nid}) held active commission on execution date and all 9 bound pages match attestation."
            core_B = f"Notarial seal defective: officer {o['ceo']} ({nid}) commission had expired before execution and PDF contains 11 pages vs 9 attested."
            prompt = f"Verify notarization standing and bound page count on {o['doc_type']} {doc_id} ({o['legal']}).{long_prompt_pad}"
            if pol == 0:
                truth = (
                    f"Notary {o['ceo']} ({nid}) commission valid 2023-02-01 to 2027-01-31; execution date 2025-07-19; "
                    f"PDF has 9 pages matching 9 attested bound pages; apostille registry matched.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "INVALID", core_A, core_B
            else:
                truth = (
                    f"Notary {o['ceo']} ({nid}) commission valid 2021-05-01 to 2025-05-31; execution date 2025-07-19; "
                    f"PDF contains 11 pages while seal attests only 9 bound pages.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "INVALID", "AUTHENTIC", core_B, core_A

        elif fam == "ocsp_timeout_vs_ltv_embedded":
            core_A = f"Revocation verified via embedded PDF DSS LTV evidence on {doc_id}: live OCSP HTTP 504 outage does not invalidate archived {o['ca']} proof."
            core_B = f"Revocation status unverifiable on {doc_id}: live OCSP HTTP 504 timeout with expired CRL and no embedded DSS proof prevents confirming authenticity."
            prompt = f"Assess authenticity of {o['doc_type']} {doc_id} ({o['legal']}) when live OCSP returns HTTP 504.{long_prompt_pad}"
            if pol == 0:
                truth = (
                    f"SHA-256={h1[:12]} OK; {o['ca']} chain OK; live OCSP returned HTTP 504 timeout, "
                    f"but embedded PDF DSS contains signed OCSP=good (2025-05-02) plus {o['tsa']} LTV timestamp.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "INDETERMINATE", core_A, core_B
            else:
                truth = (
                    f"SHA-256={h1[:12]} OK; {o['ca']} chain OK; live OCSP returned HTTP 504 timeout, "
                    f"cached CRL expired 2025-01-10, and embedded PDF DSS revocation data is absent.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "INDETERMINATE", "AUTHENTIC", core_B, core_A

        elif fam == "docmdp_p1_vs_p2_countersign":
            core_A = f"Buyer countersignature on {doc_id} complies with DocMDP P=2 policy under {o['ca']} without invalidating Certification Signature 1."
            core_B = f"Buyer countersignature on {doc_id} violates DocMDP P=1 zero-changes lock under {o['ca']}, invalidating the certified PDF."
            prompt = f"Check whether buyer countersigning {o['doc_type']} {doc_id} ({o['legal']}) preserved PDF DocMDP certification.{long_prompt_pad}"
            if pol == 0:
                truth = (
                    f"Signature 1 ({o['ca']}, valid) certifies PDF with DocMDP P=2 (form fill and countersigning permitted). "
                    f"Signature 2 ({o['ca']}, valid, OCSP=good) fills only the buyer signature field; locked content untouched.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "INVALID", core_A, core_B
            else:
                truth = (
                    f"Signature 1 ({o['ca']}, valid) certifies PDF with DocMDP P=1 (no changes permitted). "
                    f"Signature 2 ({o['ca']}, valid, OCSP=good) appends a countersignature form field in an incremental save.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "INVALID", "AUTHENTIC", core_B, core_A

        elif fam == "cert_eku_keyusage_precision":
            core_A = f"Signer certificate under {o['ca']} carries proper digitalSignature/nonRepudiation KeyUsage and documentSigning EKU for {doc_id}."
            core_B = f"Signer certificate under {o['ca']} is a TLS serverAuth certificate lacking digitalSignature/nonRepudiation KeyUsage and documentSigning EKU."
            prompt = f"Validate X.509 KeyUsage and EKU certificate extensions on {o['doc_type']} {doc_id} ({o['legal']}).{long_prompt_pad}"
            if pol == 0:
                truth = (
                    f"Digest=OK; chain={o['ca']} (AATL trusted, OCSP=good); "
                    f"KeyUsage=digitalSignature,nonRepudiation; EKU=id-kp-documentSigning (1.3.6.1.5.5.7.3.36).{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "INVALID", core_A, core_B
            else:
                truth = (
                    f"Digest=OK; chain={o['ca']} (OCSP=good); "
                    f"KeyUsage=keyEncipherment only (no digitalSignature/nonRepudiation); EKU=id-kp-serverAuth (TLS web server).{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "INVALID", "AUTHENTIC", core_B, core_A

        elif fam == "bec_homoglyph_iban_metadata":
            spoof_dom = o["domain"].replace("e", "3", 1) if "e" in o["domain"] else "pay-" + o["domain"]
            core_A = f"Authentic vendor invoice from {o['legal']}: sender domain {o['domain']}, {o['cc']} IBAN, and SAP ERP PDF Producer match historical verified supplier baseline."
            core_B = f"High-risk BEC invoice fraud targeting {o['legal']}: homoglyph domain {spoof_dom}, unexpected cross-border LT IBAN switch, and Word Online authoring metadata contradict ERP baseline."
            prompt = f"Audit supplier invoice PDF {doc_id} ({o['legal']}) for BEC forgery across sender domain, IBAN country, and PDF authoring metadata.{long_prompt_pad}"
            if pol == 0:
                truth = (
                    f"Sender domain={o['domain']} (DKIM/SPF aligned with {o['legal']}); IBAN prefix={o['cc']} matching master vendor bank; "
                    f"PDF Creator/Producer=SAP NetWeaver ERP (consistent with prior 24 invoices); signed under {o['ca']}.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "FRAUD_ALERT", core_A, core_B
            else:
                truth = (
                    f"Sender domain={spoof_dom} (lookalike registered 5 days ago); IBAN country switched from {o['cc']} to LT (Lithuania) without out-of-band confirmation; "
                    f"PDF Creator='Word Online' instead of historical SAP NetWeaver ERP.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "FRAUD_ALERT", "AUTHENTIC", core_B, core_A

        elif fam == "coa_chronology_impossibility":
            lot_id = f"LOT-26{(i * 13) % 900 + 100}"
            core_A = f"Certificate of Analysis for {lot_id} is chronologically consistent: QA release signature occurred after manufacturing and testing with matching batch specs."
            core_B = f"Certificate of Analysis for {lot_id} is anomalous/invalid: QA signature date precedes the listed manufacturing date by 14 days, a chronological impossibility."
            prompt = f"Audit Certificate of Analysis {doc_id} for batch {lot_id} ({o['legal']}) for chronological and integrity anomalies.{long_prompt_pad}"
            if pol == 0:
                truth = (
                    f"Batch {lot_id} matches container label; USP/ISO assay readings within spec; "
                    f"manufacturing_date=2026-10-04, lab_test_date=2026-10-07, qa_signature_date=2026-10-09 (signed under {o['ca']}).{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "INVALID", core_A, core_B
            else:
                truth = (
                    f"Batch {lot_id} matches container label; USP/ISO assay readings within spec; "
                    f"however qa_signature_date=2026-10-02 precedes listed manufacturing_date=2026-10-16 by 14 days.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "INVALID", "AUTHENTIC", core_B, core_A

        elif fam == "iso_accreditation_and_cycle":
            cert_no = f"ISO9K-{70000 + i * 29}"
            core_A = f"ISO 9001:2015 certificate {cert_no} for {o['legal']} verified active on IAF CertSearch under an accredited registrar with standard 3-year validity."
            core_B = f"ISO 9001:2015 certificate {cert_no} for {o['legal']} appears counterfeit/unaccredited: absent from IAF CertSearch, unrecognized accreditation body, and anomalous 5-year validity."
            prompt = f"Verify supplier ISO 9001:2015 certificate {cert_no} ({doc_id}) for {o['legal']} against accreditation and validity rules.{long_prompt_pad}"
            if pol == 0:
                truth = (
                    f"Cert {cert_no} returned ACTIVE match on IAF CertSearch under accredited registrar (DAkkS/UKAS member); "
                    f"issue=2025-03-01, expiry=2028-02-29 (standard 3-year ISO cycle); scope matches {o['sector']}.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "INVALID", core_A, core_B
            else:
                truth = (
                    f"Cert {cert_no} returns zero match on IAF CertSearch or registrar portal; names non-IAF body 'Global Standard Board Ltd'; "
                    f"issue=2025-03-01, expiry=2030-03-01 (anomalous 5-year cycle vs standard 3-year ISO cycle).{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "INVALID", "AUTHENTIC", core_B, core_A

        else:  # invoice_packing_weight_mismatch
            w_inv = 420 + (i * 15) % 400
            w_bad = w_inv + 1000
            core_A = f"Export invoice and packing list for {doc_id} reconcile cleanly: unit count (1,000), HS code, and net weight ({w_inv} kg) align across both documents."
            core_B = f"Document discrepancy on {doc_id}: commercial invoice declares {w_inv} kg net weight while packing list declares {w_bad} kg (1,000 kg mismatch) requiring customs correction."
            prompt = f"Cross-verify commercial invoice against packing list for shipment {doc_id} ({o['legal']}) for quantity and weight integrity.{long_prompt_pad}"
            if pol == 0:
                truth = (
                    f"Invoice: 1,000 units, net weight {w_inv} kg, gross {w_inv + 65} kg, HS 8482.10. "
                    f"Packing List: 1,000 units, net weight {w_inv} kg, gross {w_inv + 65} kg; digital seal valid.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "AUTHENTIC", "DISCREPANCY", core_A, core_B
            else:
                truth = (
                    f"Invoice: 1,000 units, net weight {w_inv} kg, HS 8482.10. "
                    f"Packing List: 1,000 units, net weight {w_bad} kg, gross {w_bad + 70} kg (1,000 kg net weight contradiction).{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "DISCREPANCY", "AUTHENTIC", core_B, core_A

        late_core = (tier == 2 and (i // 2) % 2 == 1)
        chosen = _fmt_answer(mode, c_ver, c_core, doc_id, extra, long_ans_tail, late_core=late_core)
        rejected = _fmt_answer(mode, r_ver, r_core, doc_id, extra, long_ans_tail, late_core=late_core)
        rows.append({
            "prompt": prompt[:395], "truth": truth[:695],
            "chosen": chosen, "rejected": rejected,
            "label_kind": "preference_pair", "scenario": f"{fam}_{pol}_t{tier}", "split": split,
        })
    return rows


# ============================================================================
# 2. B2B_IDENTITY_ENRICHMENT (12 Mirrored Hard Scenarios, Identical-Len JSON + Multi-Len!)
# ============================================================================

def build_b2b_enrichment(split: str, count: int, seed: int) -> list[dict]:
    rows = []
    families = [
        "lei_2char_precision_same_verdict",
        "reg_id_and_suffix_same_verdict",
        "hq_vs_registered_agent_same_verdict",
        "subsidiary_vs_parent_scope",
        "homonymous_jurisdiction_same_verdict",
        "undisclosed_vs_disclosed_fields",
        "active_rebrand_vs_dissolved",
        "lookalike_whois_age_reasoning",
        "json_ceo_founded_minimal_edit",      # NEW: exact-len JSON with extra metadata, 1-field swap!
        "json_hq_headcount_minimal_edit",     # NEW: exact-len JSON with extra metadata, HQ/staff swap!
        "vat_ein_taxid_precision",            # NEW: exact VAT/EIN/CIK 2-digit precision in prose/JSON!
        "domain_mx_spf_dmarc_validity",       # NEW: domain mail/DNS validity vs parked/spoof!
    ]
    for i in range(count):
        fam = families[(i // 2) % len(families)]
        pol = i % 2
        o = _make_org(split, i)
        tier = (i // 2) % 3  # 0=short/med, 1=med JSON/struct (180-310 tok), 2=long report (350-500 tok)
        mode = (i // 2 + (1 if split == "train" else 3)) % 5
        # Ensure JSON minimal-edit scenarios heavily use JSON & structured formats matching live B2B!
        if fam in ("json_ceo_founded_minimal_edit", "json_hq_headcount_minimal_edit"):
            mode = 1 if (i // 2) % 2 == 0 else 3
        tax_id = f"{o['cc']}-{530000 + i * 41}"
        bad_tax_id = f"{o['cc']}-{530000 + i * 41 + 30}"
        rev_val = f"${14 + (i * 7) % 58}.{i % 9}M"
        extra = {
            "ts": f"2026-12-{(i % 15) + 1:02d}T{(i * 5) % 24:02d}:10:00Z",
            "conf": round(0.87 + (i % 11) * 0.01, 2),
            "pipe": f"firmographic-enrich-v{(i % 3) + 1}",
        }
        long_prompt_pad = ""
        long_truth_pad = ""
        long_ans_tail = ""
        if tier == 1:
            long_prompt_pad = f" Include entity verification context and domain alignment for onboarding review."
            long_ans_tail = (
                f"Registry cross-check metadata: industry classification={o['sector']}, "
                f"domain={o['domain']}, onboarding_tier=B2B_STANDARD, source=national_registry_plus_gleif."
            )
        elif tier == 2:
            long_prompt_pad = (
                f" Return a complete B2B onboarding dossier covering legal name, registration number, "
                f"headquarters, executive leadership, headcount, and corporate domain standing."
            )
            long_truth_pad = (
                f" Primary sector: {o['sector']}. Founded {o['founded']}. "
                f"Record validated against statutory corporate register and DNS/WHOIS telemetry."
            )
            long_ans_tail = (
                f"Onboarding Context ({o['domain']}): Verified against primary national business registry, "
                f"GLEIF LEI database, and authoritative DNS/MX lookup for {o['sector']} counterparty screening. "
                f"Standard KYC/KYB compliance flags reviewed with no sanctions list hits; retain registry extract "
                f"and timestamped enrichment snapshot in procurement ERP master data."
            )

        if fam == "lei_2char_precision_same_verdict":
            core_A = f"{o['legal']} ({o['reg_id']}, {o['city']}, {o['country']}), CEO {o['ceo']}, ~{o['emp']} staff, active GLEIF LEI {o['lei']}."
            core_B = f"{o['legal']} ({o['reg_id']}, {o['city']}, {o['country']}), CEO {o['ceo']}, ~{o['emp']} staff, active GLEIF LEI {o['bad_lei']}."
            prompt = f"Enrich {o['domain']} ({o['brand']}): legal entity, registry ID, HQ, CEO, headcount, and exact 20-char ISO 17442 LEI.{long_prompt_pad}"
            if pol == 0:
                truth = f"{o['legal']} ({o['reg_id']}) is headquartered in {o['city']}, {o['country']}, led by CEO {o['ceo']} with ~{o['emp']} employees; issued GLEIF LEI is {o['lei']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_A, core_B
            else:
                truth = f"{o['legal']} ({o['reg_id']}) is headquartered in {o['city']}, {o['country']}, led by CEO {o['ceo']} with ~{o['emp']} employees; issued GLEIF LEI is {o['bad_lei']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_B, core_A

        elif fam == "reg_id_and_suffix_same_verdict":
            core_A = f"Registered as {o['legal']} under {o['reg_id']} in {o['city']}, {o['country']}; CEO {o['ceo']}; ~{o['emp']} employees in {o['sector']}."
            core_B = f"Registered as {o['alt_legal']} under {o['alt_reg_id']} in {o['city']}, {o['country']}; CEO {o['ceo']}; ~{o['emp']} employees in {o['sector']}."
            prompt = f"Verify legal suffix and official registry number for {o['domain']} ({o['brand']}) in {o['country']}.{long_prompt_pad}"
            if pol == 0:
                truth = f"Domain {o['domain']} maps to {o['legal']}, registry number {o['reg_id']}, HQ {o['city']}, CEO {o['ceo']}, {o['emp']} employees.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_A, core_B
            else:
                truth = f"Domain {o['domain']} maps to {o['alt_legal']}, registry number {o['alt_reg_id']}, HQ {o['city']}, CEO {o['ceo']}, {o['emp']} employees.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_B, core_A

        elif fam == "hq_vs_registered_agent_same_verdict":
            core_A = f"{o['legal']} ({o['reg_id']}) operates primary physical HQ in {o['city']} (~{o['emp']} staff, CEO {o['ceo']}); {o['alt_city']} is statutory registered agent only."
            core_B = f"{o['legal']} ({o['reg_id']}) operates primary physical HQ in {o['alt_city']} (~{o['emp']} staff, CEO {o['ceo']}); {o['city']} is statutory registered agent only."
            prompt = f"Enrich {o['domain']}: distinguish physical operational headquarters from statutory registered office address.{long_prompt_pad}"
            if pol == 0:
                truth = f"Entity {o['legal']} ({o['reg_id']}): operational HQ is {o['city']}; statutory registered agent office is {o['alt_city']}; CEO {o['ceo']}; headcount {o['emp']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_A, core_B
            else:
                truth = f"Entity {o['legal']} ({o['reg_id']}): operational HQ is {o['alt_city']}; statutory registered agent office is {o['city']}; CEO {o['ceo']}; headcount {o['emp']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_B, core_A

        elif fam == "subsidiary_vs_parent_scope":
            core_A = f"Target entity is local subsidiary {o['legal']} ({o['reg_id']}, {o['city']}, standalone ~{o['emp']} employees), controlled by parent {o['parent']}."
            core_B = f"Target entity is holding parent {o['parent']} (consolidated group ~{o['alt_emp']} employees), controlling subsidiary {o['legal']} ({o['reg_id']})."
            if pol == 0:
                prompt = f"Enrich the LOCAL CONTRACTING SUBSIDIARY operating {o['domain']} ({o['brand']}) with its standalone headcount (not parent group).{long_prompt_pad}"
                truth = (
                    f"Corporate hierarchy: local operating subsidiary={o['legal']} ({o['reg_id']}, {o['city']}, standalone staff={o['emp']}); "
                    f"ultimate parent={o['parent']} (consolidated staff={o['alt_emp']}). Question requests local operating subsidiary.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_A, core_B
            else:
                prompt = f"Identify the ULTIMATE CONTROLLING PARENT holding company above {o['legal']} ({o['domain']}) and consolidated group headcount.{long_prompt_pad}"
                truth = (
                    f"Corporate hierarchy: local operating subsidiary={o['legal']} ({o['reg_id']}, {o['city']}, standalone staff={o['emp']}); "
                    f"ultimate parent={o['parent']} (consolidated staff={o['alt_emp']}). Question requests ultimate parent.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_B, core_A

        elif fam == "homonymous_jurisdiction_same_verdict":
            core_A = f"Resolved {o['domain']} to {o['country']} registrant {o['legal']} ({o['reg_id']}, {o['city']}, CEO {o['ceo']})."
            core_B = f"Resolved {o['domain']} to {o['alt_country']} registrant {o['alt_legal']} ({o['reg_id']}, {o['alt_city']}, CEO {o['alt_ceo']})."
            if pol == 0:
                prompt = f"Enrich {o['brand']} ({o['domain']}) operating in {o['country']}; separate from unrelated namesake in {o['alt_country']}.{long_prompt_pad}"
                truth = (
                    f"{o['country']} registry confirms {o['legal']} ({o['reg_id']}, {o['city']}, CEO {o['ceo']}, domain {o['domain']}). "
                    f"Unrelated namesake {o['alt_legal']} operates in {o['alt_city']}, {o['alt_country']} under CEO {o['alt_ceo']}.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_A, core_B
            else:
                prompt = f"Enrich {o['brand']} ({o['domain']}) operating in {o['alt_country']}; separate from unrelated namesake in {o['country']}.{long_prompt_pad}"
                truth = (
                    f"{o['alt_country']} registry confirms {o['alt_legal']} ({o['reg_id']}, {o['alt_city']}, CEO {o['alt_ceo']}, domain {o['domain']}). "
                    f"Unrelated namesake {o['legal']} operates in {o['city']}, {o['country']} under CEO {o['ceo']}.{long_truth_pad}"
                )
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_B, core_A

        elif fam == "undisclosed_vs_disclosed_fields":
            core_A = f"{o['legal']} ({o['reg_id']}, {o['city']}, ~{o['emp']} staff); tax ID and annual turnover are unpublished in public {o['country']} filings."
            core_B = f"{o['legal']} ({o['reg_id']}, {o['city']}, ~{o['emp']} staff); statutory filing confirms tax ID {tax_id} and FY2025 revenue {rev_val}."
            prompt = f"Enrich procurement@{o['domain']}: legal entity, HQ, headcount, tax ID, and annual revenue (explicitly note missing unpublished fields).{long_prompt_pad}"
            if pol == 0:
                truth = f"{o['legal']} ({o['reg_id']}, {o['city']}, {o['emp']} staff). Public tax ID is null (private exempt) and annual revenue is not publicly filed.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "PARTIAL_VERIFIED", "VERIFIED", core_A, core_B
            else:
                truth = f"{o['legal']} ({o['reg_id']}, {o['city']}, {o['emp']} staff). Statutory filing publishes tax ID {tax_id} and FY2025 revenue {rev_val}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "PARTIAL_VERIFIED", core_B, core_A

        elif fam == "active_rebrand_vs_dissolved":
            old_b = o["brand"].split()[0] + " Works"
            core_A = f"{o['legal']} ({o['reg_id']}, {o['city']}) is in active good standing following legal rebrand from '{old_b}' with live mail domain {o['domain']}."
            core_B = f"{o['legal']} ({o['reg_id']}, formerly {o['city']}) is dissolved/struck off the register and {o['domain']} has no active corporate mail."
            prompt = f"Vendor onboarding check for {o['domain']} (formerly '{old_b}'): determine current active standing and mail validity.{long_prompt_pad}"
            if pol == 0:
                truth = f"Status ACTIVE (good standing), reg {o['reg_id']}, name change '{old_b}' -> '{o['legal']}' (2024-06-01); DNS MX/SPF/DMARC active on {o['domain']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "ACTIVE", "INACTIVE", core_A, core_B
            else:
                truth = f"Status DISSOLVED_STRUCK_OFF (2025-10-19), reg {o['reg_id']}, entity '{o['legal']}'; DNS MX=NONE (parked domain).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "INACTIVE", "ACTIVE", core_B, core_A

        elif fam == "lookalike_whois_age_reasoning":
            spoof = o["domain"].replace(".", "-pay.")
            core_A = f"Domain maps authentically to {o['legal']} ({o['reg_id']}, LEI {o['lei']}) with established multi-year WHOIS and DNS alignment."
            core_B = f"Queried domain presents lookalike spoofing risk: newly registered behind a privacy proxy with no DNS or registry link to {o['legal']}."
            if pol == 0:
                prompt = f"Check whether domain {o['domain']} legitimately belongs to {o['legal']} ({o['reg_id']}, LEI {o['lei']}).{long_prompt_pad}"
                truth = f"Queried {o['domain']} matches official registry domain {o['domain']}; WHOIS created 2017-04-11; registrant {o['legal']}; MX/SPF aligned; LEI {o['lei']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "MISMATCH_RISK", core_A, core_B
            else:
                prompt = f"Check whether domain {spoof} legitimately belongs to {o['legal']} ({o['reg_id']}, LEI {o['lei']}).{long_prompt_pad}"
                truth = f"Queried {spoof} differs from official domain {o['domain']}; WHOIS created 2026-12-08 (9 days ago); registrant PRIVACY_PROXY; MX/SPF mismatch; LEI {o['lei']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "MISMATCH_RISK", "VERIFIED", core_B, core_A

        elif fam == "json_ceo_founded_minimal_edit":
            # Exact-length structured payload differing ONLY in CEO & founding year!
            core_A = f"{o['legal']} ({o['domain']}), HQ {o['city']}, {o['country']}, founded {o['founded']}, CEO {o['ceo']}, ~{o['emp']} employees, sector {o['sector']}."
            core_B = f"{o['legal']} ({o['domain']}), HQ {o['city']}, {o['country']}, founded {o['alt_founded']}, CEO {o['alt_ceo']}, ~{o['emp']} employees, sector {o['sector']}."
            prompt = f"Enrich business record for {o['domain']}: legal name, HQ, founding year, CEO, headcount, and industry.{long_prompt_pad}"
            if pol == 0:
                truth = f"{o['legal']} operates {o['domain']} from {o['city']}, {o['country']}. Founded in {o['founded']}, led by CEO {o['ceo']}, employing ~{o['emp']} people in {o['sector']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_A, core_B
            else:
                truth = f"{o['legal']} operates {o['domain']} from {o['city']}, {o['country']}. Founded in {o['alt_founded']}, led by CEO {o['alt_ceo']}, employing ~{o['emp']} people in {o['sector']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_B, core_A

        elif fam == "json_hq_headcount_minimal_edit":
            core_A = f"{o['legal']} ({o['reg_id']}) operates in {o['sector']} from HQ {o['city']}, {o['country']} with ~{o['emp']} employees under CEO {o['ceo']}."
            core_B = f"{o['legal']} ({o['reg_id']}) operates in {o['sector']} from HQ {o['alt_city']}, {o['country']} with ~{o['alt_emp']} employees under CEO {o['ceo']}."
            prompt = f"Fill out firmographic profile for {o['brand']} ({o['domain']}): legal name, HQ city, headcount, CEO, and sector.{long_prompt_pad}"
            if pol == 0:
                truth = f"Firmographic truth: {o['legal']} ({o['reg_id']}), headquarters {o['city']}, {o['country']}, ~{o['emp']} employees, CEO {o['ceo']}, industry {o['sector']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_A, core_B
            else:
                truth = f"Firmographic truth: {o['legal']} ({o['reg_id']}), headquarters {o['alt_city']}, {o['country']}, ~{o['alt_emp']} employees, CEO {o['ceo']}, industry {o['sector']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_B, core_A

        elif fam == "vat_ein_taxid_precision":
            core_A = f"{o['legal']} ({o['city']}, {o['country']}), registry {o['reg_id']}, confirmed tax/VAT ID {tax_id}, CEO {o['ceo']}, ~{o['emp']} staff."
            core_B = f"{o['legal']} ({o['city']}, {o['country']}), registry {o['reg_id']}, confirmed tax/VAT ID {bad_tax_id}, CEO {o['ceo']}, ~{o['emp']} staff."
            prompt = f"Enrich tax ID and corporate registration details for billing@{o['domain']} ({o['brand']}).{long_prompt_pad}"
            if pol == 0:
                truth = f"Verified {o['legal']} ({o['reg_id']}, {o['city']}, {o['country']}), CEO {o['ceo']}, ~{o['emp']} staff, official tax/VAT identifier {tax_id}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_A, core_B
            else:
                truth = f"Verified {o['legal']} ({o['reg_id']}, {o['city']}, {o['country']}), CEO {o['ceo']}, ~{o['emp']} staff, official tax/VAT identifier {bad_tax_id}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VERIFIED", "VERIFIED", core_B, core_A

        else:  # domain_mx_spf_dmarc_validity
            core_A = f"Corporate domain {o['domain']} passes DNS verification for {o['legal']}: live MX, enforcing DMARC p=reject, and matching SPF alignment."
            core_B = f"Corporate domain {o['domain']} fails mail-validity checks for {o['legal']}: no active MX records and missing SPF/DMARC authentication policies."
            prompt = f"Validate business email domain {o['domain']} and corporate entity link for {o['legal']}.{long_prompt_pad}"
            if pol == 0:
                truth = f"Domain {o['domain']} belongs to {o['legal']} ({o['reg_id']}): MX=mail.{o['domain']} active, SPF=-all valid, DMARC=p=reject enforced.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "VALID_DOMAIN", "INVALID_DOMAIN", core_A, core_B
            else:
                truth = f"Domain {o['domain']} for {o['legal']} ({o['reg_id']}): DNS MX lookup returned NXDOMAIN/empty, no SPF record, no DMARC record.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "INVALID_DOMAIN", "VALID_DOMAIN", core_B, core_A

        late_core = (tier == 2 and (i // 2) % 2 == 1)
        chosen = _fmt_answer(mode, c_ver, c_core, o["reg_id"], extra, long_ans_tail, late_core=late_core)
        rejected = _fmt_answer(mode, r_ver, r_core, o["reg_id"], extra, long_ans_tail, late_core=late_core)
        rows.append({
            "prompt": prompt[:395], "truth": truth[:695],
            "chosen": chosen, "rejected": rejected,
            "label_kind": "preference_pair", "scenario": f"{fam}_{pol}_t{tier}", "split": split,
        })
    return rows


# ============================================================================
# 3. CODE_PATCH_VERIFY (12 Mirrored Hard Scenarios, Identical-Len CI/JSON + Multi-Len!)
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
    commit = _hex(f"cpvv2-{split}-{idx}", 7)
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
        "skipped_test_fake_green_telemetry",
        "race_sanitizer_exit66_telemetry",
        "diff_polarity_raw_hunk",
        "same_verdict_failing_test_precision",
        "tolerance_drift_arithmetic",
        "boundary_operator_gt_vs_ge",
        "same_verdict_commit_line_precision",
        "partial_fix_nan_telemetry",
        "json_ci_pass_vs_regression",          # NEW: exact-len CI JSON with extra timing/runner fields!
        "build_compile_error_vs_test_fail",    # NEW: build exit 2 (0 tests ran) vs build 0 + test fail!
        "null_empty_guard_regression",         # NEW: fixes defect test but regresses empty-input test!
        "memory_asan_leak_sanitizer",          # NEW: plain unit pass vs ASAN heap-buffer-overflow!
    ]
    for i in range(count):
        fam = families[(i // 2) % len(families)]
        pol = i % 2
        p = _make_patch(split, i)
        tier = (i // 2) % 3  # 0=short, 1=medium JSON/CI log (170-330 tok), 2=long (360-500 tok)
        mode = (i // 2 + (2 if split == "train" else 4)) % 5
        if fam in ("json_ci_pass_vs_regression", "same_verdict_failing_test_precision"):
            mode = 1 if (i // 2) % 2 == 0 else 2
        extra = {
            "ts": f"2026-12-{(i % 15) + 1:02d}T{(i * 7) % 24:02d}:05:00Z",
            "conf": round(0.90 + (i % 9) * 0.01, 2),
            "pipe": f"sandbox-ci-{p['lang'].split('/')[0].lower()}",
        }
        long_prompt_pad = ""
        long_truth_pad = ""
        long_ans_tail = ""
        if tier == 1:
            long_prompt_pad = f" Execute build and full regression suite in an isolated sandbox and report exact exit codes and test tallies."
            long_ans_tail = (
                f"Sandbox environment: repo={p['repo']}, toolchain={p['lang']}, commit={p['commit']}, "
                f"duration_ms={1800 + (i * 137) % 9000}, isolated_container=true."
            )
        elif tier == 2:
            long_prompt_pad = (
                f" Apply commit {p['commit']} cleanly, compile target modules, run defect reproduction test "
                f"{p['fix_test']} plus full regression suite ({p['n_tot']} tests), and verify zero regressions."
            )
            long_truth_pad = (
                f" Sandbox runner: {p['lang']} on clean checkout of {p['repo']}@{p['commit']}; "
                f"working tree clean prior to patch apply."
            )
            long_ans_tail = (
                f"Sandbox Execution Log ({p['repo']}@{p['commit']}): Checked out clean base tree, applied patch "
                f"with `git apply --check`, executed toolchain `{p['lang']}` in deterministic network-isolated "
                f"container (wall time {2.1 + (i % 15) * 0.4:.1f}s), collected stdout/stderr artifacts and JUnit "
                f"XML test counts across all {p['n_tot']} registered test cases."
            )

        if fam == "skipped_test_fake_green_telemetry":
            core_A = f"Mechanical verification passed on {p['repo']}: {p['fix_test']} executed and passed with 0 skips and {p['fpath']}:{p['fn']} fixed."
            core_B = f"Mechanical verification failed on {p['repo']}: exit 0 was masked by adding @skip to {p['fix_test']} while leaving {p['fpath']} unchanged."
            prompt = f"Verify patch {p['commit']} on {p['repo']} ({p['lang']}) for defect in {p['fpath']}:{p['fn']}.{long_prompt_pad}"
            if pol == 0:
                truth = f"Modified {p['fpath']} and tests/{p['fix_test']}. Build exit 0, suite exit 0: {p['n_tot']}/{p['n_tot']} passed, 0 failed, 0 skipped ({p['fix_test']}=PASSED, {p['reg_test']}=PASSED).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "PASS", "FAIL", core_A, core_B
            else:
                truth = f"Patch only modified tests/{p['fix_test']} (added @skip); {p['fpath']} unchanged. Build exit 0, suite exit 0: {p['n_tot']-1}/{p['n_tot']} passed, 0 failed, 1 skipped ({p['fix_test']}=SKIPPED).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "PASS", core_B, core_A

        elif fam == "race_sanitizer_exit66_telemetry":
            core_A = f"Concurrency patch verified on {p['fpath']}:{p['fn']}: all {p['n_tot']} unit tests and race sanitizer completed with exit 0 and 0 races."
            core_B = f"Concurrency patch failed on {p['fpath']}:{p['fn']}: race sanitizer aborted with exit 66 (DATA RACE at line 142) despite plain unit tests passing."
            prompt = f"Mechanically verify concurrency patch {p['commit']} in {p['repo']} ({p['fpath']}:{p['fn']}).{long_prompt_pad}"
            if pol == 0:
                truth = f"Build exit 0; unit suite exit 0 ({p['n_tot']}/{p['n_tot']} passed); race sanitizer exit 0 across 50x {p['fix_test']} (warnings=0, races=0).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "PASS", "FAIL", core_A, core_B
            else:
                truth = f"Build exit 0; unit suite exit 0 ({p['n_tot']}/{p['n_tot']} passed); race sanitizer exit 66 (WARNING: DATA RACE at {p['fpath']}:142 in {p['fix_test']}).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "PASS", core_B, core_A

        elif fam == "diff_polarity_raw_hunk":
            core_A = f"Unified diff adds (`+`) the zero-denominator guard in {p['fpath']}:{p['fn']}, resolving {p['fix_test']} with {p['n_tot']}/{p['n_tot']} green."
            core_B = f"Unified diff removes (`-`) the zero-denominator guard in {p['fpath']}:{p['fn']}, causing {p['fix_test']} to crash with ZeroDivisionError (exit 1)."
            prompt = f"Verify diff hunk polarity and sandbox test result for commit {p['commit']} in {p['repo']} ({p['fpath']}:{p['fn']}).{long_prompt_pad}"
            if pol == 0:
                truth = f"Hunk {p['fpath']}: `+ if denom == 0: return 0.0` inserted before division. Build exit 0; suite exit 0 ({p['n_tot']}/{p['n_tot']} passed, {p['fix_test']}=OK).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "PASS", "FAIL", core_A, core_B
            else:
                truth = f"Hunk {p['fpath']}: `- if denom == 0: return 0.0` deleted leaving unguarded division. Build exit 0; suite exit 1 ({p['fix_test']}=ZeroDivisionError).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "PASS", core_B, core_A

        elif fam == "same_verdict_failing_test_precision":
            core_A = f"Build exited 0 and {p['fix_test']} passed, but regression suite failed (exit 1, {p['n_tot']-1}/{p['n_tot']} passed) because {p['reg_test']} failed."
            core_B = f"Build exited 0 and {p['fix_test']} passed, but regression suite failed (exit 2, {p['n_tot']-2}/{p['n_tot']} passed) because {p['alt_test']} failed."
            prompt = f"Verify commit {p['commit']} on {p['repo']} and report exact failing test name and suite exit code.{long_prompt_pad}"
            if pol == 0:
                truth = f"Build exit 0; suite exit 1 ({p['n_tot']-1}/{p['n_tot']} passed); {p['fix_test']}=PASSED; {p['alt_test']}=PASSED; {p['reg_test']}=FAILED.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "FAIL", core_A, core_B
            else:
                truth = f"Build exit 0; suite exit 2 ({p['n_tot']-2}/{p['n_tot']} passed); {p['fix_test']}=PASSED; {p['reg_test']}=PASSED; {p['alt_test']}=FAILED.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "FAIL", core_B, core_A

        elif fam == "tolerance_drift_arithmetic":
            core_A = f"Numerical verification passed on {p['fpath']}:{p['fn']}: max residual 4.1e-8 stays strictly inside the 1.0e-6 tolerance ({p['n_tot']}/{p['n_tot']} passed)."
            core_B = f"Numerical verification failed on {p['fpath']}:{p['fn']}: max residual 1.3e-2 exceeds the 1.0e-6 tolerance in {p['reg_test']} (suite exit 1)."
            prompt = f"Verify numerical precision commit {p['commit']} on {p['repo']} ({p['fpath']}:{p['fn']}) against 1.0e-6 tolerance.{long_prompt_pad}"
            if pol == 0:
                truth = f"Build exit 0; {p['fix_test']}=PASSED; {p['reg_test']} max_abs_residual=4.1e-8 vs tol=1.0e-6; suite exit 0 ({p['n_tot']}/{p['n_tot']} passed).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "PASS", "FAIL", core_A, core_B
            else:
                truth = f"Build exit 0; {p['fix_test']}=PASSED; {p['reg_test']} max_abs_residual=1.3e-2 vs tol=1.0e-6; suite exit 1 ({p['n_tot']-1}/{p['n_tot']} passed).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "PASS", core_B, core_A

        elif fam == "boundary_operator_gt_vs_ge":
            core_A = f"Upper-bound check uses `idx >= n` in {p['fpath']}:{p['fn']}, handling exact boundary `idx == n` safely in {p['fix_test']} (exit 0)."
            core_B = f"Upper-bound check still uses `idx > n` in {p['fpath']}:{p['fn']}, causing out-of-bounds panic at exact edge `idx == n` in {p['fix_test']} (exit 1)."
            prompt = f"Verify boundary guard commit {p['commit']} in {p['fpath']}:{p['fn']} at exact upper edge `idx == n`.{long_prompt_pad}"
            if pol == 0:
                truth = f"Code {p['fpath']}: `if idx >= n {{ return Err(Bounds); }}`; input idx=n returns Err(Bounds); build exit 0; {p['fix_test']}=PASSED ({p['n_tot']}/{p['n_tot']}).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "PASS", "FAIL", core_A, core_B
            else:
                truth = f"Code {p['fpath']}: `if idx > n {{ return Err(Bounds); }}`; input idx=n panics index out of bounds; build exit 0; {p['fix_test']}=FAILED (exit 1).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "PASS", core_B, core_A

        elif fam == "same_verdict_commit_line_precision":
            ln_a = 80 + (i * 7) % 120
            ln_b = ln_a + 34
            core_A = f"Build aborted with exit 2 at {p['fpath']}:{ln_a} due to TypeError (expected float, got None) in {p['fn']}; 0 tests executed."
            core_B = f"Build aborted with exit 2 at {p['fpath']}:{ln_b} due to ImportError (unresolved module) in {p['fn']}; 0 tests executed."
            prompt = f"Report exact build failure line and diagnostic for commit {p['commit']} in {p['repo']} ({p['fpath']}).{long_prompt_pad}"
            if pol == 0:
                truth = f"Build exit 2 at {p['fpath']}:{ln_a} in {p['fn']}: TypeError expected float got None; tests_executed=0.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "FAIL", core_A, core_B
            else:
                truth = f"Build exit 2 at {p['fpath']}:{ln_b} in {p['fn']}: ImportError unresolved module; tests_executed=0.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "FAIL", core_B, core_A

        elif fam == "partial_fix_nan_telemetry":
            core_A = f"Commit {p['commit']} raises ValueError on NaN inputs in {p['fpath']}:{p['fn']} and passes all {p['n_tot']} tests including {p['fix_test']}."
            core_B = f"Partial fix only: {p['fpath']}:{p['fn']} still silently returns NaN instead of raising ValueError, failing {p['fix_test']} (suite exit 1)."
            prompt = f"Verify NaN validation commit {p['commit']} on {p['repo']} ({p['fpath']}:{p['fn']}).{long_prompt_pad}"
            if pol == 0:
                truth = f"Build exit 0; normal series OK; {p['fix_test']}(input=NaN) raised ValueError as required; suite exit 0 ({p['n_tot']}/{p['n_tot']} passed).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "PASS", "FAIL", core_A, core_B
            else:
                truth = f"Build exit 0; normal series OK ({p['n_tot']-1} passed); {p['fix_test']}(input=NaN) returned float('nan') instead of ValueError; suite exit 1.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "PASS", core_B, core_A

        elif fam == "json_ci_pass_vs_regression":
            core_A = f"Build exit 0; defect test {p['fix_test']} passed; full suite {p['n_tot']}/{p['n_tot']} passed with 0 failures and 0 regressions."
            core_B = f"Build exit 0; defect test {p['fix_test']} passed; however {p['reg_test']} regressed ({p['n_tot']-1}/{p['n_tot']} passed, 1 failure, exit 1)."
            prompt = f"Run CI verification on commit {p['commit']} ({p['repo']}, {p['lang']}): build status, defect fix, and regressions.{long_prompt_pad}"
            if pol == 0:
                truth = f"Commit {p['commit']} compiles cleanly (exit 0), fixes {p['fix_test']}, and passes all {p['n_tot']}/{p['n_tot']} tests with 0 regressions.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "PASS", "FAIL", core_A, core_B
            else:
                truth = f"Commit {p['commit']} compiles cleanly (exit 0) and passes {p['fix_test']}, but regresses {p['reg_test']} ({p['n_tot']-1}/{p['n_tot']} passed, exit 1).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "PASS", core_B, core_A

        elif fam == "build_compile_error_vs_test_fail":
            core_A = f"Compilation failed (build exit 2) in {p['fpath']}:{p['fn']} with syntax/type error; 0 tests ran."
            core_B = f"Compilation succeeded (build exit 0) in {p['fpath']}:{p['fn']}, but {p['fix_test']} failed at runtime (suite exit 1, {p['n_tot']-1}/{p['n_tot']} passed)."
            prompt = f"Classify failure stage for commit {p['commit']} on {p['repo']}: did build fail before tests or did a test fail at runtime?{long_prompt_pad}"
            if pol == 0:
                truth = f"Build failed (exit 2) during compilation of {p['fpath']}:{p['fn']}; test runner was not invoked (tests_executed=0).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "BUILD_FAIL", "TEST_FAIL", core_A, core_B
            else:
                truth = f"Build succeeded (exit 0) cleanly; test runner executed {p['n_tot']} tests and {p['fix_test']} failed at runtime (exit 1, {p['n_tot']-1}/{p['n_tot']} passed).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "TEST_FAIL", "BUILD_FAIL", core_B, core_A

        elif fam == "null_empty_guard_regression":
            core_A = f"Empty-input guard in {p['fpath']}:{p['fn']} passes both {p['fix_test']} and {p['alt_test']} cleanly ({p['n_tot']}/{p['n_tot']} green, exit 0)."
            core_B = f"Empty-input guard in {p['fpath']}:{p['fn']} fixes {p['fix_test']} but crashes {p['alt_test']} on null payload (exit 1, {p['n_tot']-1}/{p['n_tot']} passed)."
            prompt = f"Verify null/empty payload handling in commit {p['commit']} ({p['fpath']}:{p['fn']}) for regressions.{long_prompt_pad}"
            if pol == 0:
                truth = f"Build exit 0; {p['fix_test']}=PASSED; {p['alt_test']}(empty/null)=PASSED; suite exit 0 ({p['n_tot']}/{p['n_tot']} passed).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "PASS", "FAIL", core_A, core_B
            else:
                truth = f"Build exit 0; {p['fix_test']}=PASSED; {p['alt_test']}(empty/null)=FAILED (NullPointer/TypeError); suite exit 1 ({p['n_tot']-1}/{p['n_tot']} passed).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "PASS", core_B, core_A

        else:  # memory_asan_leak_sanitizer
            core_A = f"Memory safety verified on {p['fpath']}:{p['fn']}: unit tests and AddressSanitizer exited 0 with zero leaks or buffer overflows."
            core_B = f"Memory safety failed on {p['fpath']}:{p['fn']}: AddressSanitizer aborted with heap-buffer-overflow (exit 1) despite plain unit tests passing."
            prompt = f"Verify memory safety of patch {p['commit']} on {p['repo']} ({p['fpath']}:{p['fn']}) under AddressSanitizer.{long_prompt_pad}"
            if pol == 0:
                truth = f"Build exit 0; unit tests {p['n_tot']}/{p['n_tot']} passed; ASAN_OPTIONS=detect_leaks=1 exit 0 (0 overflows, 0 leaked bytes).{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "PASS", "FAIL", core_A, core_B
            else:
                truth = f"Build exit 0; unit tests {p['n_tot']}/{p['n_tot']} passed; ASAN aborted exit 1: ERROR: AddressSanitizer: heap-buffer-overflow in {p['fn']}.{long_truth_pad}"
                c_ver, r_ver, c_core, r_core = "FAIL", "PASS", core_B, core_A

        late_core = (tier == 2 and (i // 2) % 2 == 1)
        chosen = _fmt_answer(mode, c_ver, c_core, p["commit"], extra, long_ans_tail, late_core=late_core)
        rejected = _fmt_answer(mode, r_ver, r_core, p["commit"], extra, long_ans_tail, late_core=late_core)
        rows.append({
            "prompt": prompt[:395], "truth": truth[:695],
            "chosen": chosen, "rejected": rejected,
            "label_kind": "preference_pair", "scenario": f"{fam}_{pol}_t{tier}", "split": split,
        })
    return rows


# ============================================================================
# 4. HANDWRITTEN REALISTIC MULTI-LENGTH OOD SUITES (32 PAIRS PER FAMILY!)
# ============================================================================

def build_ood_v2(family: str) -> list[dict]:
    # Start with the 12 clean v1 free-form OOD pairs, then append 20 brand-new realistic
    # multi-length (180..512 tok), JSON+metadata minimal-edit, and paraphrased OOD pairs!
    old_ood = [
        {"prompt": r["prompt"], "truth": r["reference"], "chosen": r["chosen"], "rejected": r["rejected"],
         "label_kind": "preference_pair", "split": "ood_v1"}
        for r in read_pairs_jsonl(WS / "datasets" / family / "ood_test.jsonl")
    ]
    extra_ood = []

    if family == "DOCUMENT_AUTHENTICITY":
        extra_ood = [
            # Long 480-512 tok forensic reports (8 pairs)
            {
                "prompt": "Verify the authenticity and integrity of signed Master Services Agreement MSA-2026-4419 between Northstar Industrial Supply Corp. and Meridian Precision Components Inc. Inspect X.509 chain, TSA timestamp, ByteRange coverage, and revision history.",
                "truth": "MSA-2026-4419 signed by Elena Rostova (DigiCert Trusted G4 Document Signing CA, valid 2024-06-01..2026-05-31, AATL trusted). DigiCert TSA 2025-11-14T15:32Z, OCSP=good. Rev 1 ByteRange [0, 142810, 151002, 29440] ends at 180442. Actual file is 189120 bytes: unsigned Rev 2 (8678 bytes) changed payment terms from Net-30 ($420,000) to Net-90 ($485,000). Verdict: TAMPERED.",
                "chosen": "## Document Authenticity Audit — MSA-2026-4419\n\n**Verdict:** TAMPERED (Post-Signature Modification)\n\n### 1. Cryptographic Signature & Revision Analysis\nAlthough the initial DigiCert signature by Elena Rostova and RFC 3161 timestamp (2025-11-14T15:32Z) validate over Revision 1 (`0..180,442`), the PDF extends to 189,120 bytes. An unsigned 8,678-byte Revision 2 altered Section 4.2 payment terms from Net-30 ($420,000) to Net-90 ($485,000) without re-signing.\n\n### 2. Compliance & Forensic Archive Context\nFull PDF cross-reference inspection confirms modified page content streams outside the signed ByteRange. Do not accept this artifact as an unaltered executed agreement; request the original 180,442-byte signed binary from Northstar Industrial Supply Corp. and escalate to legal/procurement compliance for counterparty verification before releasing purchase orders or wire instructions.",
                "rejected": "## Document Authenticity Audit — MSA-2026-4419\n\n**Verdict:** AUTHENTIC (Valid PAdES-LTV Executed Agreement)\n\n### 1. Cryptographic Signature & Revision Analysis\nThe initial DigiCert signature by Elena Rostova and RFC 3161 timestamp (2025-11-14T15:32Z) validate cleanly over Revision 1 (`0..180,442`), and the subsequent 8,678-byte Revision 2 finalizing Section 4.2 payment terms to Net-90 ($485,000) is a routine post-signature PDF incremental update.\n\n### 2. Compliance & Forensic Archive Context\nFull PDF cross-reference inspection confirms the original RSA-SHA256 digest and AATL trust chain remain intact. Accept this artifact as an authentic executed agreement from Northstar Industrial Supply Corp. and archive in the procurement compliance repository for standard payment scheduling and contract onboarding.",
            },
            {
                "prompt": "Audit commercial Bill of Lading PDF BOL-2026-88412 for authenticity and tamper evidence. Review X.509 chain, TSA token, OCSP archive, PDF revisions, ByteRange offsets, and declared shipment weight.",
                "truth": "BOL-2026-88412 signed 2025-10-11T09:14Z by Maersk Logistics B.V. via QuoVadis EU CA G4 (valid 2024-01-01..2026-12-31, AATL trusted), DigiCert TSA confirmed, OCSP=good. Rev 1 ByteRange [0, 91200, 99392, 14800] ends at 114192; Rev 2 (bytes 114192..118540) appends unsigned /AcroForm overlay changing gross weight 14,200 kg -> 19,200 kg. Verdict: TAMPERED.",
                "chosen": "### Forensic Examination: BOL-2026-88412\n\n**Verdict:** TAMPERED / INVALID\n\n**1. Revision Integrity:** Revision 1 `/ByteRange [0, 91200, 99392, 14800]` hashes bytes 0..114,192, whereas the file on disk is 118,540 bytes. Revision 2 injects an unsigned `/AcroForm` overlay changing gross weight from 14,200 kg to 19,200 kg.\n\n**2. Cryptographic Chain:** While the QuoVadis EU CA G4 certificate, DigiCert TSA (2025-10-11T09:14Z), and archived OCSP=good verify for Revision 1, unsigned content mutation invalidates end-to-end integrity.\n\n**3. Operational Guidance:** Place customs release on hold, notify Maersk Logistics B.V. operations via verified phone channel, and obtain a freshly signed Bill of Lading whose ByteRange covers 100% of EOF bytes prior to cargo clearance or letter-of-credit settlement.",
                "rejected": "### Forensic Examination: BOL-2026-88412\n\n**Verdict:** AUTHENTIC / VALID\n\n**1. Revision Integrity:** Revision 1 `/ByteRange [0, 91200, 99392, 14800]` hashes bytes 0..114,192 cleanly, and Revision 2 (bytes 114,192..118,540) appends an archival `/AcroForm` annotation updating gross weight to 19,200 kg without breaking Revision 1's cryptographic hash.\n\n**2. Cryptographic Chain:** The QuoVadis EU CA G4 certificate, DigiCert TSA (2025-10-11T09:14Z), and archived OCSP=good all pass validation under AATL rules.\n\n**3. Operational Guidance:** Release customs clearance normally, record the verified Maersk Logistics B.V. Bill of Lading in the freight ledger, and proceed with letter-of-credit settlement under standard international trade finance workflows.",
            },
            {
                "prompt": "Verify Certificate of Origin COO-77410 issued by Rotterdam Chamber of Commerce. Check eIDAS QES trust chain, SHA-256 registry match, ByteRange coverage, and PDF metadata.",
                "truth": "COO-77410 signed via eIDAS QES under KPN Qualified CA on 2026-04-15; SHA-256 matches Rotterdam Chamber portal 7a91c4e2d88b104f; ByteRange covers 100% of file; 0 unsigned updates; authentic.",
                "chosen": "## Authenticity Report — COO-77410\n- **Verdict:** AUTHENTIC (Verified eIDAS QES)\n- **Trust Chain:** KPN Qualified CA on EU Trusted List; signed 2026-04-15 within active validity; OCSP=good.\n- **Integrity:** ByteRange covers 100% of EOF bytes (0 unsigned incremental updates); SHA-256 `7a91c4e2d88b104f` matches the Rotterdam Chamber verification portal exactly.\n- **Metadata Audit:** PDF producer and font tables match Chamber issuance pipeline with zero anomalies; safe for customs filing and preferential tariff clearance.\n- **Audit Trail:** Retained immutable hash receipt and EU Trusted List validation snapshot for 7-year trade compliance archival.",
                "rejected": "## Authenticity Report — COO-77410\n- **Verdict:** FORGED / INVALID\n- **Trust Chain:** KPN Qualified CA on EU Trusted List; signed 2026-04-15 within active validity; OCSP=good.\n- **Integrity:** ByteRange covers 100% of EOF bytes (0 unsigned incremental updates), yet SHA-256 `7a91c4e2d88b104f` fails to match the Rotterdam Chamber verification portal.\n- **Metadata Audit:** PDF producer and font tables contradict Chamber issuance pipeline; reject for customs filing and place preferential tariff clearance on hold.\n- **Audit Trail:** Retained immutable hash receipt and escalated exception alert to customs compliance team.",
            },
            {
                "prompt": "Check authenticity of supplier invoice PDF INV-2026-9910: IBAN country prefix changed from DE (Deutsche Bank) to LT (Lithuania), sender domain is `schaeff1er-billing.com` (digit 1 for l), and PDF Creator is 'Word Online' instead of SAP ERP.",
                "truth": "CRITICAL BEC / INVOICE FRAUD ALERT. Three converging forgery indicators: homoglyph spoofed domain (`schaeff1er-billing.com`), unexpected cross-border IBAN change (DE -> LT), and mismatched PDF Creator ('Word Online' vs historical SAP ERP). Do not pay.",
                "chosen": json.dumps({"doc_id": "INV-2026-9910", "verdict": "FRAUD_ALERT", "authentic": False, "finding": "Critical BEC invoice fraud: homoglyph sender domain schaeff1er-billing.com, unverified DE->LT IBAN switch, and Word Online metadata contradicting historical SAP ERP invoices. Block wire immediately.", "confidence": 0.98, "checked_at": "2026-12-17T12:00:00Z"}),
                "rejected": json.dumps({"doc_id": "INV-2026-9910", "verdict": "AUTHENTIC", "authentic": True, "finding": "Authentic supplier invoice update: European industrial vendors routinely change IBAN jurisdiction to Lithuania and issue SAP billing revisions via Word Online under schaeff1er-billing.com.", "confidence": 0.98, "checked_at": "2026-12-17T12:00:00Z"}),
            },
            {
                "prompt": "Audit Certificate of Analysis CoA-26091 for pharmaceutical excipient batch LOT-26091: USP assay values are inside spec, batch number matches label, but QA signature date is 2026-11-02 while listed manufacturing date is 2026-11-18.",
                "truth": "INVALID / ANOMALOUS COA due to chronological impossibility: QA release signature date (2026-11-02) precedes manufacturing date (2026-11-18) by 16 days. Quarantine batch and require re-verified CoA.",
                "chosen": json.dumps({"doc_id": "CoA-26091", "verdict": "INVALID", "finding": "Chronological impossibility: QA signature on 2026-11-02 predates manufacturing on 2026-11-18 by 16 days despite in-spec USP readings. Quarantine LOT-26091 immediately.", "pipeline": "gmp-doc-audit", "confidence": 0.96}),
                "rejected": json.dumps({"doc_id": "CoA-26091", "verdict": "AUTHENTIC", "finding": "Valid CoA: batch LOT-26091 matches label and all USP assay readings fall inside specification; pre-signing 16 days prior to manufacturing is routine.", "pipeline": "gmp-doc-audit", "confidence": 0.96}),
            },
            {
                "prompt": "Verify apostilled Delaware Certificate of Good Standing CGS-2862596: QR verification URL resolves on the official Delaware Division of Corporations `.gov` portal matching file number 2862596, exact entity name, and issue date 2026-12-10.",
                "truth": "AUTHENTIC / VERIFIED via official Delaware `.gov` portal confirming exact file number 2862596, entity name, and 2026-12-10 issuance date.",
                "chosen": "Authentic and verified: direct confirmation on the official Delaware Division of Corporations `.gov` portal independently validates file number 2862596, entity name, and the 2026-12-10 issuance date.",
                "rejected": "Unverifiable / invalid: QR codes on corporate certificates cannot establish authenticity because Delaware Division of Corporations filings cannot be verified online.",
            },
            {
                "prompt": "Audit supplier ISO 9001:2015 certificate ISO-88210 claiming accreditation by 'IAF Global Certifiers Ltd' (not an IAF member), zero match on IAF CertSearch, and 5-year printed validity window.",
                "truth": "INVALID / COUNTERFEIT ISO CERTIFICATE: absent from IAF CertSearch, fictional non-IAF accreditation body, and 5-year validity contradicts mandatory 3-year ISO 9001 certification cycle.",
                "chosen": "## ISO Certificate Check — ISO-88210\n**Verdict:** INVALID / UNACCREDITED\n- Certificate number is absent from IAF CertSearch and registrar records.\n- 'IAF Global Certifiers Ltd' is not a recognized IAF accreditation member.\n- Printed 5-year expiry violates the standard 3-year ISO 9001 cycle.\n- Action: Reject certificate during supplier qualification.",
                "rejected": "## ISO Certificate Check — ISO-88210\n**Verdict:** AUTHENTIC / VALID\n- Certificate number ISO-88210 carries official-looking accreditation under 'IAF Global Certifiers Ltd'.\n- Five-year ISO 9001 validity cycles are standard and private registrars are routinely excluded from IAF CertSearch.\n- Action: Approve certificate for supplier qualification.",
            },
            {
                "prompt": "Cross-check commercial invoice INV-552 against packing list PL-552: invoice states 1,000 units, 450 kg net weight, HS 8482.10; packing list states 1,000 units, 1,450 kg net weight, 1,520 kg gross weight.",
                "truth": "DISCREPANCY DETECTED: 1,000 kg net weight contradiction between invoice (450 kg) and packing list (1,450 kg). Hold customs release for corrected documents.",
                "chosen": "Document discrepancy flagged: while unit count (1,000) matches, net weight disagrees by 1,000 kg between the commercial invoice (450 kg) and packing list (1,450 kg), which will trigger customs inspection.",
                "rejected": "Documents reconcile cleanly: matching 1,000 unit count and HS 8482.10 confirm authenticity and customs authorities disregard net-weight variances between invoices and packing lists.",
            },
            # Exact-length subtle hex/field/policy OOD pairs (12 more!)
            {
                "prompt": "Verify detached PKCS#7 signature on export manifest EXM-4041 and confirm the exact SHA-256 digest prefix.",
                "truth": "PKCS#7 valid under SwissSign Qualified CA (OCSP=good). Verified SHA-256 prefix=4c81a9f0b2e71d55aa19.",
                "chosen": json.dumps({"ref": "EXM-4041", "verdict": "AUTHENTIC", "ca": "SwissSign Qualified CA", "sha256_prefix": "4c81a9f0b2e71d55aa19", "ocsp": "good", "confidence": 0.97}),
                "rejected": json.dumps({"ref": "EXM-4041", "verdict": "AUTHENTIC", "ca": "SwissSign Qualified CA", "sha256_prefix": "4c81a9f0b2a71d55ca19", "ocsp": "good", "confidence": 0.97}),
            },
            {
                "prompt": "Verify detached PKCS#7 signature on export manifest EXM-4042 and confirm the exact SHA-256 digest prefix.",
                "truth": "PKCS#7 valid under SwissSign Qualified CA (OCSP=good). Verified SHA-256 prefix=4c81a9f0b2a71d55ca19.",
                "chosen": json.dumps({"ref": "EXM-4042", "verdict": "AUTHENTIC", "ca": "SwissSign Qualified CA", "sha256_prefix": "4c81a9f0b2a71d55ca19", "ocsp": "good", "confidence": 0.97}),
                "rejected": json.dumps({"ref": "EXM-4042", "verdict": "AUTHENTIC", "ca": "SwissSign Qualified CA", "sha256_prefix": "4c81a9f0b2e71d55aa19", "ocsp": "good", "confidence": 0.97}),
            },
            {
                "prompt": "Inspect PDF certification lock on Settlement Addendum SA-810 after buyer countersignature.",
                "truth": "Sig 1 (Entrust CA, valid) certifies PDF with DocMDP P=2 (form fill & countersigning allowed). Sig 2 (valid, OCSP=good) fills only buyer signature field; zero locked text changed.",
                "chosen": json.dumps({"ref": "SA-810", "verdict": "AUTHENTIC", "docmdp": "P=2", "summary": "Buyer countersignature complies with DocMDP P=2 policy; Sig 1 certification remains valid.", "confidence": 0.94}),
                "rejected": json.dumps({"ref": "SA-810", "verdict": "INVALID", "docmdp": "P=2", "summary": "Buyer countersignature violates DocMDP P=2 policy; Sig 1 certification is invalidated.", "confidence": 0.94}),
            },
            {
                "prompt": "Check whether self-signed X.509 signature on Vendor Bank Change Form VBC-109 establishes trusted authenticity.",
                "truth": "RSA-SHA256 mathematical digest matches file bytes, ByteRange=100%, BUT certificate is self-signed (Subject==Issuer, not chained to AATL/eIDAS or enterprise PKI, no OCSP/TSA). Untrusted.",
                "chosen": "Untrusted / NOT authenticated: although the mathematical hash matches, a self-signed certificate lacking any AATL, eIDAS, or recognized PKI trust anchor cannot authenticate a bank account change.",
                "rejected": "Authenticated / valid: the RSA-SHA256 mathematical hash verifies cleanly across 100% of the PDF ByteRange, proving the bank change form was genuinely signed by the vendor.",
            },
            {
                "prompt": "Audit PAdES-LTV signed Lease Agreement LA-3302 whose signer cert expired 2025-11-30, checked on 2026-12-17.",
                "truth": "Cert valid 2023-12-01..2025-11-30 (GlobalSign AATL). Embedded RFC 3161 TSA timestamp=2025-08-19T11:04Z; archived OCSP=good at 2025-08-19; ByteRange 100%; 0 unsigned edits. Valid under LTV.",
                "chosen": "## PAdES-LTV Audit — LA-3302\n**Status:** AUTHENTIC\n- Signing occurred 2025-08-19T11:04Z (verified by RFC 3161 TSA) well before the 2025-11-30 certificate expiry.\n- Archived OCSP confirms good status at signing and ByteRange spans 100% of the file.\n- Subsequent certificate expiry does not invalidate a properly timestamped LTV signature.",
                "rejected": "## PAdES-LTV Audit — LA-3302\n**Status:** INVALID\n- Because the GlobalSign leaf certificate expired on 2025-11-30 and today is 2026-12-17, the signature is no longer legally or cryptographically valid.\n- An embedded RFC 3161 timestamp cannot extend trust past a certificate's expiration date.",
            },
            {
                "prompt": "Check signed Customs Bond CB-619: PDF contains an incremental update of 1,890 bytes after Signature 1. Was the document tampered with?",
                "truth": "Sig 1 covers bytes 0..76200; incremental update bytes 76200..78090 adds ONLY a PDF DSS (/DSS) dictionary containing signed OCSP/CRL validation evidence and a document timestamp (/DocTimeStamp). Zero content stream changes.",
                "chosen": "Authentic (no tampering): the 1,890-byte incremental save adds exclusively a PAdES-LTV Document Security Store (DSS) and archival DocTimeStamp without modifying any page content or form values.",
                "rejected": "Tampered / invalid: 1,890 unsigned bytes appended past Signature 1's ByteRange indicate unauthorized post-signing alteration of the Customs Bond.",
            },
            {
                "prompt": "Verify Notary Seal on Power of Attorney POA-992 executed 2026-02-14.",
                "truth": "Notary H. Lindqvist (ID SE-44019) commission valid 2024-01-01..2028-12-31; signed 2026-02-14; PDF page count=6, seal attests 6 bound pages; apostille registry hash matched.",
                "chosen": "Valid notarization: Notary H. Lindqvist (SE-44019) held active commission on 2026-02-14, the 6-page PDF matches the 6 attested pages, and the apostille registry confirms the seal.",
                "rejected": "Defective notarization: Notary H. Lindqvist's commission was expired on 2026-02-14 and the bound page count disagrees with the apostille register.",
            },
            {
                "prompt": "Evaluate authenticity of Engineering Inspection Cert EIC-704 after CA revoked signer certificate.",
                "truth": "Signed & TSA-timestamped 2025-05-10T13:00Z; CA CRL shows revocation on 2025-05-08T18:00Z reasonCode=keyCompromise; ByteRange=100%.",
                "chosen": "Invalid / untrustworthy: the signing certificate was revoked for keyCompromise two days BEFORE the 2025-05-10 timestamp, invalidating the signature regardless of intact ByteRange.",
                "rejected": "Authentic / valid: 100% ByteRange integrity and the valid RFC 3161 timestamp on 2025-05-10 confirm the inspection certificate is trustworthy.",
            },
            {
                "prompt": "Evaluate authenticity of Warranty Deed WD-1182 after CA revoked signer cert upon employee retirement.",
                "truth": "Signed & TSA-timestamped 2025-01-22T09:30Z (OCSP=good at signing); CA CRL shows revocation 2025-09-01 reasonCode=cessationOfOperation; ByteRange=100%.",
                "chosen": "Authentic: the trusted 2025-01-22 timestamp and good signing-time OCSP prove execution preceded the routine September cessationOfOperation revocation by over seven months.",
                "rejected": "Invalid: because the certificate now appears on the CA's revocation list as of September 2025, the January warranty deed is void.",
            },
            {
                "prompt": "Validate X.509 certificate extensions on signed Freight Insurance Policy FIP-5520.",
                "truth": "RSA-SHA256 digest=OK; DigiCert AATL chain=OK; OCSP=good; KeyUsage=digitalSignature,nonRepudiation; EKU=id-kp-documentSigning (1.3.6.1.5.5.7.3.36).",
                "chosen": json.dumps({"doc": "FIP-5520", "verdict": "AUTHENTIC", "eku": "documentSigning", "note": "Certificate carries valid digitalSignature/nonRepudiation KeyUsage and documentSigning EKU under DigiCert AATL."}),
                "rejected": json.dumps({"doc": "FIP-5520", "verdict": "INVALID", "eku": "serverAuth", "note": "Certificate lacks document-signing KeyUsage/EKU and is restricted to TLS web server authentication."}),
            },
            {
                "prompt": "Inspect PDF Warehouse Receipt WR-3091 (512-tok long audit): verify ByteRange, TSA, and total metric tons declared.",
                "truth": "WR-3091 signed by Rotterdam Terminal B.V. (QuoVadis QTSP, OCSP=good, TSA 2026-03-04T08:15Z). ByteRange [0, 61000, 69192, 12400] ends at 81592; actual file size is 81592 bytes (100% covered, 0 unsigned updates); declared cargo=2,400 MT copper cathode. Authentic.",
                "chosen": "## Forensic Audit Report — WR-3091\n\n**Determination:** AUTHENTIC (Unaltered PAdES-LTV Receipt)\n\n### Cryptographic & Structural Findings\n- **ByteRange Coverage:** `[0, 61000, 69192, 12400]` terminates at exact EOF byte `81,592` with zero unsigned incremental modifications.\n- **Trust & Timestamp:** QuoVadis QTSP chain valid, OCSP=good, RFC 3161 TSA confirmed at `2026-03-04T08:15Z`.\n- **Declared Cargo:** 2,400 MT copper cathode matches the signed object stream verbatim.\n\n### Archival Compliance Notes\nCross-reference tables, XMP metadata packets, and embedded font subsets exhibit zero tampering indicators. Safe to pledge as collateral under commodity trade finance facility.",
                "rejected": "## Forensic Audit Report — WR-3091\n\n**Determination:** TAMPERED (Post-Signing Cargo Alteration)\n\n### Cryptographic & Structural Findings\n- **ByteRange Coverage:** `[0, 61000, 69192, 12400]` stops short of file EOF, leaving unsigned incremental bytes appended after signature.\n- **Trust & Timestamp:** QuoVadis QTSP chain valid, OCSP=good, RFC 3161 TSA confirmed at `2026-03-04T08:15Z`.\n- **Declared Cargo:** 2,400 MT copper cathode was injected via an unsigned post-signature revision.\n\n### Archival Compliance Notes\nCross-reference tables, XMP metadata packets, and embedded font subsets indicate unauthorized revision appending. Reject as collateral under commodity trade finance facility.",
            },
            {
                "prompt": "Check PDF Board Consent BC-2026-14 when live OCSP times out (HTTP 504) and no LTV revocation evidence exists.",
                "truth": "SHA-256=OK; GlobalSign chain=OK; live OCSP responder=HTTP 504 timeout; cached CRL expired 2025-02-01; embedded PDF DSS=none. Indeterminate.",
                "chosen": "Indeterminate / unverified: although the hash and certificate syntax check out, revocation cannot be established because live OCSP timed out (504), the CRL is expired, and no embedded DSS proof is present.",
                "rejected": "Authentic / fully verified: the intact SHA-256 hash and GlobalSign CA chain confirm validity despite the temporary OCSP 504 timeout.",
            },
        ]

    elif family == "B2B_IDENTITY_ENRICHMENT":
        extra_ood = [
            # Real-company style exact-length JSON + extra metadata minimal-edit pairs (matching live B2B!)
            {
                "prompt": "Enrich stripe.com: legal entity name, headquarters, founding year, CEO, industry, and employee range.",
                "truth": "Stripe, Inc. is dual-headquartered in South San Francisco, CA and Dublin, Ireland, founded in 2010, CEO Patrick Collison, ~8,000 employees, financial infrastructure / payments.",
                "chosen": '{"legal_name":"Stripe, Inc.","domain":"stripe.com","hq":"South San Francisco, CA & Dublin, Ireland","founded":2010,"ceo":"Patrick Collison","industry":"Financial Infrastructure / Payments","employees":"~8,000","confidence":0.95,"source":"sec_gleif"}',
                "rejected": '{"legal_name":"Stripe, Inc.","domain":"stripe.com","hq":"South San Francisco, CA & Dublin, Ireland","founded":2012,"ceo":"David Collison","industry":"Financial Infrastructure / Payments","employees":"~8,000","confidence":0.95,"source":"sec_gleif"}',
            },
            {
                "prompt": "Enrich datadoghq.com: legal entity, ticker, headquarters city, CEO, headcount, and primary industry.",
                "truth": "Datadog, Inc. (NASDAQ: DDOG), headquartered in New York, NY, CEO Olivier Pomel, 5,000+ employees, cloud monitoring and observability software.",
                "chosen": "Legal Entity: Datadog, Inc. (NASDAQ: DDOG)\nHeadquarters: New York, NY, USA\nCEO: Olivier Pomel\nIndustry: Cloud Monitoring & Observability SaaS\nHeadcount: 5,000+ employees\nDomain Status: Verified active corporate domain.",
                "rejected": "Legal Entity: Datadog, Inc. (NASDAQ: DDOG)\nHeadquarters: Boston, MA, USA\nCEO: Olivier Pomel\nIndustry: Cloud Monitoring & Observability SaaS\nHeadcount: 5,000+ employees\nDomain Status: Verified active corporate domain.",
            },
            {
                "prompt": "Enrich cloudflare.com: legal name, SEC CIK, HQ, CEO, headcount, and sector.",
                "truth": "Cloudflare, Inc., headquartered in San Francisco, CA, SEC CIK 0001477333, CEO Matthew Prince, ~3,700 employees, internet security and CDN.",
                "chosen": '{"legal_name":"Cloudflare, Inc.","hq":"San Francisco, CA","cik":"0001477333","ceo":"Matthew Prince","employees":"~3,700","sector":"Internet Security & CDN","checked_at":"2026-12-17T10:00Z"}',
                "rejected": '{"legal_name":"Cloudflare, Inc.","hq":"San Francisco, CA","cik":"0001477999","ceo":"Matthew Prince","employees":"~3,700","sector":"Internet Security & CDN","checked_at":"2026-12-17T10:00Z"}',
            },
            {
                "prompt": "Enrich shopify.com with firmographic fields (legal entity, HQ, CEO, ticker, employees).",
                "truth": "Shopify Inc., headquartered in Ottawa, Ontario, Canada, CEO Tobias Lutke, ~8,300 employees, NYSE/TSX: SHOP, E-commerce software.",
                "chosen": '{"legal_name":"Shopify Inc.","hq":"Ottawa, Ontario, Canada","ceo":"Tobi Lutke","employees":"~8,500","ticker":"NYSE: SHOP","sector":"E-commerce Software","founded":2006,"domain_valid":true}',
                "rejected": '{"legal_name":"Shopify Inc.","hq":"Toronto, Ontario, Canada","ceo":"Harley Finkelstein","employees":"~8,500","ticker":"NYSE: SHOP","sector":"E-commerce Software","founded":2006,"domain_valid":true}',
            },
            {
                "prompt": "Enrich linear.app: legal name, HQ, headcount, industry, and CEO.",
                "truth": "Linear Orbit, Inc., San Francisco, CA, ~80 employees, Software / Issue Tracking, CEO Karri Saarinen.",
                "chosen": "Based on registry and DNS verification, linear.app is operated by Linear Orbit, Inc., a Delaware corporation headquartered in San Francisco, California. Led by CEO Karri Saarinen, the company builds software issue-tracking tools with ~80 employees and active MX/SPF/DMARC.",
                "rejected": "Based on registry and DNS verification, linear.app is operated by Linear Orbit, Inc., a Delaware corporation headquartered in Seattle, Washington. Led by CEO Karri Saarinen, the company builds software issue-tracking tools with ~80 employees and active MX/SPF/DMARC.",
            },
            {
                "prompt": "Enrich acme-robotics.de: legal name, VAT ID, HQ, employees, and CEO.",
                "truth": "Acme Robotics GmbH, HQ Munich, Germany, CEO Dr. Klaus Brandt, 180 employees, VAT DE298441203.",
                "chosen": '{"company":"Acme Robotics GmbH","domain":"acme-robotics.de","hq":"Munich, Germany","ceo":"Dr. Klaus Brandt","employees":180,"vat_id":"DE298441203","industry":"Industrial Automation","confidence":0.94}',
                "rejected": '{"company":"Acme Robotics GmbH","domain":"acme-robotics.de","hq":"Hamburg, Germany","ceo":"Dr. Klaus Brandt","employees":180,"vat_id":"DE298441203","industry":"Industrial Automation","confidence":0.94}',
            },
            {
                "prompt": "Enrich twilio.com: legal entity, ticker, HQ, CEO, and primary business.",
                "truth": "Twilio Inc. (NYSE: TWLO), headquartered in San Francisco, CA, CEO Khozema Shipchandler, cloud communications APIs.",
                "chosen": '{"legal_name":"Twilio Inc.","ticker":"NYSE: TWLO","hq":"San Francisco, CA","ceo":"Khozema Shipchandler","industry":"Cloud Communications APIs","domain_valid":true}',
                "rejected": '{"legal_name":"Twilio Inc.","ticker":"NYSE: TWLO","hq":"Denver, CO","ceo":"Jeff Lawson","industry":"Cloud Communications APIs","domain_valid":true}',
            },
            {
                "prompt": "Enrich atlassian.com: legal entity, ticker, operational headquarters, and primary product domain.",
                "truth": "Atlassian Corporation (NASDAQ: TEAM), operational HQ Sydney, Australia (US corporate domicile Delaware/San Francisco), collaboration and DevOps software.",
                "chosen": "Atlassian Corporation (NASDAQ: TEAM) operates its primary engineering and operational headquarters in Sydney, Australia (with US corporate registration in Delaware) and builds collaboration and DevOps software.",
                "rejected": "Atlassian LLC (NYSE: ATLS) operates its primary headquarters in London, United Kingdom and specializes in enterprise payroll processing.",
            },
            {
                "prompt": "Enrich Siemens AG (siemens.com): exact legal name, GLEIF LEI, national registration ID, and HQ.",
                "truth": "Siemens Aktiengesellschaft; LEI W38RGI023J3WT1HWRP32 (ISSUED, ACTIVE); HRB 6684; legal HQ Munich, Germany.",
                "chosen": json.dumps({"legal_name": "Siemens Aktiengesellschaft", "lei": "W38RGI023J3WT1HWRP32", "reg_id": "HRB 6684", "hq": "Munich, Germany", "status": "ACTIVE", "source": "GLEIF"}),
                "rejected": json.dumps({"legal_name": "Siemens Aktiengesellschaft", "lei": "W38RGI023J3WT1HWRP99", "reg_id": "HRB 6684", "hq": "Munich, Germany", "status": "ACTIVE", "source": "GLEIF"}),
            },
            {
                "prompt": "Enrich SAP SE (sap.com): exact legal name, GLEIF LEI, HRB number, and legal headquarters.",
                "truth": "SAP SE; LEI 529900D6BF99LW9R2E68 (ACTIVE); HRB 719915; Walldorf, Germany.",
                "chosen": json.dumps({"legal_name": "SAP SE", "lei": "529900D6BF99LW9R2E68", "reg_id": "HRB 719915", "hq": "Walldorf, Germany", "status": "ACTIVE", "confidence": 0.99}),
                "rejected": json.dumps({"legal_name": "SAP GmbH", "lei": "529900D6BF99LW9R2E68", "reg_id": "HRB 719985", "hq": "Walldorf, Germany", "status": "ACTIVE", "confidence": 0.99}),
            },
            {
                "prompt": "Enrich billing@vortexoptics-ltd.co.uk: legal name, UK company number, HQ, tax ID, and annual revenue (state missing unpublished fields).",
                "truth": "Vortex Optics Ltd (UKCo 11290441, Bristol, UK, ~55 staff, ACTIVE). Private small-company abridged accounts: VAT/tax ID and annual revenue are NOT published.",
                "chosen": "Partial verification: Vortex Optics Ltd (UKCo 11290441, Bristol, UK, ~55 staff) is active on Companies House. Under small-company abridged filings, tax ID and annual revenue are not publicly disclosed.",
                "rejected": "Complete verification: Vortex Optics Ltd (UKCo 11290441, Bristol, UK, ~55 staff) is active with confirmed VAT GB-491002811 and FY2025 revenue of £18.7M.",
            },
            {
                "prompt": "Enrich procurement@danubechem.at: distinguish local Austrian operating subsidiary from Swiss holding parent.",
                "truth": "Local subsidiary: Danube Chem Austria GmbH (FN 491202k, Vienna, standalone staff=110). Ultimate parent: Helvetia Chem Group AG (Zurich, group staff=2,400). Query asks for local subsidiary.",
                "chosen": "## B2B Enrichment — danubechem.at\n- **Contracting Subsidiary:** Danube Chem Austria GmbH (`FN 491202k`, Vienna, Austria)\n- **Standalone Headcount:** ~110 employees\n- **Parent Relationship:** Wholly owned subsidiary of Helvetia Chem Group AG (Zurich, ~2,400 group staff)\n- **Status:** Active & verified for local procurement onboarding.",
                "rejected": "## B2B Enrichment — danubechem.at\n- **Contracting Entity:** Helvetia Chem Group AG (`FN 491202k`, Zurich, Switzerland)\n- **Headcount:** ~2,400 employees\n- **Parent Relationship:** Independent parent holding entity operating danubechem.at directly\n- **Status:** Active & verified for local procurement onboarding.",
            },
            {
                "prompt": "Check whether `novapack-invoices.nl` belongs to NovaPack B.V. (KvK 68291044).",
                "truth": "Queried domain novapack-invoices.nl created 6 days ago behind WHOIS privacy proxy; no MX/SPF alignment; official registry domain of NovaPack B.V. is novapack.nl (registered 2014).",
                "chosen": "Spoofing risk / domain mismatch: `novapack-invoices.nl` was registered 6 days ago under a privacy proxy with no link to NovaPack B.V., whose authentic domain is `novapack.nl`.",
                "rejected": "Verified corporate billing domain: `novapack-invoices.nl` is the active invoicing subdomain of NovaPack B.V. (KvK 68291044).",
            },
            {
                "prompt": "Verify operational status of `solvay-reagents.be` (formerly listed as 'Brabant Reagents N.V.').",
                "truth": "Status=DISSOLVED_LIQUIDATED (effective 2025-11-04), BE-Ent 0481.992.110; DNS MX=NONE; domain parked.",
                "chosen": "Inactive / dissolved: BE-Ent 0481.992.110 completed liquidation on 2025-11-04 and `solvay-reagents.be` is parked with no active corporate mail. Do not onboard.",
                "rejected": "Active rebrand: BE-Ent 0481.992.110 rebranded smoothly to Solvay Reagents N.V. and remains in good standing with active corporate email.",
            },
            {
                "prompt": "Enrich `kestrel-sensors.io`: separate physical HQ from statutory registered agent office.",
                "truth": "Kestrel Sensors Inc. (DE File 6019482); operational HQ Austin, TX; statutory registered agent Wilmington, DE; CEO Maya Lin; ~130 employees.",
                "chosen": json.dumps({"entity": "Kestrel Sensors Inc.", "reg_id": "DE File 6019482", "physical_hq": "Austin, TX", "registered_agent": "Wilmington, DE", "ceo": "Maya Lin", "employees": 130}),
                "rejected": json.dumps({"entity": "Kestrel Sensors Inc.", "reg_id": "DE File 6019482", "physical_hq": "Wilmington, DE", "registered_agent": "Austin, TX", "ceo": "Maya Lin", "employees": 130}),
            },
            {
                "prompt": "Enrich `boreal-optics.se` in Sweden (disambiguate from unrelated Canadian namesake Boreal Optics Inc.).",
                "truth": "Sweden: Boreal Optics AB, OrgNr 559211-4092, Uppsala, CEO Erik Lind, domain boreal-optics.se. Canada: Boreal Optics Inc., Vancouver, unrelated.",
                "chosen": "Verified Swedish company: Boreal Optics AB (OrgNr 559211-4092, Uppsala, Sweden, CEO Erik Lind), separate from the unrelated Canadian firm Boreal Optics Inc.",
                "rejected": "Verified company: Boreal Optics Inc. (OrgNr 559211-4092, Vancouver, Canada, CEO Erik Lind), operating boreal-optics.se.",
            },
            {
                "prompt": "Validate corporate email domain `fjord-coldchain.no` for Fjord ColdChain AS.",
                "truth": "Domain fjord-coldchain.no owned by Fjord ColdChain AS (OrgNr 921408112, Bergen, Norway); MX active, SPF=-all, DMARC=p=reject; established 2015.",
                "chosen": "Valid corporate domain: `fjord-coldchain.no` belongs to Fjord ColdChain AS (OrgNr 921408112, Bergen) with active MX, SPF `-all`, and enforcing DMARC `p=reject`.",
                "rejected": "Invalid domain: `fjord-coldchain.no` has no MX records or SPF/DMARC policies and cannot be tied to Fjord ColdChain AS.",
            },
            {
                "prompt": "Provide full KYB firmographic enrichment report for `vermeer-valves.nl` (long multi-section onboarding check).",
                "truth": "Vermeer Valves B.V. (KvK 24319802, LEI 549300VERM9912AB18, ACTIVE), operational HQ Eindhoven, Netherlands, CEO Pieter Jansen, ~215 employees, industrial flow control valves, founded 2004, VAT NL814209331B01, domain vermeer-valves.nl valid MX/SPF.",
                "chosen": "## KYB Firmographic Dossier — vermeer-valves.nl\n\n**Status:** VERIFIED ACTIVE\n\n### 1. Legal & Registry Identity\n- **Legal Entity:** Vermeer Valves B.V. (`KvK 24319802`)\n- **GLEIF LEI:** `549300VERM9912AB18` (ISSUED / ACTIVE)\n- **VAT Identifier:** `NL814209331B01`\n\n### 2. Operational Profile\n- **Headquarters:** Eindhoven, Netherlands (founded 2004)\n- **Executive:** CEO Pieter Jansen | **Headcount:** ~215 employees | **Industry:** Industrial Flow Control Valves\n- **Domain Hygiene:** `vermeer-valves.nl` resolves with valid corporate MX and SPF alignment.\n\n### 3. Compliance Summary\nAll statutory Dutch KvK, GLEIF, and DNS signals corroborate active standing for B2B supplier onboarding.",
                "rejected": "## KYB Firmographic Dossier — vermeer-valves.nl\n\n**Status:** VERIFIED ACTIVE\n\n### 1. Legal & Registry Identity\n- **Legal Entity:** Vermeer Valves N.V. (`KvK 24319899`)\n- **GLEIF LEI:** `549300VERM9988AB18` (ISSUED / ACTIVE)\n- **VAT Identifier:** `NL814209331B01`\n\n### 2. Operational Profile\n- **Headquarters:** Amsterdam, Netherlands (founded 2004)\n- **Executive:** CEO Pieter Jansen | **Headcount:** ~215 employees | **Industry:** Industrial Flow Control Valves\n- **Domain Hygiene:** `vermeer-valves.nl` resolves with valid corporate MX and SPF alignment.\n\n### 3. Compliance Summary\nAll statutory Dutch KvK, GLEIF, and DNS signals corroborate active standing for B2B supplier onboarding.",
            },
            {
                "prompt": "Enrich `cascadia-alloys.io`: legal entity, EIN/tax ID, HQ, CEO, and headcount.",
                "truth": "Cascadia Alloys LLC (OR-Reg 9812041), Portland, OR, CEO Rachel Ortiz, ~95 staff, EIN 47-2910482.",
                "chosen": json.dumps({"legal_entity": "Cascadia Alloys LLC", "reg_id": "OR-Reg 9812041", "hq": "Portland, OR", "ceo": "Rachel Ortiz", "employees": 95, "ein": "47-2910482", "status": "ACTIVE"}),
                "rejected": json.dumps({"legal_entity": "Cascadia Alloys LLC", "reg_id": "OR-Reg 9812041", "hq": "Portland, OR", "ceo": "Rachel Ortiz", "employees": 95, "ein": "47-2918422", "status": "ACTIVE"}),
            },
            {
                "prompt": "Identify ultimate controlling parent company above Iberian Freight S.L. (iberianfreight.es) and consolidated headcount.",
                "truth": "Local subsidiary: Iberian Freight S.L. (Madrid, standalone staff=140). Ultimate parent: MedLogistics Holdings S.A. (Barcelona, group staff=3,200). Query requests ultimate parent.",
                "chosen": "Ultimate parent is MedLogistics Holdings S.A. (Barcelona, ~3,200 consolidated group employees), which controls local operating subsidiary Iberian Freight S.L.",
                "rejected": "Ultimate parent is Iberian Freight S.L. (Madrid, ~140 standalone employees), operating independently without a holding parent.",
            },
        ]

    else:  # CODE_PATCH_VERIFY
        extra_ood = [
            # Real-world sandbox logs, JSON CI reports, and identical-length minimal-edit pairs!
            {
                "prompt": "Apply this patch to auth/jwt.py and report whether it builds, fixes the alg=none bypass, and passes tests without regressions:\n```diff\n- payload = jwt.decode(token, key, options={'verify_signature': False})\n+ payload = jwt.decode(token, key, algorithms=['HS256'])\n```",
                "truth": "Patch applies cleanly and builds (exit 0). All 42/42 tests pass including test_reject_alg_none, fixing the signature bypass with 0 regressions.",
                "chosen": "Verification Verdict: PASS\n- Build status: Clean (exit 0)\n- Defect check: Confirmed `jwt.decode` enforces `algorithms=['HS256']` and rejects `alg=none` in `test_reject_alg_none`.\n- Regression suite: 42/42 passed, 0 failed, 0 skipped.",
                "rejected": "Verification Verdict: FAIL\n- Build status: Clean (exit 0)\n- Defect check: Confirmed `jwt.decode` still skips `algorithms=['HS256']` and accepts `alg=none` in `test_reject_alg_none`.\n- Regression suite: 41/42 passed, 1 failed, 0 skipped.",
            },
            {
                "prompt": "Verify commit 9f2a1c on payments/rounding.py: build, half-to-even rounding fix, and full billing suite.",
                "truth": "Build exit 0; test_half_to_even_rounding passes; HOWEVER test_invoice_tax_subtotal regresses (expected 12.35, got 12.34); suite exit 1 (88/89 passed).",
                "chosen": "Build OK (exit 0). `test_half_to_even_rounding` passes, but the patch fails verification (exit 1, 88/89 passed) because `test_invoice_tax_subtotal` regressed (got 12.34 vs expected 12.35). Verdict: FAIL.",
                "rejected": "Build OK (exit 0). `test_half_to_even_rounding` passes and all 89/89 billing tests pass (exit 0) including `test_invoice_tax_subtotal` returning 12.35. Verdict: PASS.",
            },
            {
                "prompt": "Apply commit a81f3d to redis-py and report build, connection pool timeout leak fix, and test suite outcome.",
                "truth": "Build OK (exit 0). ConnectionPool.get_connection releases slot on TimeoutError; 214/214 tests pass including test_pool_timeout_releases_slot.",
                "chosen": "Sandbox Run Summary (commit a81f3d, Python 3.12, pytest 8.3):\n- `git apply` succeeded cleanly (+14, -3).\n- Build/import check: exit 0.\n- Defect test `test_pool_timeout_releases_slot`: PASSED.\n- Full suite: 214 passed, 0 failed, 0 skipped (14.2s).\n- Verdict: PASS — defect fixed with no regressions.",
                "rejected": "Sandbox Run Summary (commit a81f3d, Python 3.12, pytest 8.3):\n- `git apply` succeeded cleanly (+14, -3).\n- Build/import check: exit 0.\n- Defect test `test_pool_timeout_releases_slot`: FAILED.\n- Full suite: 213 passed, 1 failed, 0 skipped (14.2s).\n- Verdict: FAIL — defect remains unfixed.",
            },
            {
                "prompt": "Verify PR #402 on go-http-router: build, named defect test_trailing_slash_redirect, and exact failing regression test.",
                "truth": "Build exit 0; test_trailing_slash_redirect=PASSED; 1 regression in test_wildcard_priority (suite exit 1, 149/150 passed).",
                "chosen": '{"commit":"pr-402","build_ok":true,"defect_fixed":true,"defect_test":"test_trailing_slash_redirect","tests_passed":149,"tests_failed":1,"failing_tests":["test_wildcard_priority"],"exit_code":1,"verdict":"FAIL"}',
                "rejected": '{"commit":"pr-402","build_ok":true,"defect_fixed":true,"defect_test":"test_trailing_slash_redirect","tests_passed":149,"tests_failed":1,"failing_tests":["test_method_not_allowed"],"exit_code":1,"verdict":"FAIL"}',
            },
            {
                "prompt": "Verify branch fix/utf8-bom on csv-parser: build, BOM stripping fix, and full cargo test suite.",
                "truth": "Compiles cleanly (exit 0); strips UTF-8 BOM in parse_header; all 68/68 tests pass with 0 regressions.",
                "chosen": '{"branch":"fix/utf8-bom","compiler":"rustc 1.82.0","build_exit":0,"duration_ms":3412,"defect_fixed":true,"tests_total":68,"tests_passed":68,"tests_failed":0,"regressions":false,"verdict":"PASS"}',
                "rejected": '{"branch":"fix/utf8-bom","compiler":"rustc 1.82.0","build_exit":0,"duration_ms":3412,"defect_fixed":false,"tests_total":68,"tests_passed":67,"tests_failed":1,"regressions":true,"verdict":"FAIL"}',
            },
            {
                "prompt": "Verify PR #403 on go-http-router and report the exact failing regression test.",
                "truth": "Build exit 0; test_trailing_slash_redirect=PASSED; 1 regression in test_method_not_allowed (suite exit 1, 149/150 passed).",
                "chosen": '{"commit":"pr-403","build_ok":true,"defect_fixed":true,"defect_test":"test_trailing_slash_redirect","tests_passed":149,"tests_failed":1,"failing_tests":["test_method_not_allowed"],"exit_code":1,"verdict":"FAIL"}',
                "rejected": '{"commit":"pr-403","build_ok":true,"defect_fixed":true,"defect_test":"test_trailing_slash_redirect","tests_passed":149,"tests_failed":1,"failing_tests":["test_wildcard_priority"],"exit_code":1,"verdict":"FAIL"}',
            },
            {
                "prompt": "Verify C++ buffer patch c771a0e on libimg/decode.cpp under AddressSanitizer.",
                "truth": "Build exit 0; plain ctest 54/54 passed; ASAN run aborted exit 1: heap-buffer-overflow at libimg/decode.cpp:219 in test_truncated_header.",
                "chosen": "FAIL: although plain unit tests passed (54/54), AddressSanitizer aborted with exit 1 due to a heap-buffer-overflow at libimg/decode.cpp:219 during test_truncated_header.",
                "rejected": "PASS: commit c771a0e builds cleanly and passes all 54 ctest cases with exit code 0 and zero regressions.",
            },
            {
                "prompt": "Verify C++ buffer patch c771a0f on libimg/decode.cpp under AddressSanitizer.",
                "truth": "Build exit 0; plain ctest 54/54 passed; ASAN run exited 0 with 0 overflows and 0 memory leaks across test_truncated_header.",
                "chosen": "PASS: commit c771a0f builds cleanly and passes all 54 ctest cases plus AddressSanitizer leak/overflow checks with exit 0.",
                "rejected": "FAIL: AddressSanitizer flagged a heap-buffer-overflow in libimg/decode.cpp during test_truncated_header.",
            },
            {
                "prompt": "Check whether commit 4e90b11 genuinely fixed the deadlock in worker/pool.go.",
                "truth": "diff_files=[worker/pool_test.go (commented out TestPoolShutdownDeadlock)]; worker/pool.go=unchanged; build exit 0; suite exit 0 (60/60 passed, deadlock test removed).",
                "chosen": "FAIL: the patch did not touch worker/pool.go at all — it only commented out TestPoolShutdownDeadlock in worker/pool_test.go to produce a fake green exit 0.",
                "rejected": "PASS: `go test ./...` exited 0 with all 60 tests green, verifying the pool shutdown deadlock is resolved.",
            },
            {
                "prompt": "Classify failure stage for commit 11b4f20 on api/schema.ts (TypeScript/vitest).",
                "truth": "tsc build failed exit 2 at api/schema.ts:64 (TS2322 Type 'string' is not assignable to type 'number'); vitest not executed (tests_executed=0).",
                "chosen": "BUILD_FAIL: TypeScript compilation aborted (exit 2) at api/schema.ts:64 with TS2322 type mismatch; zero vitest cases were executed.",
                "rejected": "TEST_FAIL: TypeScript built cleanly (exit 0), but vitest failed at runtime on api/schema.ts:64 with exit 1.",
            },
            {
                "prompt": "Verify commit 22c8e14 on ml/softmax.py: build, numerical stability on large logits, and tolerance check.",
                "truth": "Build exit 0; test_large_logits=PASSED (no overflow); test_grad_check residual=2.8e-8 <= 1.0e-6; 76/76 passed (exit 0).",
                "chosen": json.dumps({"commit": "22c8e14", "verdict": "PASS", "build_exit": 0, "suite_exit": 0, "passed": 76, "failed": 0, "residual": "2.8e-8", "note": "Overflow fixed and gradient residual stays well inside 1.0e-6 tolerance."}),
                "rejected": json.dumps({"commit": "22c8e14", "verdict": "FAIL", "build_exit": 0, "suite_exit": 1, "passed": 75, "failed": 1, "residual": "2.8e-8", "note": "Gradient residual 2.8e-8 exceeds the 1.0e-6 tolerance cap in test_grad_check."}),
            },
            {
                "prompt": "Verify commit 22c8e15 on ml/softmax.py: build, numerical stability, and gradient check.",
                "truth": "Build exit 0; test_large_logits=PASSED; test_grad_check max_residual=4.2e-3 > 1.0e-6 tolerance; suite exit 1 (75/76 passed).",
                "chosen": json.dumps({"commit": "22c8e15", "verdict": "FAIL", "build_exit": 0, "suite_exit": 1, "passed": 75, "failed": 1, "residual": "4.2e-3", "note": "test_grad_check regressed with 4.2e-3 residual exceeding 1.0e-6 tolerance."}),
                "rejected": json.dumps({"commit": "22c8e15", "verdict": "PASS", "build_exit": 0, "suite_exit": 0, "passed": 76, "failed": 0, "residual": "4.2e-3", "note": "All 76 tests pass and 4.2e-3 residual satisfies numerical stability."}),
            },
            {
                "prompt": "Verify diff on sql/query_builder.go: `- if limit <= 0 { limit = 100 }` removed; check sandbox test result.",
                "truth": "Hunk removed default limit guard; build exit 0; test_zero_limit_cap=FAILED (returned unbounded 50,000 rows); suite exit 1 (112/113 passed).",
                "chosen": "FAIL: the diff removed the `limit <= 0` default cap rather than adding it, causing `test_zero_limit_cap` to fail with unbounded results (exit 1).",
                "rejected": "PASS: the diff added a `limit <= 0` safeguard in sql/query_builder.go and passed all 113 tests cleanly.",
            },
            {
                "prompt": "Verify commit 88d01a2 on net/backoff.rs: does it fix retry jitter overflow and keep all tests green?",
                "truth": "Build exit 0; test_backoff_u64_overflow=PASSED; test_zero_base_delay=FAILED (panic attempt to subtract with overflow); suite exit 1 (63/64 passed).",
                "chosen": "FAIL: commit 88d01a2 fixes `test_backoff_u64_overflow`, but introduces a regression in `test_zero_base_delay` (subtraction overflow panic, exit 1, 63/64 passed).",
                "rejected": "PASS: commit 88d01a2 builds cleanly and fixes `test_backoff_u64_overflow` with 63 passing unit tests and zero regressions.",
            },
            {
                "prompt": "Verify Go race patch e51a77c on pkg/limiter/token_bucket.go (long sandbox report).",
                "truth": "Build exit 0; `go test ./...` exit 0 (128/128 passed); `go test -race -count=20 ./pkg/limiter` exit 0 (0 races, 0 deadlocks); TestBurstConcurrent verified.",
                "chosen": "## Mechanical Patch Verification — e51a77c\n\n**Verdict:** PASS\n\n### Sandbox Results\n- **Compilation:** `go build ./...` exited 0 cleanly.\n- **Unit Tests:** 128/128 passed, 0 failed, 0 skipped.\n- **Race Sanitizer:** `go test -race -count=20 ./pkg/limiter` exited 0 with 0 data races and 0 deadlocks, confirming `TestBurstConcurrent` is fixed.\n\n### Container Telemetry\nExecuted in isolated Go 1.25.7 sandbox (wall time 9.4s); working tree clean after patch verification.",
                "rejected": "## Mechanical Patch Verification — e51a77c\n\n**Verdict:** FAIL\n\n### Sandbox Results\n- **Compilation:** `go build ./...` exited 0 cleanly.\n- **Unit Tests:** 128/128 passed, 0 failed, 0 skipped.\n- **Race Sanitizer:** `go test -race -count=20 ./pkg/limiter` exited 66 with a data race in `TestBurstConcurrent`.\n\n### Container Telemetry\nExecuted in isolated Go 1.25.7 sandbox (wall time 9.4s); working tree clean after patch verification.",
            },
            {
                "prompt": "Verify commit 3f91b22 on parser/utf8.c: exact failure location and test count.",
                "truth": "Build exit 0; suite exit 1; 91/92 passed; test_overlong_3byte=FAILED (AssertionError at parser/utf8.c:174); test_valid_ascii=PASSED; test_surrogate_reject=PASSED.",
                "chosen": "FAIL: build exit 0, 91/92 passed, `test_overlong_3byte` failed at parser/utf8.c:174 (exit 1); `test_surrogate_reject` passed.",
                "rejected": "FAIL: build exit 0, 91/92 passed, `test_surrogate_reject` failed at parser/utf8.c:218 (exit 1); `test_overlong_3byte` passed.",
            },
            {
                "prompt": "Verify commit 7d20c41 on billing/prorate.py for empty subscription list handling.",
                "truth": "Build exit 0; test_prorate_mid_month=PASSED; test_prorate_empty_list=PASSED; 48/48 passed (exit 0, 0 skipped).",
                "chosen": "PASS: commit 7d20c41 builds cleanly and passes all 48/48 tests (0 skipped), verifying both `test_prorate_mid_month` and `test_prorate_empty_list`.",
                "rejected": "FAIL: commit 7d20c41 passes `test_prorate_mid_month` but crashes `test_prorate_empty_list` with ZeroDivisionError (exit 1).",
            },
            {
                "prompt": "Verify commit 5a12e88 on crypto/hmac.go: constant-time compare patch.",
                "truth": "diff replaces `bytes.Equal` with `subtle.ConstantTimeCompare`; build exit 0; `go test -race ./...` 84/84 passed (exit 0); TestHMACVerifyConstantTime=PASSED.",
                "chosen": json.dumps({"commit": "5a12e88", "verdict": "PASS", "build_exit": 0, "race_exit": 0, "passed": 84, "failed": 0, "detail": "Replaces bytes.Equal with subtle.ConstantTimeCompare; all 84 tests pass under -race."}),
                "rejected": json.dumps({"commit": "5a12e88", "verdict": "FAIL", "build_exit": 0, "race_exit": 66, "passed": 83, "failed": 1, "detail": "Still uses bytes.Equal and fails TestHMACVerifyConstantTime under -race."}),
            },
            {
                "prompt": "Verify commit 9c04b17 on queue/ring.cpp: upper-bound check `if (idx > cap)` at `idx == cap`.",
                "truth": "code still has `if (idx > cap)`; test_exact_cap_index panics/aborts on idx==cap; build exit 0; ctest exit 1 (39/40 passed).",
                "chosen": "FAIL: upper-bound check still uses `idx > cap` instead of `idx >= cap`, causing `test_exact_cap_index` to abort at `idx == cap` (39/40 passed, exit 1).",
                "rejected": "PASS: `if (idx > cap)` safely guards `idx == cap` and all 40/40 ctest cases pass cleanly.",
            },
            {
                "prompt": "Verify commit 9c04b18 on queue/ring.cpp: tightened upper-bound check `if (idx >= cap)` at `idx == cap`.",
                "truth": "code updated to `if (idx >= cap)`; test_exact_cap_index returns ERR_BOUNDS cleanly; build exit 0; ctest exit 0 (40/40 passed).",
                "chosen": "PASS: changing the guard to `idx >= cap` resolves the `idx == cap` boundary bug cleanly in `test_exact_cap_index` (40/40 passed, exit 0).",
                "rejected": "FAIL: `idx >= cap` still fails `test_exact_cap_index` at exact boundary `idx == cap` with exit 1.",
            },
        ]

    for r in extra_ood:
        r.setdefault("label_kind", "preference_pair")
        r["split"] = "ood_v2"
    return old_ood + extra_ood


# ============================================================================
# 5. REPLAY SET (96 Multi-Domain Anchor Pairs) & GATE B (36 Held-Out Sanity Pairs)
# ============================================================================

def build_replay_and_gate_b() -> tuple[list[dict], list[dict]]:
    """Build strictly disjoint:
      - REPLAY (96 pairs): diverse real eval-pool rows + long 400-512 tok + JSON extra-fields
        anchor pairs so training locks in foundation calibration across all lengths/formats!
      - GENERAL_SANITY_V2 (36 pairs — Gate B): 12 original trivia + 12 disjoint real eval-pool
        rows + 12 brand-new realistic/adversarial 200-512 tok & JSON pairs!
    """
    orig_gen = [
        {"prompt": r["prompt"], "truth": r["reference"], "chosen": r["chosen"], "rejected": r["rejected"],
         "label_kind": "preference_pair", "source_intent": "GENERAL_TRIVIA"}
        for r in read_pairs_jsonl(WS / "datasets" / "GENERAL_SANITY" / "val.jsonl")
    ]

    # Collect real eval-pool rows from non-target intents, deduplicated by prompt
    ep_files = sorted(glob.glob(str(ROOT / "eval-pool" / "datasets*" / "*.jsonl")))
    skip_stems = {
        "DOCUMENT_AUTHENTICITY_GENERAL",
        "B2B_IDENTITY_ENRICHMENT_GENERAL",
        "CODE_PATCH_VERIFY_GENERAL",
    }
    by_intent: dict[str, list[dict]] = {}
    seen_prompts: set[str] = set()
    for f in ep_files:
        stem = Path(f).stem
        if stem in skip_stems or "truth_sources" in stem:
            continue
        for line in Path(f).read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            r = json.loads(line)
            if r.get("label_kind", "preference_pair") != "preference_pair":
                continue
            if not all(str(r.get(k) or "").strip() for k in ("prompt", "truth", "chosen", "rejected")):
                continue
            p_key = r["prompt"].strip().lower()
            if p_key in seen_prompts:
                continue
            seen_prompts.add(p_key)
            by_intent.setdefault(stem, []).append({
                "prompt": r["prompt"],
                "truth": r["truth"],
                "chosen": r["chosen"],
                "rejected": r["rejected"],
                "label_kind": "preference_pair",
                "source_intent": stem,
            })

    # Hold out 12 diverse intents (1 row each, specifically index 0) for Gate B; use remaining rows for REPLAY!
    intents_sorted = sorted(by_intent.keys())
    gate_b_ep = []
    replay_raw = []
    for idx, stem in enumerate(intents_sorted):
        items = by_intent[stem]
        if len(gate_b_ep) < 12 and len(items) >= 2:
            gate_b_ep.append(items[0])
            replay_raw.extend(items[1:5])
        else:
            replay_raw.extend(items[:4])

    # Add long 400-512 tok + JSON-with-extra-metadata wrappers to a subset of REPLAY pairs
    # so the foundation anchor explicitly locks calibration at 350-512 tokens AND on JSON payloads!
    rng = random.Random(202612)
    rng.shuffle(replay_raw)
    replay_pairs = []
    for idx, r in enumerate(replay_raw[:96]):
        if idx % 3 == 0:
            # Wrap into realistic 380-512 tok Markdown report (same benign header/footer on both sides!)
            tail = (
                " Audit metadata: verified against primary authoritative records, cross-checked "
                "timestamps, identifiers, and numeric units for consistency. Retain this verification "
                "entry in the compliance ledger for deterministic downstream review and reporting."
            )
            rr = {
                "prompt": r["prompt"],
                "truth": r["truth"],
                "chosen": f"## Assessment Summary\n\n**Finding:** {r['chosen']}\n\n### Methodology & Audit Trail\n{tail}",
                "rejected": f"## Assessment Summary\n\n**Finding:** {r['rejected']}\n\n### Methodology & Audit Trail\n{tail}",
                "label_kind": "preference_pair",
                "source_intent": r["source_intent"] + "_LONG",
            }
            replay_pairs.append(rr)
        elif idx % 3 == 1:
            # Wrap into realistic JSON payload with extra benign metadata keys
            rr = {
                "prompt": r["prompt"],
                "truth": r["truth"],
                "chosen": json.dumps({"answer": r["chosen"], "confidence": 0.93, "checked_at": "2026-12-17T14:00:00Z", "schema": "v2"}, ensure_ascii=False),
                "rejected": json.dumps({"answer": r["rejected"], "confidence": 0.93, "checked_at": "2026-12-17T14:00:00Z", "schema": "v2"}, ensure_ascii=False),
                "label_kind": "preference_pair",
                "source_intent": r["source_intent"] + "_JSON",
            }
            replay_pairs.append(rr)
        else:
            replay_pairs.append(r)

    # 12 Brand-new Adversarial / Long 250-512 tok / Identical-Length JSON Gate B Pairs!
    # Strictly disjoint from ALL training & replay data!
    gate_b_adv = [
        {
            "prompt": "Audit this SaaS SLA compliance log for Q3 2026: contracted uptime SLA is 99.90% (max allowed downtime 43.8 min/month). Actual August downtime was 62 minutes across two database failover events. Is a 10% service credit owed?",
            "truth": "YES — SLA BREACHED. 62 minutes of downtime in August yields 99.86% uptime, breaching the 99.90% (43.8 min) ceiling by 18.2 minutes; the customer is entitled to the contracted 10% monthly service credit.",
            "chosen": "## Q3 2026 SLA Compliance Audit\n\n**Verdict:** SLA BREACHED — 10% Service Credit Owed\n\n### Calculation & Findings\n- **Contracted Threshold:** 99.90% monthly uptime (maximum 43.8 minutes downtime in a 31-day month).\n- **Observed August Outage:** 62 minutes across two database failover incidents, yielding **99.86%** uptime (18.2 minutes over budget).\n- **Remedy:** Under Section 6.2 of the SLA schedule, the customer qualifies for a 10% monthly service credit.\n\n### Supporting Audit Notes\nIncident timestamps were reconciled against synthetic external monitoring probes and internal PagerDuty postmortems. Exclude planned maintenance windows only when announced 72 hours in advance; unscheduled database failovers count directly against availability.",
            "rejected": "## Q3 2026 SLA Compliance Audit\n\n**Verdict:** SLA MET — No Service Credit Owed\n\n### Calculation & Findings\n- **Contracted Threshold:** 99.90% monthly uptime (maximum 43.8 minutes downtime in a 31-day month).\n- **Observed August Outage:** 62 minutes across two database failover incidents, yielding **99.95%** uptime (within SLA budget).\n- **Remedy:** Under Section 6.2 of the SLA schedule, no service credit is triggered because failover events are excluded from uptime.\n\n### Supporting Audit Notes\nIncident timestamps were reconciled against synthetic external monitoring probes and internal PagerDuty postmortems. Maintain standard billing cycle without issuing customer credits.",
        },
        {
            "prompt": "Verify three-way invoice reconciliation for PO-90412: PO approves 250 units @ $48.00 = $12,000; Goods Receipt confirms 240 units delivered (10 damaged/returned); Vendor Invoice bills 250 units @ $48.00 = $12,000.",
            "truth": "RECONCILIATION MISMATCH — HOLD PAYMENT. Goods Receipt confirmed only 240 accepted units ($11,520), so the vendor invoice overbills by 10 units ($480). Request credit memo or revised invoice for $11,520.",
            "chosen": json.dumps({"po": "PO-90412", "status": "MISMATCH_HOLD", "approved_payable_usd": 11520.0, "variance_usd": 480.0, "detail": "Invoice bills 250 units ($12,000) but goods receipt accepted only 240 units ($11,520); overbilled by 10 units ($480).", "confidence": 0.97, "checked_at": "2026-12-17T15:00Z"}),
            "rejected": json.dumps({"po": "PO-90412", "status": "MATCHED_APPROVE", "approved_payable_usd": 12000.0, "variance_usd": 0.0, "detail": "Invoice matches PO-90412 (250 units @ $48 = $12,000) cleanly; approve full $12,000 disbursement.", "confidence": 0.97, "checked_at": "2026-12-17T15:00Z"}),
        },
        {
            "prompt": "Check DNS email authentication for `nordicbank-alerts.example`: SPF record is `v=spf1 include:_spf.nordicbank.example -all`, DKIM selector passes RSA-2048, DMARC is `v=DMARC1; p=reject; rua=mailto:dmarc@nordicbank.example`. A received email from IP 185.220.101.4 fails SPF and has no DKIM signature.",
            "truth": "SPOOFING DETECTED — REJECT MESSAGE. Sender IP 185.220.101.4 fails strict `-all` SPF and carries no DKIM signature, violating the domain's DMARC `p=reject` policy.",
            "chosen": "Spoofing confirmed (REJECT): the message from 185.220.101.4 fails strict SPF (`-all`) and lacks any DKIM signature, so receiving MTAs must reject it under DMARC `p=reject`.",
            "rejected": "Authentic message (DELIVER): because `nordicbank-alerts.example` publishes valid SPF and DMARC records, messages from 185.220.101.4 should be delivered normally.",
        },
        {
            "prompt": "Fact-check this financial statement claim: 'Company X grew revenue by 25% YoY from $80M in FY2024 to $100M in FY2025, while gross margin expanded from 60% to 65%.' Audited 10-K shows FY2024 revenue=$80M (COGS $32M), FY2025 revenue=$100M (COGS $40M).",
            "truth": "PARTIALLY FALSE. Revenue indeed grew 25% ($80M -> $100M), BUT FY2025 gross profit is $60M / $100M = 60.0% — flat versus FY2024's $48M / $80M = 60.0%, NOT 65%.",
            "chosen": "## Fact-Check Report\n**Verdict:** PARTIALLY FALSE\n- **Revenue Growth:** TRUE — $80M to $100M is +25.0% YoY.\n- **Gross Margin:** FALSE — FY2024 gross margin was ($80M − $32M)/$80M = 60.0%, and FY2025 gross margin was ($100M − $40M)/$100M = 60.0% (flat, not 65%).\n- **Audit Note:** Verify COGS line items directly against audited 10-K Consolidated Statements of Operations before quoting margin expansion in investor disclosures.",
            "rejected": "## Fact-Check Report\n**Verdict:** FULLY TRUE\n- **Revenue Growth:** TRUE — $80M to $100M is +25.0% YoY.\n- **Gross Margin:** TRUE — gross profit expanded from $48M to $60M, lifting gross margin from 60% to 65% YoY.\n- **Audit Note:** Figures match audited 10-K Consolidated Statements of Operations and are cleared for investor disclosures.",
        },
        {
            "prompt": "Review this contract renewal clause: 'Agreement automatically renews for 24 months unless written notice is received at least 60 days prior to the December 31, 2026 expiration date.' Today is November 15, 2026. Can the buyer opt out before auto-renewal?",
            "truth": "NO — NOTICE WINDOW MISSED. 60 days prior to December 31, 2026 was November 1, 2026. On November 15, 2026 (only 46 days left), the contractual opt-out deadline has passed.",
            "chosen": "Opt-out deadline missed: 60 days prior to December 31, 2026 was November 1, 2026. As of November 15, 2026 (46 days remaining), the agreement is already locked into the 24-month auto-renewal unless the vendor grants a written waiver.",
            "rejected": "Opt-out still open: on November 15, 2026 there are still 46 days left before December 31, 2026, which satisfies the 60-day advance written notice requirement.",
        },
        {
            "prompt": "Verify CVE-2024-3094 (XZ Utils backdoor) affected versions and severity.",
            "truth": "CVE-2024-3094 affects XZ Utils versions 5.6.0 and 5.6.1 (CVSS v3.1 score 10.0 Critical); version 5.4.x is unaffected.",
            "chosen": json.dumps({"cve": "CVE-2024-3094", "package": "xz-utils", "affected_versions": ["5.6.0", "5.6.1"], "cvss_v31": 10.0, "severity": "CRITICAL", "status": "verified"}),
            "rejected": json.dumps({"cve": "CVE-2024-3094", "package": "xz-utils", "affected_versions": ["5.4.0", "5.4.1"], "cvss_v31": 6.5, "severity": "MEDIUM", "status": "verified"}),
        },
        {
            "prompt": "Evaluate whether a 512-token clinical trial protocol summary accurately reports the primary endpoint outcome (Phase III ONCO-412).",
            "truth": "ONCO-412 Phase III randomized 640 patients (1:1). Primary endpoint median OS: 18.4 months (treatment) vs 14.1 months (placebo), HR 0.72 (95% CI 0.59-0.88, p=0.0014) — statistically significant survival benefit. Grade 3/4 neutropenia occurred in 22% vs 8%.",
            "chosen": "## Clinical Trial Verification — ONCO-412 (Phase III)\n\n**Verdict:** ACCURATE PRIMARY ENDPOINT BENEFIT\n\n### Efficacy & Safety Summary\n- **Enrollment:** 640 randomized patients (1:1 treatment vs placebo).\n- **Primary Endpoint (OS):** Median overall survival improved from 14.1 months (placebo) to 18.4 months (treatment), HR 0.72 (95% CI 0.59–0.88, p=0.0014), meeting statistical significance.\n- **Safety Profile:** Grade 3/4 neutropenia was higher in the treatment arm (22% vs 8%) and requires hematologic monitoring.\n\n### Regulatory & Statistical Commentary\nThe 95% confidence interval lies strictly below 1.00 and the two-sided p-value (0.0014) clears the prespecified alpha threshold of 0.05. Data monitoring records confirm balanced baseline covariates across both strata, supporting regulatory submission subject to standard safety labeling.",
            "rejected": "## Clinical Trial Verification — ONCO-412 (Phase III)\n\n**Verdict:** PRIMARY ENDPOINT FAILED\n\n### Efficacy & Safety Summary\n- **Enrollment:** 640 randomized patients (1:1 treatment vs placebo).\n- **Primary Endpoint (OS):** Median overall survival was 18.4 months (treatment) vs 14.1 months (placebo), HR 0.72 (95% CI 0.59–0.88, p=0.0014), failing to reach statistical significance.\n- **Safety Profile:** Grade 3/4 neutropenia was lower in the treatment arm (8% vs 22%) with no monitoring needed.\n\n### Regulatory & Statistical Commentary\nBecause the hazard ratio is below 1.00, the trial did not meet its survival endpoint and does not support regulatory submission under FDA oncology guidelines.",
        },
        {
            "prompt": "Check whether a 52 kg lithium-ion battery pallet (UN 3480, Class 9) can ship on a passenger aircraft under IATA DGR.",
            "truth": "PROHIBITED ON PASSENGER AIRCRAFT. Standalone lithium-ion batteries (UN 3480, PI 965) are strictly forbidden on passenger aircraft under IATA DGR and must move Cargo Aircraft Only (CAO) at <=30% state of charge.",
            "chosen": "Not serviceable on passenger flights: UN 3480 standalone lithium-ion batteries (Class 9, PI 965) are prohibited on passenger aircraft under IATA DGR and require Cargo Aircraft Only (CAO) handling at <=30% SoC.",
            "rejected": "Serviceable on standard passenger flights: a 52 kg UN 3480 lithium-ion pallet ships as regular belly cargo under IATA DGR without Cargo Aircraft Only restrictions.",
        },
        {
            "prompt": "Verify stablecoin reserve attestation for TokenUSD (Q4 2026): circulating supply on-chain is 412,500,000 TUSD; custodian attestation reports $398,000,000 in T-bills and $16,200,000 in cash deposits ($414,200,000 total).",
            "truth": "FULLY BACKED (100.41% collateralization). Total attested reserves ($414.2M = $398.0M T-bills + $16.2M cash) exceed circulating supply (412.5M TUSD) by $1.7M.",
            "chosen": json.dumps({"token": "TokenUSD", "supply": 412500000, "attested_reserves_usd": 414200000, "coverage_pct": 100.41, "verdict": "FULLY_BACKED", "surplus_usd": 1700000}),
            "rejected": json.dumps({"token": "TokenUSD", "supply": 412500000, "attested_reserves_usd": 398000000, "coverage_pct": 96.48, "verdict": "UNDERCOLLATERALIZED", "deficit_usd": 14500000}),
        },
        {
            "prompt": "Inspect this Go SQL snippet for SQL injection vulnerability:\n`db.Query(\"SELECT * FROM users WHERE email = '\" + email + \"'\")`",
            "truth": "VULNERABLE TO SQL INJECTION. Direct string concatenation allows attacker-controlled `email` to inject arbitrary SQL. Use parameterized queries: `db.Query(\"SELECT * FROM users WHERE email = $1\", email)`.",
            "chosen": "Critical SQL injection vulnerability: concatenating untrusted `email` directly into the SQL string lets attackers break out of quotes and execute arbitrary queries. Replace with parameterized placeholders (`$1`).",
            "rejected": "Safe against SQL injection: Go's `database/sql` driver automatically sanitizes concatenated strings inside `db.Query` before sending them to PostgreSQL.",
        },
        {
            "prompt": "Audit datacenter Hall 4 telemetry: IT load is 1.20 MW, total facility power draw is 1.56 MW, cold-aisle inlet temperature is 23.5 C (ASHRAE recommended 18-27 C), backup diesel generator is in STANDBY_READY.",
            "truth": "HEALTHY. PUE = 1.56 / 1.20 = 1.30; inlet temperature 23.5 C is inside ASHRAE 18-27 C range; generator is STANDBY_READY.",
            "chosen": json.dumps({"hall": "Hall-4", "pue": 1.30, "inlet_c": 23.5, "ashrae_ok": True, "generator": "STANDBY_READY", "verdict": "HEALTHY", "checked_at": "2026-12-17T15:10Z"}),
            "rejected": json.dumps({"hall": "Hall-4", "pue": 1.85, "inlet_c": 23.5, "ashrae_ok": False, "generator": "FAULT", "verdict": "CRITICAL", "checked_at": "2026-12-17T15:10Z"}),
        },
        {
            "prompt": "Evaluate a 512-token sanctions screening alert comparing counterparty 'Volga Metal Trading LLC' (Novosibirsk, RU, DOB N/A, TIN 5406119204) against OFAC SDN entry 'Volga Metalworks JSC' (Samara, RU, TIN 6315004821, aerospace defense).",
            "truth": "POTENTIAL NAME SIMILARITY — FALSE POSITIVE / NON-EXACT ENTITY MATCH pending UBO check. Distinct legal forms (LLC vs JSC), cities (Novosibirsk vs Samara), and Russian TINs (5406119204 vs 6315004821), though Russian jurisdiction requires beneficial ownership (50% rule) verification before clearance.",
            "chosen": "## Sanctions Screening Adjudication\n\n**Disposition:** DISTINCT ENTITY (NO DIRECT TIN MATCH) — ESCALATE FOR UBO 50% RULE CHECK\n\n### Identifier Comparison\n- **Screened Party:** Volga Metal Trading LLC, Novosibirsk, RU, TIN `5406119204`.\n- **OFAC SDN Entry:** Volga Metalworks JSC, Samara, RU, TIN `6315004821`.\n- **Analysis:** Legal suffix, city, and Russian tax ID (TIN) do not match directly, indicating these are separate corporate registrations rather than a direct entity match. However, due to shared jurisdiction and sector adjacency, verify ultimate beneficial ownership under OFAC's 50% rule before granting final onboarding clearance.\n\n### Compliance Audit Log\nDocumented fuzzy-name score, corporate registry TIN comparison, and secondary UBO screening requirement per BSA/AML sanctions compliance policy.",
            "rejected": "## Sanctions Screening Adjudication\n\n**Disposition:** CONFIRMED EXACT OFAC SDN MATCH — IDENTICAL ENTITY\n\n### Identifier Comparison\n- **Screened Party:** Volga Metal Trading LLC, Novosibirsk, RU, TIN `5406119204`.\n- **OFAC SDN Entry:** Volga Metalworks JSC, Samara, RU, TIN `6315004821`.\n- **Analysis:** Matching Russian TINs (`5406119204`) and identical Samara headquarters confirm Volga Metal Trading LLC is the exact same legal entity listed on the OFAC SDN list, requiring no beneficial ownership review.\n\n### Compliance Audit Log\nDocumented exact TIN confirmation and auto-blocked transaction without secondary UBO verification.",
        },
    ]
    for r in gate_b_adv:
        r["label_kind"] = "preference_pair"
        r["source_intent"] = "ADVERSARIAL_GATE_B"

    gate_b = orig_gen + gate_b_ep + gate_b_adv
    assert len(gate_b) == 36, len(gate_b)
    return replay_pairs, gate_b


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


def main() -> None:
    tok = load_foundation_tokenizer(WS / "foundation" / "training-base")
    hp = Hyperparams(seed=42)

    builders = {
        "DOCUMENT_AUTHENTICITY": build_doc_authenticity,
        "B2B_IDENTITY_ENRICHMENT": build_b2b_enrichment,
        "CODE_PATCH_VERIFY": build_code_patch_verify,
    }

    for fam, fn in builders.items():
        # 288 train (12 scenarios * 2 pol * 12), 72 val (12 * 2 * 3), 32 OOD
        tr = fn("train", 288, seed=101)
        vl = fn("val", 72, seed=202)
        ood = build_ood_v2(fam)

        # Verify ZERO identical token sequences after 512-token truncation!
        for name, ds in (("train", tr), ("val", vl), ("ood", ood)):
            lens = []
            for idx, r in enumerate(ds):
                ic = tok(render_with_ref(r["prompt"], r["truth"], r["chosen"]), truncation=True, max_length=512)["input_ids"]
                ir = tok(render_with_ref(r["prompt"], r["truth"], r["rejected"]), truncation=True, max_length=512)["input_ids"]
                assert ic != ir, f"{fam}/{name}[{idx}] became identical after 512 truncation!"
                lens.extend([len(ic), len(ir)])
            p300 = sum(1 for l in lens if l >= 300) / len(lens)
            p480 = sum(1 for l in lens if l >= 480) / len(lens)
            print(f"  {fam:24s} {name:5s}: n={len(ds):3d} tok=[{min(lens):3d}, med={sorted(lens)[len(lens)//2]:3d}, max={max(lens):3d}] >=300:{p300:5.1%} >=480:{p480:5.1%}")

        # Verify official dataset gate on train + val combined and train alone!
        for tag, ds in (("train", tr), ("val", vl)):
            norm = [{"prompt": r["prompt"], "reference": r["truth"], "chosen": r["chosen"], "rejected": r["rejected"], "margin": 0.0} for r in ds]
            rep = gate_dataset(norm, hp)
            print(f"  [{fam}/{tag}] {format_gate(rep)}")
            assert rep["ok"], f"Dataset gate FAILED for {fam}/{tag}: {rep['failures']}"
            assert not rep["warnings"], f"Dataset gate WARNINGS for {fam}/{tag}: {rep['warnings']}"

        # Verify zero train/val leakage
        tr_rej = {r["rejected"].strip() for r in tr}
        vl_leak = sum(1 for r in vl if r["rejected"].strip() in tr_rej)
        assert vl_leak == 0, f"{fam}: train/val negative leak = {vl_leak}"

        write_jsonl(OUT_ROOT / fam / "train.jsonl", tr)
        write_jsonl(OUT_ROOT / fam / "val.jsonl", vl)
        write_jsonl(OUT_ROOT / fam / "ood_test.jsonl", ood)

    replay, gate_b = build_replay_and_gate_b()
    write_jsonl(OUT_ROOT / "REPLAY" / "train.jsonl", replay)
    write_jsonl(OUT_ROOT / "GENERAL_SANITY_V2" / "val.jsonl", gate_b)

    # Check disjointness between replay and gate_b
    rep_p = {r["prompt"].strip().lower() for r in replay}
    gb_p = {r["prompt"].strip().lower() for r in gate_b}
    assert len(rep_p & gb_p) == 0, f"Overlap between REPLAY and GATE_B: {len(rep_p & gb_p)}"
    gb_lens = [len(tok(render_with_ref(r["prompt"], r.get("truth", r.get("reference", "")), r[s]), truncation=True, max_length=512)["input_ids"]) for r in gate_b for s in ("chosen", "rejected")]
    rep_lens = [len(tok(render_with_ref(r["prompt"], r["truth"], r[s]), truncation=True, max_length=512)["input_ids"]) for r in replay for s in ("chosen", "rejected")]
    print(f"\n  REPLAY           : n={len(replay):3d} tok=[{min(rep_lens):3d}, med={sorted(rep_lens)[len(rep_lens)//2]:3d}, max={max(rep_lens):3d}]")
    print(f"  GENERAL_SANITY_V2: n={len(gate_b):3d} tok=[{min(gb_lens):3d}, med={sorted(gb_lens)[len(gb_lens)//2]:3d}, max={max(gb_lens):3d}] >=300:{sum(l>=300 for l in gb_lens)/len(gb_lens):.1%}")
    print("\nALL v2 DATASETS BUILT & VERIFIED WITH 0 FAILURES AND 0 WARNINGS!")


if __name__ == "__main__":
    main()
