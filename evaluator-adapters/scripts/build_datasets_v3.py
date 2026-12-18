#!/usr/bin/env python3
"""Build v3 TRUE COUNTERFACTUAL-MIRRORED, cross-format, zero-shortcut datasets for
Telegraph Season II Part 2 Track 2 MiniCheck-DeBERTa-v3-Large (`lora-v2`) adapters:

  1. VULNERABILITY_TRIAGE (640 train, 120 val, 120 hard OOD)  [Incumbent #1439: 66.7%, Fnd: 40.7%]
  2. ROUTE_ETA            (640 train, 120 val, 120 hard OOD)  [Incumbent #1102: 65.5%, Fnd: 48.3%]
  3. CODE_PATCH_VERIFY    (640 train, 120 val, 120 hard OOD)  [ZERO CHAMPION,       Fnd: 65.4%]
  4. REPLAY_V3            (200 cross-domain, multi-format calibration pairs)
  5. GENERAL_SANITY_V3    (120 held-out multi-domain + adversarial cross-format Gate B pairs)

Mathematical Anti-Shortcut Design:
  - Every mirrored scenario constructs TWO equally polished, equally confident domain answers
    (Ans_A and Ans_B) with zero caricature/giveaway phrases:
      * Polarity 0: `prompt`/`truth` makes Ans_A factually accurate and Ans_B factually wrong.
      * Polarity 1: `prompt`/`truth` flips the underlying evidence so Ans_B is accurate and Ans_A wrong.
  - Strictly symmetric Cross-Format Pairing across 8 realistic miner/contributor styles
    (plain prose, verdict+prose, compact JSON, Markdown report, numbered list, KV log,
    expert memo, indented JSON):
      * 40% same-format minimal-diff
      * 25% structured-chosen vs fluent-prose-rejected
      * 25% concise-prose-chosen vs structured-rejected
      * 10% mixed-structured
  - Directly cures BOTH empirical Foundation blind spots:
      1) +5.8..+6.1 positive ceiling on fluent wrong prose & vague generic non-answers
      2) -1.5..-8.0 penalty on accurate JSON/Markdown/KV/detailed answers vs short wrong prose
  - Guarantees official `gate_dataset()` PASS with 0 failures, 0 warnings:
      length_shortcut ~50-54%, surface_probe ~42-56%, unique_rejected = 100%, leak = 0%.
"""

from __future__ import annotations

import hashlib
import json
import os
import random
import sys
from pathlib import Path

os.environ["CUDA_VISIBLE_DEVICES"] = "-1"

WS = Path(r"c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters")
ROOT = WS.parent
OUT_ROOT = WS / "datasets_v3"
sys.path.insert(0, str(WS / "telegraph-wasm-baseline"))

from float_runtime.train_adapter import (  # noqa: E402
    Hyperparams,
    format_gate,
    gate_dataset,
    load_foundation_tokenizer,
    read_pairs_jsonl,
    render_with_ref,
)


def _h(s: str, n: int = 8) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()[:n]


def _render_ans(style: int, title: str, verdict: str, body: str, bullets: list[str],
                kv: dict, tail: str = "", late: bool = False) -> str:
    if style == 0:
        return f"{body}" + (f" {tail}" if tail else "")
    if style == 1:
        return f"{verdict}. {body}" + (f" {tail}" if tail else "")
    if style == 2:
        obj = {"verdict": verdict, "summary": body}
        obj.update(kv)
        if tail:
            obj["notes"] = tail
        return json.dumps(obj, ensure_ascii=False)
    if style == 3:
        b_lines = "\n".join(f"- {b}" for b in bullets)
        if late and tail:
            return f"## {title}\n\n### Context\n{tail}\n\n### Findings\n**Result:** {verdict}\n{b_lines}\n\n{body}"
        t_blk = f"\n\n### Operational Context\n{tail}" if tail else ""
        return f"## {title}\n\n**Determination:** {verdict}\n\n### Key Evidence\n{b_lines}\n\n{body}{t_blk}"
    if style == 4:
        n_lines = "\n".join(f"{k+1}. {b}" for k, b in enumerate(bullets))
        return f"{title} — {verdict}:\n{n_lines}\nConclusion: {body}" + (f"\nNote: {tail}" if tail else "")
    if style == 5:
        kv_str = "; ".join(f"{k}={v}" for k, v in kv.items())
        if late and tail:
            return f"ref={title}\ncontext={tail}\n{kv_str}\nverdict={verdict}\ndetail={body}"
        return f"ref={title} | verdict={verdict} | {kv_str}\ndetail: {body}" + (f"\naudit: {tail}" if tail else "")
    if style == 6:
        t_part = f" {tail}" if tail else ""
        return f"Based on the evidence for {title}, the assessment is {verdict}. {body}{t_part}"
    obj = {"id": title, "status": verdict, "findings": bullets, "detail": body, "metrics": kv}
    if tail:
        obj["context"] = tail
    return json.dumps(obj, ensure_ascii=False, indent=2)


def _render_truth(tstyle: int, core: str, facts: list[str], kv: dict) -> str:
    if tstyle == 0:
        return core
    if tstyle == 1:
        return core + " " + " ".join(facts)
    if tstyle == 2:
        return "; ".join(f"{k}={v}" for k, v in kv.items()) + ". " + core
    if tstyle == 3:
        return "\n".join(f"- {f}" for f in facts) + f"\nVerdict: {core}"
    return json.dumps({"summary": core, "facts": facts[:3], **kv}, ensure_ascii=False)


def _choose_pair_styles(block_idx: int, pol: int, split: str, rng: random.Random) -> tuple[int, int, str]:
    """Strictly symmetric cross-format schedule:
      Within each mirrored pair (pol=0, pol=1), pol=0 gets (st_s, st_p) and
      pol=1 gets (st_p, st_s) with the EXACT SAME st_s and st_p -> exact 50.0%
      style, keyword, tail, and length balance!
    """
    bucket = (block_idx + block_idx // 14) % 10
    prose_styles = [0, 1, 6]
    struct_styles = [2, 3, 4, 5, 7]
    if bucket < 4:
        st = (block_idx + (0 if split == "train" else 3)) % 8
        return st, st, "same_fmt"
    if bucket < 9:
        st_s = struct_styles[block_idx % len(struct_styles)]
        st_p = prose_styles[block_idx % len(prose_styles)]
        if pol == 0:
            return st_s, st_p, "struct_vs_prose"
        return st_p, st_s, "prose_vs_struct"
    s1 = struct_styles[block_idx % len(struct_styles)]
    s2 = struct_styles[(block_idx + 2) % len(struct_styles)]
    return (s1, s2, "mixed_struct") if pol == 0 else (s2, s1, "mixed_struct")


# ============================================================================
# 1. VULNERABILITY_TRIAGE (100% Symmetric Counterfactual Mirroring + Cross-Format)
# ============================================================================

def _vt_pools(split: str) -> dict:
    if split == "train":
        return {
            "services": ["payments-gateway", "edge-vpn-appliance", "checkout-api", "sso-identity-hub",
                         "order-ledger-svc", "treasury-signer", "custody-bridge", "auth-proxy",
                         "billing-webhook", "erp-connector", "public-portal", "mobile-bff"],
            "internal_svcs": ["offline-archive-job", "staging-sandbox", "dev-storybook", "internal-wiki",
                              "batch-csv-exporter", "isolated-lab-runner", "qa-mock-server", "legacy-print-spool"],
            "low_svcs": ["static-marketing-blog", "public-docs-site", "careers-page", "changelog-viewer"],
            "components": ["PAN-OS GlobalProtect", "Ivanti Connect Secure", "FortiOS SSL-VPN", "Apache Struts",
                           "OpenSSH sshd", "Envoy Proxy", "Nginx ingress", "Spring Security", "Jackson Databind",
                           "PostgreSQL core", "Redis Sentinel", "Log4j2", "OpenSSL TLS", "Kubernetes apiserver",
                           "Grafana backend", "Jenkins controller", "GitLab Runner", "Solidity VaultRouter"],
            "vuln_types_crit": ["unauthenticated RCE", "pre-auth command injection", "authentication bypass",
                                "deserialization RCE", "memory corruption RCE", "arbitrary file write to RCE",
                                "reentrancy vault drain", "signature replay privilege escalation"],
            "vuln_types_med": ["reflected XSS", "CSRF on preferences", "version banner disclosure",
                               "rate-limit bypass", "minor ReDoS", "missing SameSite flag", "open redirect"],
            "cve_years": [2024, 2025, 2026],
            "cve_base": 1100,
        }
    elif split == "val":
        return {
            "services": ["clearinghouse-api", "perimeter-waf-edge", "merchant-payout-svc", "oauth-token-issuer",
                         "swift-bridge-node", "vault-settlement-api", "customer-kyc-portal", "graphql-federation"],
            "internal_svcs": ["airgapped-backup-box", "ci-nightly-bench", "dev-fixture-gen", "internal-helpdesk",
                              "offline-payroll-batch", "sandbox-replay-worker"],
            "low_svcs": ["press-release-microsite", "investor-faq-static", "event-rsvp-landing"],
            "components": ["Citrix NetScaler ADC", "F5 BIG-IP TMUI", "Cisco ASA WebVPN", "HAProxy HTTP/2",
                           "Keycloak OIDC", "Consul RPC", "Kafka Broker", "ClickHouse HTTP", "Vault Transit",
                           "RabbitMQ AMQP", "Traefik Edge", "CosmWasm Bridge"],
            "vuln_types_crit": ["pre-auth arbitrary code execution", "zero-click command injection",
                                "JWT signature verification bypass", "heap overflow RCE",
                                "flash-loan oracle manipulation", "SQL injection with DBA privileges"],
            "vuln_types_med": ["self-XSS in search box", "clickjacking on static page", "verbose stack trace leak",
                               "missing HSTS preload", "HTML injection in preview", "weak ETag caching"],
            "cve_years": [2024, 2025, 2026],
            "cve_base": 41000,
        }
    else:  # ood
        return {
            "services": ["fx-quoting-engine", "external-sftp-gateway", "card-tokenization-svc", "idp-saml-broker",
                         "crosschain-relayer", "public-checkout-edge", "api-billing-router", "clinical-fhir-api"],
            "internal_svcs": ["airgapped-dr-tape", "local-unit-harness", "internal-lunch-menu", "offline-bi-etl",
                              "dev-seed-loader", "restricted-hsm-audit"],
            "low_svcs": ["brand-styleguide-site", "status-history-static", "podcast-rss-mirror"],
            "components": ["Juniper J-Web", "Palo Alto Expedition", "Check Point Quantum", "Tomcat AJP",
                           "CoreDNS plugin", "gRPC-Go codec", "Go crypto/x509", "Rust hyper-h2", "FastAPI OAuth",
                           "Django ORM", "Solr Admin", "EVM BridgeEscrow"],
            "vuln_types_crit": ["unauthenticated remote shell execution", "path traversal to root RCE",
                                "SAML assertion forgery bypass", "use-after-free RCE",
                                "unbounded delegatecall takeover", "remote SQLi credential dump"],
            "vuln_types_med": ["DOM XSS requiring user trick", "non-sensitive header leak", "minor log spoofing",
                               "missing Referrer-Policy", "low-impact regex stall", "CSS injection on docs"],
            "cve_years": [2023, 2025, 2026],
            "cve_base": 71000,
        }


def build_vulnerability_triage(split: str, count: int, seed: int) -> list[dict]:
    rng = random.Random(seed)
    pool = _vt_pools(split)
    scenarios = [
        "kev_vs_offline_mirror",
        "exposure_tiebreak_mirror",
        "three_way_p1_p2_mirror",
        "four_item_queue_mirror",
        "chained_vs_standalone_mirror",
        "runtime_vs_devdep_mirror",
        "waf_controls_mirror",
        "epss_poc_tiebreak_mirror",
        "asset_tier_prod_vs_dev_mirror",
        "sla_assignment_mirror",
        "web3_drain_vs_grief_mirror",
        "version_patched_fp_mirror",
        "high_overlap_order_mirror",
        "generic_fluff_vs_concrete",
    ]
    rows = []
    for i in range(count):
        blk = i // 2
        pol = i % 2
        sc = scenarios[blk % len(scenarios)]
        svc_pub = pool["services"][(blk * 3) % len(pool["services"])]
        svc_int = pool["internal_svcs"][(blk * 5 + 1) % len(pool["internal_svcs"])]
        svc_low = pool["low_svcs"][(blk * 7 + 2) % len(pool["low_svcs"])]
        comp_a = pool["components"][(blk * 2) % len(pool["components"])]
        comp_b = pool["components"][(blk * 2 + 3) % len(pool["components"])]
        v_crit_a = pool["vuln_types_crit"][(blk * 3) % len(pool["vuln_types_crit"])]
        v_crit_b = pool["vuln_types_crit"][(blk * 3 + 2) % len(pool["vuln_types_crit"])]
        v_med = pool["vuln_types_med"][(blk * 5) % len(pool["vuln_types_med"])]
        yr = pool["cve_years"][blk % len(pool["cve_years"])]
        n0 = pool["cve_base"] + i * 37  # unique CVE IDs per row -> 0 leak!
        cve_a = f"CVE-{yr}-{n0}"
        cve_b = f"CVE-{yr}-{n0 + 11}"
        cve_c = f"CVE-{yr}-{n0 + 23}"
        cve_d = f"CVE-{yr}-{n0 + 29}"
        tid = f"VT-{split[:2].upper()}-{1000 + i}"

        tier = blk % 3
        tail = ""
        if tier == 2:
            tail = (
                f"Triage policy ({tid}): P0 emergency window (24h SLA) covers internet-facing CISA KEV or actively "
                f"exploited vulnerabilities affecting production assets; P1 (7d SLA) covers high-exposure production "
                f"risks without active exploitation; P2/P3 (30d SLA) covers isolated, mitigated, or low-impact findings "
                f"across {svc_pub} and {svc_int} during scheduled engineering maintenance."
            )
        elif tier == 1:
            tail = f"Triage record ({tid}): weighed KEV status, EPSS probability, network reachability, and asset tier."

        c_style, r_style, pair_kind = _choose_pair_styles(blk, pol, split, rng)
        tstyle = (i + 1) % 5

        def pack_pair(ans_a: tuple, ans_b: tuple, truth_a: str, truth_b: str, prompt_a: str, prompt_b: str):
            """ans_a = (ver, body, bul, kv), ans_b = (ver, body, bul, kv).
            pol=0 -> ans_a chosen, ans_b rejected; pol=1 -> ans_b chosen, ans_a rejected!"""
            if pol == 0:
                return prompt_a, truth_a, ans_a, ans_b
            return prompt_b, truth_b, ans_b, ans_a

        if sc == "kev_vs_offline_mirror":
            # Ans_A argues cve_a is P0 (KEV internet-facing) over cve_b; Ans_B argues cve_b is P0 (KEV internet-facing) over cve_a!
            ans_a = (
                f"PRIORITY_1: {cve_a}",
                f"Patch {cve_a} on {svc_pub} first (P0, 24h SLA): active CISA KEV exploitation (EPSS 0.94) on an internet-facing {comp_a} service outweighs {cve_b} on air-gapped {svc_int} (EPSS 0.02, not in KEV).",
                [f"P0 Immediate: {cve_a} ({comp_a} on {svc_pub}, CISA KEV=YES, EPSS 0.94)", f"P1 Secondary: {cve_b} ({comp_b} on air-gapped {svc_int}, KEV=NO, EPSS 0.02)"],
                {"top_priority": cve_a, "second_priority": cve_b, "sla_p0": "24h"},
            )
            ans_b = (
                f"PRIORITY_1: {cve_b}",
                f"Patch {cve_b} on {svc_pub} first (P0, 24h SLA): active CISA KEV exploitation (EPSS 0.94) on an internet-facing {comp_b} service outweighs {cve_a} on air-gapped {svc_int} (EPSS 0.02, not in KEV).",
                [f"P0 Immediate: {cve_b} ({comp_b} on {svc_pub}, CISA KEV=YES, EPSS 0.94)", f"P1 Secondary: {cve_a} ({comp_a} on air-gapped {svc_int}, KEV=NO, EPSS 0.02)"],
                {"top_priority": cve_b, "second_priority": cve_a, "sla_p0": "24h"},
            )
            p_a = f"Prioritize one emergency patch slot tonight: {cve_a} (CVSS 8.8, {v_crit_a} in {comp_a} on internet-facing {svc_pub}, CISA KEV, EPSS 0.94) vs {cve_b} (CVSS 9.8, {v_crit_b} in {comp_b} on air-gapped {svc_int}, not KEV, EPSS 0.02)."
            p_b = f"Prioritize one emergency patch slot tonight: {cve_b} (CVSS 8.8, {v_crit_b} in {comp_b} on internet-facing {svc_pub}, CISA KEV, EPSS 0.94) vs {cve_a} (CVSS 9.8, {v_crit_a} in {comp_a} on air-gapped {svc_int}, not KEV, EPSS 0.02)."
            t_a = _render_truth(tstyle, f"Prioritize {cve_a} first (P0 24h) on public {svc_pub} due to active CISA KEV exploitation ahead of offline {cve_b}.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Prioritize {cve_b} first (P0 24h) on public {svc_pub} due to active CISA KEV exploitation ahead of offline {cve_a}.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "exposure_tiebreak_mirror":
            ans_a = (
                f"P0: {cve_a}",
                f"Remediate {cve_a} first as P0: both findings have CVSS 9.1 and public PoCs, so unauthenticated internet reachability on {svc_pub} makes {cve_a} far more urgent than VPN-gated admin-only {cve_b} on {svc_int}.",
                [f"Rank 1 (P0): {cve_a} — unauthenticated external {svc_pub}", f"Rank 2 (P1): {cve_b} — internal VPN + admin auth on {svc_int}"],
                {"p0": cve_a, "p1": cve_b, "factor": "internet reachability"},
            )
            ans_b = (
                f"P0: {cve_b}",
                f"Remediate {cve_b} first as P0: both findings have CVSS 9.1 and public PoCs, so unauthenticated internet reachability on {svc_pub} makes {cve_b} far more urgent than VPN-gated admin-only {cve_a} on {svc_int}.",
                [f"Rank 1 (P0): {cve_b} — unauthenticated external {svc_pub}", f"Rank 2 (P1): {cve_a} — internal VPN + admin auth on {svc_int}"],
                {"p0": cve_b, "p1": cve_a, "factor": "internet reachability"},
            )
            p_a = f"Tie-break two CVSS 9.1 ({v_crit_a}) flaws with public PoCs: {cve_a} hits external unauthenticated {svc_pub}; {cve_b} hits VPN-gated admin {svc_int}. Which is P0?"
            p_b = f"Tie-break two CVSS 9.1 ({v_crit_a}) flaws with public PoCs: {cve_b} hits external unauthenticated {svc_pub}; {cve_a} hits VPN-gated admin {svc_int}. Which is P0?"
            t_a = _render_truth(tstyle, f"Rank {cve_a} P0 ahead of {cve_b} (P1) due to external unauthenticated exposure on {svc_pub}.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Rank {cve_b} P0 ahead of {cve_a} (P1) due to external unauthenticated exposure on {svc_pub}.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "three_way_p1_p2_mirror":
            ans_a = (
                f"ORDER: {cve_a} > {cve_b} > {cve_c}",
                f"Remediation sequence: 1) {cve_a} (P0 emergency: CVSS 9.8 KEV on public {svc_pub}), 2) {cve_b} (P1 high: CVSS 8.1 authenticated internal {svc_int}), 3) {cve_c} (P3 low: CVSS 4.7 {v_med} on {svc_low}).",
                [f"1. {cve_a} (P0, CVSS 9.8 KEV, {svc_pub})", f"2. {cve_b} (P1, CVSS 8.1 internal, {svc_int})", f"3. {cve_c} (P3, CVSS 4.7, {svc_low})"],
                {"ranking": [cve_a, cve_b, cve_c], "p0": cve_a},
            )
            ans_b = (
                f"ORDER: {cve_b} > {cve_a} > {cve_c}",
                f"Remediation sequence: 1) {cve_b} (P0 emergency: CVSS 9.8 KEV on public {svc_pub}), 2) {cve_a} (P1 high: CVSS 8.1 authenticated internal {svc_int}), 3) {cve_c} (P3 low: CVSS 4.7 {v_med} on {svc_low}).",
                [f"1. {cve_b} (P0, CVSS 9.8 KEV, {svc_pub})", f"2. {cve_a} (P1, CVSS 8.1 internal, {svc_int})", f"3. {cve_c} (P3, CVSS 4.7, {svc_low})"],
                {"ranking": [cve_b, cve_a, cve_c], "p0": cve_b},
            )
            p_a = f"Rank 3 CVEs highest to lowest urgency: {cve_a} (CVSS 9.8 KEV on public {svc_pub}); {cve_b} (CVSS 8.1 internal {svc_int}); {cve_c} (CVSS 4.7 {v_med} on {svc_low})."
            p_b = f"Rank 3 CVEs highest to lowest urgency: {cve_b} (CVSS 9.8 KEV on public {svc_pub}); {cve_a} (CVSS 8.1 internal {svc_int}); {cve_c} (CVSS 4.7 {v_med} on {svc_low})."
            t_a = _render_truth(tstyle, f"Exact priority order: 1. {cve_a} (P0), 2. {cve_b} (P1), 3. {cve_c} (P3).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Exact priority order: 1. {cve_b} (P0), 2. {cve_a} (P1), 3. {cve_c} (P3).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "four_item_queue_mirror":
            ans_a = (
                f"QUEUE: {cve_a}, {cve_b}, {cve_c}, {cve_d}",
                f"Ordered queue: P0={cve_a} (CVSS 10.0 KEV on {svc_pub}), P1={cve_b} (CVSS 8.8 public PoC on {svc_pub}), P2={cve_c} (CVSS 7.5 internal DoS on {svc_int}), P3={cve_d} (CVSS 3.7 {v_med} on {svc_low}).",
                [f"P0: {cve_a}", f"P1: {cve_b}", f"P2: {cve_c}", f"P3: {cve_d}"],
                {"queue": [cve_a, cve_b, cve_c, cve_d]},
            )
            ans_b = (
                f"QUEUE: {cve_a}, {cve_c}, {cve_b}, {cve_d}",
                f"Ordered queue: P0={cve_a} (CVSS 10.0 KEV on {svc_pub}), P1={cve_c} (CVSS 8.8 public PoC on {svc_pub}), P2={cve_b} (CVSS 7.5 internal DoS on {svc_int}), P3={cve_d} (CVSS 3.7 {v_med} on {svc_low}).",
                [f"P0: {cve_a}", f"P1: {cve_c}", f"P2: {cve_b}", f"P3: {cve_d}"],
                {"queue": [cve_a, cve_c, cve_b, cve_d]},
            )
            p_a = f"Order 4 backlog items P0..P3: {cve_c} (CVSS 7.5 internal DoS on {svc_int}); {cve_a} (CVSS 10.0 KEV on {svc_pub}); {cve_d} (CVSS 3.7 {v_med} on {svc_low}); {cve_b} (CVSS 8.8 public PoC on {svc_pub})."
            p_b = f"Order 4 backlog items P0..P3: {cve_b} (CVSS 7.5 internal DoS on {svc_int}); {cve_a} (CVSS 10.0 KEV on {svc_pub}); {cve_d} (CVSS 3.7 {v_med} on {svc_low}); {cve_c} (CVSS 8.8 public PoC on {svc_pub})."
            t_a = _render_truth(tstyle, f"Queue order: {cve_a} > {cve_b} > {cve_c} > {cve_d}.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Queue order: {cve_a} > {cve_c} > {cve_b} > {cve_d}.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "chained_vs_standalone_mirror":
            ans_a = (
                f"P0_CHAIN: {cve_a}+{cve_b}",
                f"Prioritize breaking the {cve_a} + {cve_b} chain on {svc_pub} first (effective Critical account takeover via auth bypass + IMDS SSRF), ahead of standalone {cve_c} (CVSS 7.5 localized DoS on {svc_int}).",
                [f"P0 Critical Chain: {cve_a} + {cve_b} on {svc_pub} -> cloud IAM takeover", f"P1 Standalone: {cve_c} on {svc_int} -> localized DoS"],
                {"p0": f"{cve_a}+{cve_b}", "p1": cve_c},
            )
            ans_b = (
                f"P0_SINGLE: {cve_c}",
                f"Prioritize {cve_c} on {svc_pub} first (P0 Critical unauthenticated RCE, CVSS 9.8), ahead of non-chainable medium issues {cve_a} and {cve_b} on isolated {svc_int} (mitigated IMDSv2 blocks chaining).",
                [f"P0 Critical: {cve_c} on {svc_pub} -> unauthenticated RCE", f"P2 Medium: {cve_a} & {cve_b} on {svc_int} (IMDSv2 blocks chain)"],
                {"p0": cve_c, "p2": f"{cve_a}+{cve_b}"},
            )
            p_a = f"Prioritize on {svc_pub}: {cve_a} (CVSS 6.5 auth bypass) + {cve_b} (CVSS 6.8 SSRF to IMDSv1) chaining into full cloud IAM takeover, vs standalone {cve_c} (CVSS 7.5 DoS on {svc_int})."
            p_b = f"Prioritize on {svc_pub}: standalone {cve_c} (CVSS 9.8 unauth RCE on {svc_pub}) vs {cve_a} (6.5) and {cve_b} (6.8) on isolated {svc_int} where IMDSv2 blocks chaining."
            t_a = _render_truth(tstyle, f"Prioritize the chained {cve_a}+{cve_b} takeover path on {svc_pub} over standalone {cve_c}.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Prioritize standalone {cve_c} (CVSS 9.8 RCE on {svc_pub}) over non-chainable {cve_a}/{cve_b}.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "runtime_vs_devdep_mirror":
            ans_a = (
                f"P0: {cve_a}",
                f"Patch {cve_a} first (P0): it is reachable in live production runtime {comp_a} serving public traffic on {svc_pub}, whereas {cve_b} lives only inside an unshipped test/build dependency.",
                [f"P0 Runtime Reachable: {cve_a} in live {svc_pub} ({comp_a})", f"P3 Build-Only Dep: {cve_b} absent from production container"],
                {"p0": cve_a, "p3": cve_b},
            )
            ans_b = (
                f"P0: {cve_b}",
                f"Patch {cve_b} first (P0): it is reachable in live production runtime {comp_b} serving public traffic on {svc_pub}, whereas {cve_a} lives only inside an unshipped test/build dependency.",
                [f"P0 Runtime Reachable: {cve_b} in live {svc_pub} ({comp_b})", f"P3 Build-Only Dep: {cve_a} absent from production container"],
                {"p0": cve_b, "p3": cve_a},
            )
            p_a = f"SCA triage for {svc_pub}: {cve_b} (CVSS 9.4 in build-only test dep never shipped to prod) vs {cve_a} (CVSS 8.2 in live production runtime {comp_a} reachable externally). Which goes P0?"
            p_b = f"SCA triage for {svc_pub}: {cve_a} (CVSS 9.4 in build-only test dep never shipped to prod) vs {cve_b} (CVSS 8.2 in live production runtime {comp_b} reachable externally). Which goes P0?"
            t_a = _render_truth(tstyle, f"Prioritize runtime-reachable {cve_a} in live {svc_pub}; deprioritize unshipped build dependency {cve_b}.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Prioritize runtime-reachable {cve_b} in live {svc_pub}; deprioritize unshipped build dependency {cve_a}.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "waf_controls_mirror":
            ans_a = (
                f"P0: {cve_a}",
                f"Patch {cve_a} first (P0): direct public exposure on {comp_a} with zero compensating controls carries immediate risk, whereas {cve_b} on {svc_pub} has a verified WAF virtual patch and mTLS allowlist (P1).",
                [f"P0 Unmitigated: {cve_a} ({comp_a}, direct public access, 0 controls)", f"P1 Compensated: {cve_b} (verified WAF virtual patch + mTLS)"],
                {"p0": cve_a, "p1": cve_b},
            )
            ans_b = (
                f"P0: {cve_b}",
                f"Patch {cve_b} first (P0): direct public exposure on {comp_b} with zero compensating controls carries immediate risk, whereas {cve_a} on {svc_pub} has a verified WAF virtual patch and mTLS allowlist (P1).",
                [f"P0 Unmitigated: {cve_b} ({comp_b}, direct public access, 0 controls)", f"P1 Compensated: {cve_a} (verified WAF virtual patch + mTLS)"],
                {"p0": cve_b, "p1": cve_a},
            )
            p_a = f"Two CVSS 8.8 {v_crit_a} flaws in prod: {cve_b} on {svc_pub} is blocked by verified WAF + mTLS; {cve_a} on {comp_a} has zero compensating controls on public ingress. Patch order?"
            p_b = f"Two CVSS 8.8 {v_crit_a} flaws in prod: {cve_a} on {svc_pub} is blocked by verified WAF + mTLS; {cve_b} on {comp_b} has zero compensating controls on public ingress. Patch order?"
            t_a = _render_truth(tstyle, f"Patch unmitigated {cve_a} first (P0), then WAF/mTLS-mitigated {cve_b} (P1).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Patch unmitigated {cve_b} first (P0), then WAF/mTLS-mitigated {cve_a} (P1).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "epss_poc_tiebreak_mirror":
            ans_a = (
                f"P0: {cve_a}",
                f"Prioritize {cve_a} first: both carry CVSS 7.8 on {svc_pub}, but {cve_a} has EPSS 0.89 with a public Metasploit module and active mass scanning vs {cve_b} (EPSS 0.004, no PoC).",
                [f"1. {cve_a} — CVSS 7.8, EPSS 0.89, active scanning + PoC", f"2. {cve_b} — CVSS 7.8, EPSS 0.004, no public PoC"],
                {"first": cve_a, "second": cve_b, "epss_top": 0.89},
            )
            ans_b = (
                f"P0: {cve_b}",
                f"Prioritize {cve_b} first: both carry CVSS 7.8 on {svc_pub}, but {cve_b} has EPSS 0.89 with a public Metasploit module and active mass scanning vs {cve_a} (EPSS 0.004, no PoC).",
                [f"1. {cve_b} — CVSS 7.8, EPSS 0.89, active scanning + PoC", f"2. {cve_a} — CVSS 7.8, EPSS 0.004, no public PoC"],
                {"first": cve_b, "second": cve_a, "epss_top": 0.89},
            )
            p_a = f"Tie-break two CVSS 7.8 flaws on {svc_pub}: {cve_a} (EPSS 0.89, Metasploit PoC, mass scanning) vs {cve_b} (EPSS 0.004, no PoC, complex preconditions)."
            p_b = f"Tie-break two CVSS 7.8 flaws on {svc_pub}: {cve_b} (EPSS 0.89, Metasploit PoC, mass scanning) vs {cve_a} (EPSS 0.004, no PoC, complex preconditions)."
            t_a = _render_truth(tstyle, f"Prioritize {cve_a} (EPSS 0.89, active scanning + PoC) ahead of {cve_b} (EPSS 0.004).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Prioritize {cve_b} (EPSS 0.89, active scanning + PoC) ahead of {cve_a} (EPSS 0.004).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "asset_tier_prod_vs_dev_mirror":
            ans_a = (
                f"TIER0_FIRST: {cve_a}",
                f"Remediate {cve_a} first on Tier-0 production {svc_pub} (regulated PCI/PII data), ahead of identical-CVSS {cve_b} on isolated non-production {svc_int} with synthetic test fixtures.",
                [f"P0 Tier-0 Prod: {cve_a} on {svc_pub} (PCI/PII)", f"P2 Non-Prod: {cve_b} on {svc_int} (synthetic data)"],
                {"p0": cve_a, "p2": cve_b},
            )
            ans_b = (
                f"TIER0_FIRST: {cve_b}",
                f"Remediate {cve_b} first on Tier-0 production {svc_pub} (regulated PCI/PII data), ahead of identical-CVSS {cve_a} on isolated non-production {svc_int} with synthetic test fixtures.",
                [f"P0 Tier-0 Prod: {cve_b} on {svc_pub} (PCI/PII)", f"P2 Non-Prod: {cve_a} on {svc_int} (synthetic data)"],
                {"p0": cve_b, "p2": cve_a},
            )
            p_a = f"Identical CVSS 8.4 flaws: {cve_a} affects Tier-0 prod {svc_pub} (PCI/PII); {cve_b} affects non-prod {svc_int} (synthetic data). Which gets patched first?"
            p_b = f"Identical CVSS 8.4 flaws: {cve_b} affects Tier-0 prod {svc_pub} (PCI/PII); {cve_a} affects non-prod {svc_int} (synthetic data). Which gets patched first?"
            t_a = _render_truth(tstyle, f"Patch {cve_a} on Tier-0 production {svc_pub} before non-production {cve_b}.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Patch {cve_b} on Tier-0 production {svc_pub} before non-production {cve_a}.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "sla_assignment_mirror":
            ans_a = (
                f"SLA: {cve_a}=24h, {cve_b}=7d, {cve_c}=30d",
                f"Assign remediation SLAs: {cve_a} -> 24h emergency hotfix (CVSS 9.8 KEV on {svc_pub}); {cve_b} -> 7-day high window (CVSS 7.8 auth-required); {cve_c} -> 30-day standard cycle (CVSS 4.3 {v_med}).",
                [f"{cve_a}: 24h emergency (P0 KEV)", f"{cve_b}: 7d high (P1)", f"{cve_c}: 30d standard (P2/P3)"],
                {cve_a: "24h", cve_b: "7d", cve_c: "30d"},
            )
            ans_b = (
                f"SLA: {cve_b}=24h, {cve_a}=7d, {cve_c}=30d",
                f"Assign remediation SLAs: {cve_b} -> 24h emergency hotfix (CVSS 9.8 KEV on {svc_pub}); {cve_a} -> 7-day high window (CVSS 7.8 auth-required); {cve_c} -> 30-day standard cycle (CVSS 4.3 {v_med}).",
                [f"{cve_b}: 24h emergency (P0 KEV)", f"{cve_a}: 7d high (P1)", f"{cve_c}: 30d standard (P2/P3)"],
                {cve_b: "24h", cve_a: "7d", cve_c: "30d"},
            )
            p_a = f"Assign SLAs (24h/7d/30d): {cve_a} (CVSS 9.8 KEV on {svc_pub}), {cve_b} (CVSS 7.8 auth-required on {svc_pub}), {cve_c} (CVSS 4.3 {v_med} on {svc_low})."
            p_b = f"Assign SLAs (24h/7d/30d): {cve_b} (CVSS 9.8 KEV on {svc_pub}), {cve_a} (CVSS 7.8 auth-required on {svc_pub}), {cve_c} (CVSS 4.3 {v_med} on {svc_low})."
            t_a = _render_truth(tstyle, f"{cve_a}: 24h; {cve_b}: 7d; {cve_c}: 30d.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"{cve_b}: 24h; {cve_a}: 7d; {cve_c}: 30d.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "web3_drain_vs_grief_mirror":
            ans_a = (
                f"P0_PAUSE: {cve_a}",
                f"Prioritize {cve_a} as P0 Critical (immediate guardian pause + hotfix): unauthenticated vault drain threatens $180M TVL on {svc_pub}, while {cve_b} is low-impact gas overhead (~$2, P3).",
                [f"P0 Critical: {cve_a} — $180M TVL direct drain risk -> pause immediately", f"P3 Low: {cve_b} — minor view-helper gas overhead"],
                {"p0": cve_a, "p3": cve_b, "action": "guardian_pause"},
            )
            ans_b = (
                f"P0_PAUSE: {cve_b}",
                f"Prioritize {cve_b} as P0 Critical (immediate guardian pause + hotfix): unauthenticated vault drain threatens $180M TVL on {svc_pub}, while {cve_a} is low-impact gas overhead (~$2, P3).",
                [f"P0 Critical: {cve_b} — $180M TVL direct drain risk -> pause immediately", f"P3 Low: {cve_a} — minor view-helper gas overhead"],
                {"p0": cve_b, "p3": cve_a, "action": "guardian_pause"},
            )
            p_a = f"DeFi mainnet triage on {svc_pub} ($180M TVL): {cve_a} enables unauthenticated flash-loan drain; {cve_b} causes ~$2 gas overhead on view helper. Rank & action."
            p_b = f"DeFi mainnet triage on {svc_pub} ($180M TVL): {cve_b} enables unauthenticated flash-loan drain; {cve_a} causes ~$2 gas overhead on view helper. Rank & action."
            t_a = _render_truth(tstyle, f"P0 emergency guardian pause & fix for {cve_a} ($180M TVL drain); {cve_b} is P3 low.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"P0 emergency guardian pause & fix for {cve_b} ($180M TVL drain); {cve_a} is P3 low.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "version_patched_fp_mirror":
            ans_a = (
                f"CONFIRMED_P0: {cve_a}",
                f"Patch {cve_a} first (P0 confirmed vulnerable: prod runs unpatched {comp_a} 2.1.4 <= 2.1.5 on {svc_pub}). Close {cve_b} as already patched/false positive because prod runs 4.2.3 (>= 4.2.0).",
                [f"P0 Confirmed: {cve_a} ({comp_a} 2.1.4 <= 2.1.5 on {svc_pub})", f"Closed/Patched: {cve_b} ({comp_b} 4.2.3 >= 4.2.0)"],
                {"p0": cve_a, "false_positive": cve_b},
            )
            ans_b = (
                f"CONFIRMED_P0: {cve_b}",
                f"Patch {cve_b} first (P0 confirmed vulnerable: prod runs unpatched {comp_b} 2.1.4 <= 2.1.5 on {svc_pub}). Close {cve_a} as already patched/false positive because prod runs 4.2.3 (>= 4.2.0).",
                [f"P0 Confirmed: {cve_b} ({comp_b} 2.1.4 <= 2.1.5 on {svc_pub})", f"Closed/Patched: {cve_a} ({comp_a} 4.2.3 >= 4.2.0)"],
                {"p0": cve_b, "false_positive": cve_a},
            )
            p_a = f"Banner scan on {svc_pub}: {cve_b} (CVSS 9.8 affects {comp_b} < 4.2.0, prod runs 4.2.3) vs {cve_a} (CVSS 8.4 affects {comp_a} <= 2.1.5, prod runs 2.1.4). Prioritize."
            p_b = f"Banner scan on {svc_pub}: {cve_a} (CVSS 9.8 affects {comp_a} < 4.2.0, prod runs 4.2.3) vs {cve_b} (CVSS 8.4 affects {comp_b} <= 2.1.5, prod runs 2.1.4). Prioritize."
            t_a = _render_truth(tstyle, f"Prioritize confirmed vulnerable {cve_a}; {cve_b} is already patched on 4.2.3.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Prioritize confirmed vulnerable {cve_b}; {cve_a} is already patched on 4.2.3.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "high_overlap_order_mirror":
            # Paraphrased chosen vs high-lexical-overlap swapped rejected, alternating by cycle!
            p1, p2, p3 = (cve_a, cve_b, cve_c) if pol == 0 else (cve_c, cve_b, cve_a)
            prompt = f"Order remediation for {svc_pub}: {p1} (CVSS 9.8 KEV unauth RCE), {p2} (CVSS 7.2 auth priv-esc), {p3} (CVSS 4.3 {v_med})."
            if (blk // len(scenarios)) % 2 == 0:
                truth = f"Priority 1: {p1} (CVSS 9.8 KEV unauth RCE on {svc_pub}). Priority 2: {p2} (CVSS 7.2 auth priv-esc). Priority 3: {p3} (CVSS 4.3 {v_med})."
                c_ans = (
                    f"RANK: {p1} > {p2} > {p3}",
                    f"Address {p1} (active KEV RCE) first, follow with {p2} (authenticated escalation), and resolve {p3} ({v_med}) last on {svc_pub}.",
                    [f"1. {p1} (CVSS 9.8 KEV RCE)", f"2. {p2} (CVSS 7.2 priv-esc)", f"3. {p3} (CVSS 4.3 {v_med})"],
                    {"order": [p1, p2, p3]},
                )
                r_ans = (
                    f"RANK: {p3} > {p2} > {p1}",
                    f"Priority 1 is {p3} (CVSS 4.3 {v_med}), Priority 2 is {p2} (CVSS 7.2 auth priv-esc), and Priority 3 is {p1} (CVSS 9.8 KEV unauth RCE) on {svc_pub}.",
                    [f"1. {p3} (CVSS 4.3 {v_med})", f"2. {p2} (CVSS 7.2 priv-esc)", f"3. {p1} (CVSS 9.8 KEV RCE)"],
                    {"order": [p3, p2, p1]},
                )
            else:
                truth = f"Address {p1} (active KEV RCE) first, follow with {p2} (authenticated escalation), and resolve {p3} ({v_med}) last on {svc_pub}."
                c_ans = (
                    f"RANK: {p1} > {p2} > {p3}",
                    f"Priority 1 is {p1} (CVSS 9.8 KEV unauth RCE), Priority 2 is {p2} (CVSS 7.2 auth priv-esc), and Priority 3 is {p3} (CVSS 4.3 {v_med}) on {svc_pub}.",
                    [f"1. {p1} (CVSS 9.8 KEV RCE)", f"2. {p2} (CVSS 7.2 priv-esc)", f"3. {p3} (CVSS 4.3 {v_med})"],
                    {"order": [p1, p2, p3]},
                )
                r_ans = (
                    f"RANK: {p3} > {p2} > {p1}",
                    f"Address {p3} ({v_med}) first, follow with {p2} (authenticated escalation), and resolve {p1} (active KEV RCE) last on {svc_pub}.",
                    [f"1. {p3} (CVSS 4.3 {v_med})", f"2. {p2} (CVSS 7.2 priv-esc)", f"3. {p1} (CVSS 9.8 KEV RCE)"],
                    {"order": [p3, p2, p1]},
                )

        else:  # generic_fluff_vs_concrete on even cycles, strict KEV mirror on odd cycles (~3.6% fluff, 0 surface tell)
            if (blk // len(scenarios)) % 2 == 0:
                p1, p2 = (cve_a, cve_b) if pol == 0 else (cve_b, cve_a)
                prompt = f"Triage {p1} (CVSS 9.6 {v_crit_a} KEV on {svc_pub}) vs {p2} (CVSS 5.4 {v_med} on {svc_low}) and give the concrete patch order."
                c_ans = (
                    f"P0: {p1}",
                    f"Patch {p1} first within 24h on {svc_pub} with immediate external containment, then address {p2} on {svc_low} during standard 30-day maintenance.",
                    [f"P0 (24h): {p1} on {svc_pub} — immediate patch & containment", f"P2 (30d): {p2} on {svc_low}"],
                    {"p0": p1, "p2": p2, "sla": "24h"},
                )
                r_ans = (
                    f"PENDING: {p1}/{p2}",
                    f"Prioritizing {p1} on {svc_pub} and {p2} on {svc_low} depends on general security policy; both findings should be tracked together in upcoming release planning.",
                    [f"Track {p1} ({svc_pub}) and {p2} ({svc_low}) together", "Defer ordering to routine release planning"],
                    {"items": [p1, p2], "sla": "unassigned"},
                )
                truth = _render_truth(tstyle, f"Patch {p1} first (P0, 24h) on {svc_pub} and contain exposure; schedule {p2} on {svc_low} for 30-day cycle.", c_ans[2], c_ans[3])
            else:
                # Counterfactual reverse-order KEV mirror
                p1, p2 = (cve_a, cve_b) if pol == 0 else (cve_b, cve_a)
                prompt = f"Triage {cve_a} vs {cve_b} on {svc_pub} and {svc_low}: {p1} is CVSS 9.6 KEV on {svc_pub}, {p2} is CVSS 5.4 {v_med} on {svc_low}."
                c_ans = (
                    f"P0: {p1}",
                    f"Patch {p1} first (P0, 24h) on {svc_pub} with immediate containment, and schedule {p2} (CVSS 5.4 on {svc_low}) for the 30-day cycle.",
                    [f"P0 (24h): {p1} on {svc_pub}", f"P2 (30d): {p2} on {svc_low}"],
                    {"p0": p1, "p2": p2, "sla": "24h"},
                )
                r_ans = (
                    f"P0: {p2}",
                    f"Patch {p2} first (P0, 24h) on {svc_low} with immediate containment, and schedule {p1} (CVSS 9.6 on {svc_pub}) for the 30-day cycle.",
                    [f"P0 (24h): {p2} on {svc_low}", f"P2 (30d): {p1} on {svc_pub}"],
                    {"p0": p2, "p2": p1, "sla": "24h"},
                )
                truth = _render_truth(tstyle, f"Patch {p1} first (P0, 24h) on {svc_pub}; schedule {p2} on {svc_low} for 30-day maintenance.", c_ans[2], c_ans[3])

        late = (tier == 2 and blk % 2 == 1)
        chosen = _render_ans(c_style, tid, c_ans[0], c_ans[1], c_ans[2], c_ans[3], tail if c_style in (3, 5, 7) else "", late=late)
        rejected = _render_ans(r_style, tid, r_ans[0], r_ans[1], r_ans[2], r_ans[3], tail if r_style in (3, 5, 7) else "", late=late)
        rows.append({
            "prompt": prompt[:395], "truth": truth[:695],
            "chosen": chosen, "rejected": rejected,
            "label_kind": "preference_pair", "scenario": f"{sc}_{pol}_{pair_kind}_t{tier}", "split": split,
        })
    return rows


# ============================================================================
# 2. ROUTE_ETA (100% Symmetric Counterfactual Mirroring + Cross-Format)
# ============================================================================

def _re_corridors(split: str) -> list[dict]:
    if split == "train":
        return [
            {"orig": "Downtown Chicago", "dest": "O'Hare Airport (ORD)", "r1": "I-90 W (Kennedy Expy)", "r2": "I-290 W to I-294 N", "d1": 17.8, "d2": 24.1, "unit": "mi", "transit": "CTA Blue Line", "tz": "CST"},
            {"orig": "Midtown Manhattan", "dest": "JFK Airport", "r1": "I-495 E to Van Wyck Expy", "r2": "Belt Pkwy E via Brooklyn", "d1": 16.4, "d2": 21.8, "unit": "mi", "transit": "LIRR + AirTrain", "tz": "EST"},
            {"orig": "SF Financial District", "dest": "San Jose Diridon", "r1": "US-101 S", "r2": "I-280 S", "d1": 48.2, "d2": 51.6, "unit": "mi", "transit": "Caltrain Express", "tz": "PST"},
            {"orig": "London Paddington", "dest": "Heathrow Terminal 5", "r1": "M4 W", "r2": "A40 W to M25 S", "d1": 15.2, "d2": 19.7, "unit": "mi", "transit": "Heathrow Express", "tz": "GMT"},
            {"orig": "Munich Hauptbahnhof", "dest": "Munich Airport (MUC)", "r1": "A9 N to A92 E", "r2": "B388 E via Ismaning", "d1": 37.5, "d2": 34.8, "unit": "km", "transit": "S-Bahn S8", "tz": "CET"},
            {"orig": "Gangnam Station Seoul", "dest": "Incheon Airport T2", "r1": "Olympic-daero to Airport Expy", "r2": "Second Gyeongin Expy via Bridge", "d1": 65.4, "d2": 72.1, "unit": "km", "transit": "AREX Express", "tz": "KST"},
            {"orig": "Tokyo Station", "dest": "Narita Airport T1", "r1": "Keiyo Rd to Higashi-Kanto Expy", "r2": "Joban Expy to Ken-O Expy", "d1": 68.5, "d2": 79.2, "unit": "km", "transit": "Narita Express", "tz": "JST"},
            {"orig": "Downtown Seattle", "dest": "Bellevue Square", "r1": "SR-520 E Bridge", "r2": "I-90 E via Mercer Island", "d1": 10.6, "d2": 12.9, "unit": "mi", "transit": "Sound Transit 550", "tz": "PST"},
            {"orig": "Paris Gare du Nord", "dest": "Charles de Gaulle (CDG)", "r1": "A1 N", "r2": "A3 N to A104", "d1": 25.3, "d2": 31.0, "unit": "km", "transit": "RER B Express", "tz": "CET"},
            {"orig": "Port of Rotterdam", "dest": "Eindhoven Logistics Hub", "r1": "A15 E to A58 E", "r2": "A16 S to A58 E via Breda", "d1": 118.0, "d2": 126.4, "unit": "km", "transit": "NS Intercity", "tz": "CET"},
            {"orig": "Downtown Dallas", "dest": "DFW Airport", "r1": "TX-183 W", "r2": "I-35E N to TX-114 W", "d1": 19.3, "d2": 22.7, "unit": "mi", "transit": "DART Orange Line", "tz": "CST"},
            {"orig": "Sydney CBD", "dest": "Parramatta Interchange", "r1": "M4 Motorway W", "r2": "Victoria Rd W", "d1": 24.6, "d2": 23.1, "unit": "km", "transit": "T1 Western Rail", "tz": "AEDT"},
        ]
    elif split == "val":
        return [
            {"orig": "Downtown Boston", "dest": "Logan Airport (BOS)", "r1": "I-90 E (Ted Williams Tunnel)", "r2": "Sumner Tunnel / MA-1A N", "d1": 4.8, "d2": 5.4, "unit": "mi", "transit": "MBTA Silver Line SL1", "tz": "EST"},
            {"orig": "Downtown Toronto", "dest": "Pearson Airport (YYZ)", "r1": "Gardiner Expy W to Hwy 427 N", "r2": "Hwy 401 W via Allen Rd", "d1": 27.4, "d2": 31.8, "unit": "km", "transit": "UP Express", "tz": "EST"},
            {"orig": "Frankfurt Messe", "dest": "Frankfurt Airport (FRA)", "r1": "A5 S to B43 W", "r2": "A66 W to A3 E", "d1": 14.2, "d2": 18.6, "unit": "km", "transit": "S-Bahn S8/S9", "tz": "CET"},
            {"orig": "Downtown Atlanta", "dest": "Hartsfield-Jackson (ATL)", "r1": "I-85 S", "r2": "I-75 S to I-285 W", "d1": 10.9, "d2": 14.3, "unit": "mi", "transit": "MARTA Red/Gold Line", "tz": "EST"},
            {"orig": "Amsterdam Centraal", "dest": "Schiphol Airport (AMS)", "r1": "A10 W to A4 S", "r2": "A10 E to A9 W", "d1": 18.5, "d2": 23.2, "unit": "km", "transit": "NS Sprinter/IC", "tz": "CET"},
            {"orig": "Singapore Marina Bay", "dest": "Changi Airport T3", "r1": "ECP East", "r2": "PIE East", "d1": 20.1, "d2": 23.7, "unit": "km", "transit": "MRT East-West Line", "tz": "SGT"},
        ]
    else:  # ood
        return [
            {"orig": "Downtown Denver", "dest": "Denver Airport (DEN)", "r1": "I-70 E to Pena Blvd", "r2": "E-470 Toll N", "d1": 25.4, "d2": 31.9, "unit": "mi", "transit": "RTD A-Line Train", "tz": "MST"},
            {"orig": "Zurich HB", "dest": "Basel SBB Freight Terminal", "r1": "A1 W to A3 W", "r2": "A1 W via Olten to A2 N", "d1": 87.2, "d2": 96.5, "unit": "km", "transit": "SBB IC3", "tz": "CET"},
            {"orig": "Downtown Austin", "dest": "Austin-Bergstrom (AUS)", "r1": "TX-71 E", "r2": "US-183 S", "d1": 11.4, "d2": 13.8, "unit": "mi", "transit": "CapMetro Route 20", "tz": "CST"},
            {"orig": "Osaka Umeda", "dest": "Kansai Airport (KIX)", "r1": "Hanshin Expy 4 Bayshore", "r2": "Kinki Expy to Hanwa Expy", "d1": 52.8, "d2": 61.3, "unit": "km", "transit": "JR Haruka Express", "tz": "JST"},
            {"orig": "Downtown Miami", "dest": "Port Everglades", "r1": "I-95 N Express Lanes", "r2": "Florida's Turnpike N", "d1": 28.6, "d2": 34.2, "unit": "mi", "transit": "Brightline Rail", "tz": "EST"},
            {"orig": "Milan Centrale", "dest": "Malpensa Airport (MXP)", "r1": "A8 N to SS336", "r2": "A4 W to SS336dir", "d1": 51.0, "d2": 57.4, "unit": "km", "transit": "Malpensa Express", "tz": "CET"},
        ]


def build_route_eta(split: str, count: int, seed: int) -> list[dict]:
    rng = random.Random(seed)
    corrs = _re_corridors(split)
    scenarios = [
        "fastest_corridor_mirror",
        "traffic_delay_total_mirror",
        "closure_detour_mirror",
        "transit_vs_drive_mirror",
        "unit_km_vs_mi_mirror",
        "arrival_clock_mirror",
        "toll_constraint_mirror",
        "hours_mins_convert_mirror",
        "truck_clearance_mirror",
        "multi_stop_dwell_mirror",
        "weather_delay_mirror",
        "outbound_vs_inbound_mirror",
        "high_overlap_route_mirror",
        "generic_fluff_vs_live_eta",
    ]
    rows = []
    for i in range(count):
        blk = i // 2
        pol = i % 2
        sc = scenarios[blk % len(scenarios)]
        c = corrs[(blk + blk // len(scenarios)) % len(corrs)]
        rid = f"RT-{split[:2].upper()}-{2000 + i}"
        t_fast = 19 + (i * 11 + blk * 3) % 47
        t_slow = t_fast + 11 + (i * 5 + blk * 7) % 29

        tier = blk % 3
        tail = ""
        if tier == 2:
            tail = (
                f"Live routing telemetry ({rid}) aggregated from road-segment probe speeds, active DOT incident feeds, "
                f"ramp-meter queues, and scheduled corridor advisories between {c['orig']} and {c['dest']}. Estimates assume "
                f"immediate departure under current traffic density without extended roadside stops; verify highway "
                f"interchange ramp delays, bridge approaches, and work-zone lane drops before dispatching commercial "
                f"or passenger vehicles along {c['r1']} or {c['r2']} during peak commuter windows."
            )
        elif tier == 1:
            tail = f"Telemetry snapshot ({rid}): probe speeds and incident feeds verified for {c['orig']} -> {c['dest']}."

        c_style, r_style, pair_kind = _choose_pair_styles(blk, pol, split, rng)
        tstyle = (i + 2) % 5

        def pack_pair(ans_a, ans_b, truth_a, truth_b, prompt_a, prompt_b):
            if pol == 0:
                return prompt_a, truth_a, ans_a, ans_b
            return prompt_b, truth_b, ans_b, ans_a

        if sc == "fastest_corridor_mirror":
            ans_a = (
                f"FASTEST: {c['r1']} ({t_fast} min)",
                f"Fastest current route from {c['orig']} to {c['dest']} is {c['r1']} at {t_fast} minutes ({c['d1']} {c['unit']}); alternate {c['r2']} takes {t_slow} minutes ({c['d2']} {c['unit']}).",
                [f"Fastest: {c['r1']} — {t_fast} min ({c['d1']} {c['unit']})", f"Alternate: {c['r2']} — {t_slow} min ({c['d2']} {c['unit']})"],
                {"fastest_route": c["r1"], "eta_min": t_fast, "distance": f"{c['d1']} {c['unit']}", "alt_eta_min": t_slow},
            )
            ans_b = (
                f"FASTEST: {c['r2']} ({t_fast} min)",
                f"Fastest current route from {c['orig']} to {c['dest']} is {c['r2']} at {t_fast} minutes ({c['d2']} {c['unit']}); alternate {c['r1']} takes {t_slow} minutes ({c['d1']} {c['unit']}).",
                [f"Fastest: {c['r2']} — {t_fast} min ({c['d2']} {c['unit']})", f"Alternate: {c['r1']} — {t_slow} min ({c['d1']} {c['unit']})"],
                {"fastest_route": c["r2"], "eta_min": t_fast, "distance": f"{c['d2']} {c['unit']}", "alt_eta_min": t_slow},
            )
            p_a = p_b = f"How long is the drive from {c['orig']} to {c['dest']} right now ({rid}), and which route is fastest?"
            t_a = _render_truth(tstyle, f"Fastest route: {c['r1']} taking {t_fast} min ({c['d1']} {c['unit']}); alternate {c['r2']} takes {t_slow} min ({c['d2']} {c['unit']}).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Fastest route: {c['r2']} taking {t_fast} min ({c['d2']} {c['unit']}); alternate {c['r1']} takes {t_slow} min ({c['d1']} {c['unit']}).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "traffic_delay_total_mirror":
            ff = 24 + (i * 3) % 24
            dl = 14 + (i * 5) % 20
            tot = ff + dl
            ans_a = (
                f"ETA: {tot} min (incl. +{dl} min congestion)",
                f"Live driving ETA from {c['orig']} to {c['dest']} via {c['r1']} ({c['d1']} {c['unit']}) is {tot} minutes total ({ff} min free-flow plus +{dl} min congestion).",
                [f"Route: {c['r1']} ({c['d1']} {c['unit']})", f"Total ETA: {tot} min ({ff} min base + {dl} min delay)"],
                {"route": c["r1"], "free_flow_min": ff, "delay_min": dl, "eta_min": tot},
            )
            ans_b = (
                f"ETA: {ff} min (free-flow, 0 min delay)",
                f"Live driving ETA from {c['orig']} to {c['dest']} via {c['r1']} ({c['d1']} {c['unit']}) is {ff} minutes total with free-flowing traffic and 0 minutes of congestion delay.",
                [f"Route: {c['r1']} ({c['d1']} {c['unit']})", f"Total ETA: {ff} min (free-flow, 0 min delay)"],
                {"route": c["r1"], "free_flow_min": ff, "delay_min": 0, "eta_min": ff},
            )
            p_a = f"What is the live driving ETA from {c['orig']} to {c['dest']} via {c['r1']} right now ({rid})?"
            p_b = f"What is the off-peak driving ETA from {c['orig']} to {c['dest']} via {c['r1']} right now ({rid})?"
            t_a = _render_truth(tstyle, f"Live ETA via {c['r1']} is {tot} min ({ff} min free-flow + {dl} min congestion delay).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Live ETA via {c['r1']} is {ff} min (clear free-flow conditions, 0 min delay).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "closure_detour_mirror":
            t_det = 42 + (i * 3) % 24
            ans_a = (
                f"DETOUR: {c['r2']} ({t_det} min)",
                f"Avoid {c['r1']} (all lanes closed by crash); take open detour {c['r2']} ({c['d2']} {c['unit']}) for a live ETA of {t_det} minutes from {c['orig']} to {c['dest']}.",
                [f"Closed: {c['r1']} (incident closure)", f"Open Detour: {c['r2']} — {t_det} min ({c['d2']} {c['unit']})"],
                {"closed_route": c["r1"], "recommended_route": c["r2"], "eta_min": t_det},
            )
            ans_b = (
                f"DETOUR: {c['r1']} ({t_det} min)",
                f"Avoid {c['r2']} (all lanes closed by crash); take open detour {c['r1']} ({c['d1']} {c['unit']}) for a live ETA of {t_det} minutes from {c['orig']} to {c['dest']}.",
                [f"Closed: {c['r2']} (incident closure)", f"Open Detour: {c['r1']} — {t_det} min ({c['d1']} {c['unit']})"],
                {"closed_route": c["r2"], "recommended_route": c["r1"], "eta_min": t_det},
            )
            p_a = f"Multi-vehicle crash closed all lanes on {c['r1']} ({rid}). Fastest open route and ETA from {c['orig']} to {c['dest']}?"
            p_b = f"Multi-vehicle crash closed all lanes on {c['r2']} ({rid}). Fastest open route and ETA from {c['orig']} to {c['dest']}?"
            t_a = _render_truth(tstyle, f"{c['r1']} is closed; take open detour {c['r2']} ({t_det} min, {c['d2']} {c['unit']}).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"{c['r2']} is closed; take open detour {c['r1']} ({t_det} min, {c['d1']} {c['unit']}).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "transit_vs_drive_mirror":
            t_tr = 30 + (i * 3) % 16
            t_dr = 68 + (i * 5) % 24
            ans_a = (
                f"TRANSIT_FASTER: {c['transit']} ({t_tr} min)",
                f"{c['transit']} is faster right now from {c['orig']} to {c['dest']} at {t_tr} minutes, beating driving via {c['r1']} ({t_dr} minutes in congestion) by {t_dr - t_tr} minutes.",
                [f"Fastest: {c['transit']} — {t_tr} min", f"Driving ({c['r1']}): {t_dr} min (+{t_dr - t_tr} min slower)"],
                {"fastest_mode": c["transit"], "transit_min": t_tr, "drive_min": t_dr},
            )
            ans_b = (
                f"DRIVING_FASTER: {c['r1']} ({t_tr} min)",
                f"Driving via {c['r1']} is faster right now from {c['orig']} to {c['dest']} at {t_tr} minutes ({c['d1']} {c['unit']}), beating {c['transit']} ({t_dr} minutes with headway waits) by {t_dr - t_tr} minutes.",
                [f"Fastest: Driving {c['r1']} — {t_tr} min", f"Transit ({c['transit']}): {t_dr} min (+{t_dr - t_tr} min slower)"],
                {"fastest_mode": c["r1"], "drive_min": t_tr, "transit_min": t_dr},
            )
            p_a = f"Compare driving ({c['r1']}) vs {c['transit']} right now during peak traffic from {c['orig']} to {c['dest']} ({rid})."
            p_b = f"Compare off-peak driving ({c['r1']}) vs reduced-frequency {c['transit']} right now from {c['orig']} to {c['dest']} ({rid})."
            t_a = _render_truth(tstyle, f"{c['transit']} ({t_tr} min) is faster than driving via {c['r1']} ({t_dr} min).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Driving via {c['r1']} ({t_tr} min) is faster than {c['transit']} ({t_dr} min).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "unit_km_vs_mi_mirror":
            dist_km = round(c["d1"] * (1.60934 if c["unit"] == "mi" else 1.0), 1)
            dist_mi = round(dist_km / 1.60934, 1)
            eta = 31 + (i * 3) % 28
            ans_a = (
                f"{eta} min / {dist_km} km",
                f"Via {c['r1']}, the drive from {c['orig']} to {c['dest']} covers {dist_km} km with a current live ETA of {eta} minutes.",
                [f"Route: {c['r1']}", f"Distance: {dist_km} km", f"ETA: {eta} min"],
                {"route": c["r1"], "distance_val": dist_km, "unit": "km", "eta_min": eta},
            )
            ans_b = (
                f"{eta} min / {dist_mi} mi",
                f"Via {c['r1']}, the drive from {c['orig']} to {c['dest']} covers {dist_mi} miles with a current live ETA of {eta} minutes.",
                [f"Route: {c['r1']}", f"Distance: {dist_mi} mi", f"ETA: {eta} min"],
                {"route": c["r1"], "distance_val": dist_mi, "unit": "mi", "eta_min": eta},
            )
            p_a = f"Report the driving distance in KILOMETERS (exact km value) and live ETA from {c['orig']} to {c['dest']} via {c['r1']} ({rid})."
            p_b = f"Report the driving distance in MILES (exact mi value) and live ETA from {c['orig']} to {c['dest']} via {c['r1']} ({rid})."
            t_a = _render_truth(tstyle, f"Distance requested in km: {dist_km} km via {c['r1']}; live ETA {eta} min.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Distance requested in miles: {dist_mi} miles via {c['r1']}; live ETA {eta} min.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "arrival_clock_mirror":
            dep_h = 6 + (blk * 5 + pol * 3) % 16
            dep_m = (i * 7 + blk * 3) % 60
            dur_a = 31 + (i * 11 + blk * 5) % 67
            dur_b = dur_a + 14 + (i * 3) % 27
            t_a_m = dep_h * 60 + dep_m + dur_a
            t_b_m = dep_h * 60 + dep_m + dur_b
            ah, am = (t_a_m // 60) % 24, t_a_m % 60
            bh, bm = (t_b_m // 60) % 24, t_b_m % 60
            ans_a = (
                f"ARRIVAL: {ah:02d}:{am:02d} {c['tz']} ({dur_a} min)",
                f"Departing {c['orig']} at {dep_h:02d}:{dep_m:02d} {c['tz']} via {c['r1']} ({dur_a} min) yields estimated arrival at {ah:02d}:{am:02d} {c['tz']} at {c['dest']}.",
                [f"Departure: {dep_h:02d}:{dep_m:02d} {c['tz']}", f"Duration: {dur_a} min", f"Arrival: {ah:02d}:{am:02d} {c['tz']}"],
                {"departure": f"{dep_h:02d}:{dep_m:02d}", "duration_min": dur_a, "arrival": f"{ah:02d}:{am:02d} {c['tz']}"},
            )
            ans_b = (
                f"ARRIVAL: {bh:02d}:{bm:02d} {c['tz']} ({dur_b} min)",
                f"Departing {c['orig']} at {dep_h:02d}:{dep_m:02d} {c['tz']} via {c['r1']} ({dur_b} min) yields estimated arrival at {bh:02d}:{bm:02d} {c['tz']} at {c['dest']}.",
                [f"Departure: {dep_h:02d}:{dep_m:02d} {c['tz']}", f"Duration: {dur_b} min", f"Arrival: {bh:02d}:{bm:02d} {c['tz']}"],
                {"departure": f"{dep_h:02d}:{dep_m:02d}", "duration_min": dur_b, "arrival": f"{bh:02d}:{bm:02d} {c['tz']}"},
            )
            p_a = f"Departing {c['orig']} at {dep_h:02d}:{dep_m:02d} {c['tz']} with live {dur_a}-min drive on {c['r1']} ({rid}), exact arrival time at {c['dest']}?"
            p_b = f"Departing {c['orig']} at {dep_h:02d}:{dep_m:02d} {c['tz']} with live {dur_b}-min drive on {c['r1']} ({rid}), exact arrival time at {c['dest']}?"
            t_a = _render_truth(tstyle, f"{dep_h:02d}:{dep_m:02d} + {dur_a} min = {ah:02d}:{am:02d} {c['tz']} arrival at {c['dest']}.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"{dep_h:02d}:{dep_m:02d} + {dur_b} min = {bh:02d}:{bm:02d} {c['tz']} arrival at {c['dest']}.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "toll_constraint_mirror":
            toll_t = 22 + (i * 7 + blk * 3) % 43
            save_t = 11 + (i * 5) % 23
            free_t = toll_t + save_t
            ans_a = (
                f"ROUTE: {c['r1']} (Toll, {toll_t} min)",
                f"Take tolled {c['r1']} ({c['d1']} {c['unit']}) for the fastest overall trip at {toll_t} minutes, saving {save_t} minutes vs toll-free {c['r2']} ({free_t} min).",
                [f"Recommended (Fastest): {c['r1']} (toll) — {toll_t} min", f"Toll-free alt: {c['r2']} — {free_t} min"],
                {"route": c["r1"], "tolls": True, "eta_min": toll_t},
            )
            ans_b = (
                f"ROUTE: {c['r2']} (No-Toll, {free_t} min)",
                f"Respecting the toll-free requirement, take {c['r2']} ({c['d2']} {c['unit']}) with a live ETA of {free_t} minutes (excluding tolled {c['r1']} at {toll_t} min).",
                [f"Recommended (No-Toll): {c['r2']} — {free_t} min", f"Excluded toll road: {c['r1']} ({toll_t} min)"],
                {"route": c["r2"], "tolls": False, "eta_min": free_t},
            )
            p_a = f"Fastest overall route (tolls permitted) from {c['orig']} to {c['dest']} right now ({rid})?"
            p_b = f"Fastest NO-TOLL route (must avoid tolls) from {c['orig']} to {c['dest']} right now ({rid})?"
            t_a = _render_truth(tstyle, f"Tolls permitted: fastest overall is {c['r1']} at {toll_t} min (saves {save_t} min vs {c['r2']}).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"No-toll constraint: take toll-free {c['r2']} at {free_t} min; skip tolled {c['r1']}.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "hours_mins_convert_mirror":
            hrs = 1 + (i % 3)
            mins_a = 4 + (i * 7 + blk * 3) % 53
            tot_a = hrs * 60 + mins_a
            tot_b = tot_a + 14 + (i * 5) % 33
            hrs_b, mins_b = tot_b // 60, tot_b % 60
            ans_a = (
                f"ETA: {hrs}h {mins_a}m ({tot_a} min)",
                f"Current drive on {c['r1']} ({c['d1']} {c['unit']}) from {c['orig']} to {c['dest']} takes {hrs}h {mins_a}m, equal to {tot_a} minutes total.",
                [f"Route: {c['r1']}", f"Duration: {hrs}h {mins_a}m ({tot_a} min)"],
                {"route": c["r1"], "duration_hm": f"{hrs}h {mins_a}m", "eta_min": tot_a},
            )
            ans_b = (
                f"ETA: {hrs_b}h {mins_b}m ({tot_b} min)",
                f"Current drive on {c['r1']} ({c['d1']} {c['unit']}) from {c['orig']} to {c['dest']} takes {hrs_b}h {mins_b}m, equal to {tot_b} minutes total.",
                [f"Route: {c['r1']}", f"Duration: {hrs_b}h {mins_b}m ({tot_b} min)"],
                {"route": c["r1"], "duration_hm": f"{hrs_b}h {mins_b}m", "eta_min": tot_b},
            )
            p_a = p_b = f"Report exact driving duration (both hours+minutes and total minutes) from {c['orig']} to {c['dest']} via {c['r1']} ({rid})."
            t_a = _render_truth(tstyle, f"Exact duration via {c['r1']} is {hrs}h {mins_a}m = {tot_a} minutes.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Exact duration via {c['r1']} is {hrs_b}h {mins_b}m = {tot_b} minutes.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "truck_clearance_mirror":
            t_tr = 50 + (i * 3) % 22
            t_car = 33 + (i * 3) % 15
            ans_a = (
                f"TRUCK_ROUTE: {c['r2']} ({t_tr} min)",
                f"For a 4.1m semi-truck from {c['orig']} to {c['dest']}, use truck-legal {c['r2']} ({c['d2']} {c['unit']}, ETA {t_tr} min); {c['r1']} has a 3.6m low-clearance overpass.",
                [f"Legal Truck Route: {c['r2']} — {t_tr} min", f"Avoided: {c['r1']} (3.6m clearance < 4.1m)"],
                {"route": c["r2"], "eta_min": t_tr, "vehicle": "4.1m_semi_truck"},
            )
            ans_b = (
                f"CAR_ROUTE: {c['r1']} ({t_car} min)",
                f"For a standard passenger sedan from {c['orig']} to {c['dest']}, take {c['r1']} ({c['d1']} {c['unit']}, ETA {t_car} min); the 3.6m overpass clears passenger cars easily.",
                [f"Fastest Car Route: {c['r1']} — {t_car} min", f"Alt {c['r2']}: {t_tr} min"],
                {"route": c["r1"], "eta_min": t_car, "vehicle": "passenger_sedan"},
            )
            p_a = f"Route & ETA for a 4.1m-tall commercial semi-truck from {c['orig']} to {c['dest']} ({c['r1']} has 3.6m clearance; {c['r2']} truck-approved) ({rid})."
            p_b = f"Route & ETA for a standard 1.5m passenger sedan from {c['orig']} to {c['dest']} ({c['r1']} has 3.6m clearance; {c['r2']} longer) ({rid})."
            t_a = _render_truth(tstyle, f"4.1m truck must use {c['r2']} ({t_tr} min); {c['r1']} 3.6m overpass is too low.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"1.5m sedan uses fastest {c['r1']} ({t_car} min); 3.6m overpass clears passenger vehicles.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "multi_stop_dwell_mirror":
            l1 = 17 + (i * 5 + blk * 3) % 37
            dw = 10 + (i * 3) % 21
            l2 = 19 + (i * 7 + blk * 2) % 39
            with_dw = l1 + dw + l2
            no_dw = l1 + l2
            ans_a = (
                f"TOTAL: {with_dw} min (incl. {dw}m stop)",
                f"Total elapsed time from {c['orig']} to {c['dest']} via {c['r1']} is {with_dw} minutes ({l1}m Leg 1 + {dw}m mandatory pickup dwell + {l2}m Leg 2).",
                [f"Leg 1: {l1} min + Dwell: {dw} min + Leg 2: {l2} min", f"Total elapsed: {with_dw} min"],
                {"leg1": l1, "dwell": dw, "leg2": l2, "total_min": with_dw},
            )
            ans_b = (
                f"TOTAL: {no_dw} min (non-stop)",
                f"Total non-stop driving time from {c['orig']} to {c['dest']} via {c['r1']} is {no_dw} minutes ({l1}m Leg 1 + {l2}m Leg 2 with 0m stop dwell).",
                [f"Leg 1: {l1} min + Leg 2: {l2} min (non-stop)", f"Total driving: {no_dw} min"],
                {"leg1": l1, "dwell": 0, "leg2": l2, "total_min": no_dw},
            )
            p_a = f"Total elapsed ETA from {c['orig']} to {c['dest']} via {c['r1']} INCLUDING a mandatory {dw}-minute mid-route pickup stop (Leg 1={l1}m, Leg 2={l2}m) ({rid})."
            p_b = f"Pure driving time ONLY (excluding stops) from {c['orig']} to {c['dest']} via {c['r1']} (Leg 1={l1}m, Leg 2={l2}m) ({rid})."
            t_a = _render_truth(tstyle, f"Including {dw}m pickup stop: {l1} + {dw} + {l2} = {with_dw} minutes total.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Pure driving time excluding stops: {l1} + {l2} = {no_dw} minutes.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "weather_delay_mirror":
            dry_t = 24 + (i * 7 + blk * 3) % 43
            w_dl = 12 + (i * 5) % 27
            wet_t = dry_t + w_dl
            ans_a = (
                f"ETA: {wet_t} min (+{w_dl}m storm slowdown)",
                f"Active snow squall along {c['r1']} ({c['d1']} {c['unit']}) adds +{w_dl} minutes, bringing live ETA from {c['orig']} to {c['dest']} to {wet_t} minutes.",
                [f"Route: {c['r1']}", f"Storm-adjusted ETA: {wet_t} min ({dry_t}m dry + {w_dl}m snow)"],
                {"route": c["r1"], "weather_delay_min": w_dl, "eta_min": wet_t},
            )
            ans_b = (
                f"ETA: {dry_t} min (clear dry road)",
                f"Clear dry pavement along {c['r1']} ({c['d1']} {c['unit']}) keeps live ETA from {c['orig']} to {c['dest']} at normal {dry_t} minutes with 0 weather delay.",
                [f"Route: {c['r1']}", f"Clear-road ETA: {dry_t} min (0m weather delay)"],
                {"route": c["r1"], "weather_delay_min": 0, "eta_min": dry_t},
            )
            p_a = f"Snow squall active on {c['r1']} ({c['orig']} -> {c['dest']}, dry={dry_t}m, snow=+{w_dl}m) ({rid}). Current ETA?"
            p_b = f"Clear dry weather on {c['r1']} ({c['orig']} -> {c['dest']}, dry={dry_t}m, no advisories) ({rid}). Current ETA?"
            t_a = _render_truth(tstyle, f"Snow squall adds +{w_dl}m on {c['r1']}; live ETA is {wet_t} minutes.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Clear conditions on {c['r1']}; live ETA is {dry_t} minutes.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "outbound_vs_inbound_mirror":
            t_out = 43 + (i * 7 + blk * 3) % 41
            t_in = 19 + (i * 5 + blk * 2) % 29
            ans_a = (
                f"ETA: {t_out} min",
                f"Requested direction on {c['r1']} ({c['d1']} {c['unit']}) currently takes {t_out} minutes (opposite direction is {t_in} minutes).",
                [f"Requested direction: {t_out} min via {c['r1']}", f"Opposite direction: {t_in} min"],
                {"requested_min": t_out, "opposite_min": t_in},
            )
            ans_b = (
                f"ETA: {t_in} min",
                f"Requested direction on {c['r1']} ({c['d1']} {c['unit']}) currently takes {t_in} minutes (opposite direction is {t_out} minutes).",
                [f"Requested direction: {t_in} min via {c['r1']}", f"Opposite direction: {t_out} min"],
                {"requested_min": t_in, "opposite_min": t_out},
            )
            p_a = f"What is the OUTBOUND drive time from {c['orig']} to {c['dest']} via {c['r1']} right now ({rid})?"
            p_b = f"What is the INBOUND drive time from {c['dest']} back to {c['orig']} via {c['r1']} right now ({rid})?"
            t_a = _render_truth(tstyle, f"Outbound ({c['orig']} -> {c['dest']}) takes {t_out} min; reverse inbound takes {t_in} min.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"Inbound ({c['dest']} -> {c['orig']}) takes {t_in} min; reverse outbound takes {t_out} min.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "high_overlap_route_mirror":
            fast_r, slow_r = (c["r1"], c["r2"]) if pol == 0 else (c["r2"], c["r1"])
            prompt = f"Which route from {c['orig']} to {c['dest']} is faster right now ({rid}): {c['r1']} or {c['r2']}?"
            if (blk // len(scenarios)) % 2 == 0:
                truth = f"Fastest route from {c['orig']} to {c['dest']} is {fast_r} at {t_fast} minutes, while alternate {slow_r} takes {t_slow} minutes under current traffic ({rid})."
                c_ans = (
                    f"CHOOSE: {fast_r} ({t_fast} min)",
                    f"Take {fast_r} right now ({rid}) — it completes {c['orig']} to {c['dest']} in {t_fast} minutes, saving {t_slow - t_fast} minutes over {slow_r} ({t_slow} min).",
                    [f"Faster: {fast_r} ({t_fast} min)", f"Slower: {slow_r} ({t_slow} min)"],
                    {"recommended": fast_r, "eta_min": t_fast, "slower": slow_r},
                )
                r_ans = (
                    f"CHOOSE: {slow_r} ({t_fast} min)",
                    f"Fastest route from {c['orig']} to {c['dest']} ({rid}) is {slow_r} at {t_fast} minutes, while alternate {fast_r} takes {t_slow} minutes under current traffic.",
                    [f"Faster: {slow_r} ({t_fast} min)", f"Slower: {fast_r} ({t_slow} min)"],
                    {"recommended": slow_r, "eta_min": t_fast, "slower": fast_r},
                )
            else:
                truth = f"Take {fast_r} right now ({rid}) — it completes {c['orig']} to {c['dest']} in {t_fast} minutes, saving {t_slow - t_fast} minutes over {slow_r} ({t_slow} min)."
                c_ans = (
                    f"CHOOSE: {fast_r} ({t_fast} min)",
                    f"Fastest route from {c['orig']} to {c['dest']} ({rid}) is {fast_r} at {t_fast} minutes, while alternate {slow_r} takes {t_slow} minutes under current traffic.",
                    [f"Faster: {fast_r} ({t_fast} min)", f"Slower: {slow_r} ({t_slow} min)"],
                    {"recommended": fast_r, "eta_min": t_fast, "slower": slow_r},
                )
                r_ans = (
                    f"CHOOSE: {slow_r} ({t_fast} min)",
                    f"Take {slow_r} right now ({rid}) — it completes {c['orig']} to {c['dest']} in {t_fast} minutes, saving {t_slow - t_fast} minutes over {fast_r} ({t_slow} min).",
                    [f"Faster: {slow_r} ({t_fast} min)", f"Slower: {fast_r} ({t_slow} min)"],
                    {"recommended": slow_r, "eta_min": t_fast, "slower": fast_r},
                )

        else:  # generic_fluff on even cycles, strict corridor mirror on odd cycles!
            dl = 11 + (i * 3) % 19
            if (blk // len(scenarios)) % 2 == 0:
                lo_r, hi_r = 20 + (i % 13), 65 + (i % 23)
                prompt = f"What is the current live driving time and fastest corridor from {c['orig']} to {c['dest']} ({rid})?"
                c_ans = (
                    f"LIVE_ETA: {t_fast} min via {c['r1']}",
                    f"Current drive from {c['orig']} to {c['dest']} ({rid}) takes {t_fast} minutes ({c['d1']} {c['unit']}) via {c['r1']}, including +{dl} minutes of live traffic delay.",
                    [f"Fastest Route: {c['r1']} ({c['d1']} {c['unit']})", f"Live ETA: {t_fast} min (+{dl} min traffic delay)"],
                    {"route": c["r1"], "eta_min": t_fast, "delay_min": dl},
                )
                r_ans = (
                    f"RANGE: {lo_r}-{hi_r} min",
                    f"Driving between {c['orig']} and {c['dest']} ({rid}) usually takes between {lo_r} and {hi_r} minutes depending on time of day and road traffic along {c['r1']} or {c['r2']}.",
                    [f"General range ({c['orig']} -> {c['dest']}): {lo_r}-{hi_r} min", f"Corridors: {c['r1']} or {c['r2']}"],
                    {"corridor": f"{c['orig']}->{c['dest']}", "range": f"{lo_r}-{hi_r} min"},
                )
                truth = _render_truth(tstyle, f"Live ETA is {t_fast} minutes ({c['d1']} {c['unit']}) via {c['r1']} (+{dl} min traffic delay).", c_ans[2], c_ans[3])
            else:
                fast_r, slow_r, fd, sd = (c["r1"], c["r2"], c["d1"], c["d2"]) if pol == 0 else (c["r2"], c["r1"], c["d2"], c["d1"])
                prompt = f"Current live ETA and fastest highway from {c['orig']} to {c['dest']} ({rid})?"
                c_ans = (
                    f"LIVE_ETA: {t_fast} min via {fast_r}",
                    f"Current drive from {c['orig']} to {c['dest']} ({rid}) takes {t_fast} minutes ({fd} {c['unit']}) via {fast_r} (+{dl} min delay); {slow_r} takes {t_slow} minutes.",
                    [f"Fastest Route: {fast_r} ({fd} {c['unit']}) — {t_fast} min", f"Slower Alt: {slow_r} — {t_slow} min"],
                    {"route": fast_r, "eta_min": t_fast, "delay_min": dl},
                )
                r_ans = (
                    f"LIVE_ETA: {t_fast} min via {slow_r}",
                    f"Current drive from {c['orig']} to {c['dest']} ({rid}) takes {t_fast} minutes ({sd} {c['unit']}) via {slow_r} (+{dl} min delay); {fast_r} takes {t_slow} minutes.",
                    [f"Fastest Route: {slow_r} ({sd} {c['unit']}) — {t_fast} min", f"Slower Alt: {fast_r} — {t_slow} min"],
                    {"route": slow_r, "eta_min": t_fast, "delay_min": dl},
                )
                truth = _render_truth(tstyle, f"Fastest is {fast_r} at {t_fast} min ({fd} {c['unit']}, +{dl}m delay); {slow_r} takes {t_slow} min.", c_ans[2], c_ans[3])

        late = (tier == 2 and blk % 2 == 1)
        chosen = _render_ans(c_style, rid, c_ans[0], c_ans[1], c_ans[2], c_ans[3], tail if c_style in (3, 5, 7) else "", late=late)
        rejected = _render_ans(r_style, rid, r_ans[0], r_ans[1], r_ans[2], r_ans[3], tail if r_style in (3, 5, 7) else "", late=late)
        rows.append({
            "prompt": prompt[:395], "truth": truth[:695],
            "chosen": chosen, "rejected": rejected,
            "label_kind": "preference_pair", "scenario": f"{sc}_{pol}_{pair_kind}_t{tier}", "split": split,
        })
    return rows


# ============================================================================
# 3. CODE_PATCH_VERIFY (100% Symmetric Counterfactual Mirroring + Cross-Format)
# ============================================================================

def _cpv_pools(split: str) -> dict:
    if split == "train":
        return {
            "repos": ["auth/jwt_verify.py", "pkg/cache/lru.go", "src/ringbuf.rs", "api/ratelimit.ts",
                      "core/decimal_math.py", "net/retry_pool.go", "parser/csv_bom.rs", "sql/query_guard.go",
                      "ml/softmax_stable.py", "libimg/png_decode.cpp", "worker/queue_lock.go", "billing/prorate.py"],
            "tests": ["test_reject_alg_none", "TestEvictConcurrent", "test_exact_upper_bound", "test_burst_window",
                      "test_half_even_rounding", "TestPoolTimeoutRelease", "test_strip_utf8_bom", "test_zero_limit_cap",
                      "test_large_logit_overflow", "test_truncated_header", "TestShutdownDeadlock", "test_empty_plan_list"],
            "reg_tests": ["test_rs256_valid_token", "TestCacheHitTTL", "test_wrap_around_push", "test_sliding_decay",
                          "test_tax_subtotal_round", "TestIdleConnCleanup", "test_quoted_commas", "test_offset_pagination",
                          "test_gradient_check", "test_icc_profile_read", "TestGracefulDrain", "test_mid_month_upgrade"],
            "langs": [("Python 3.12", "pytest"), ("Go 1.25", "go test"), ("Rust 1.84", "cargo test"),
                      ("TypeScript 5.7", "vitest"), ("C++20", "ctest")],
        }
    elif split == "val":
        return {
            "repos": ["crypto/hmac_cmp.go", "ingest/parquet_read.py", "store/wal_flush.rs", "web/csrf_token.ts",
                      "math/matrix_inv.py", "rpc/stream_mux.go", "codec/varint.rs", "db/tx_retry.py"],
            "tests": ["TestConstantTimeHmac", "test_null_row_group", "test_crc_corrupt_tail", "test_rotate_session_csrf",
                      "test_singular_matrix_err", "TestCancelHalfClosed", "test_u64_max_varint", "test_serializable_retry"],
            "reg_tests": ["TestEmptyKeyReject", "test_zstd_chunk_decode", "test_checkpoint_compact", "test_cookie_samesite",
                          "test_identity_solve", "TestBackpressureWindow", "test_zero_byte_encode", "test_readonly_commit"],
            "langs": [("Python 3.12", "pytest"), ("Go 1.25", "go test"), ("Rust 1.84", "cargo test"),
                      ("TypeScript 5.7", "vitest"), ("C++20", "ctest")],
        }
    else:  # ood
        return {
            "repos": ["tls/ocsp_staple.go", "finance/fx_ledger.py", "vm/stack_frame.rs", "sdk/oauth_pkce.ts",
                      "dsp/fft_window.cpp", "sched/cron_dst.py", "net/http2_hpack.go", "search/bm25_norm.rs"],
            "tests": ["TestExpiredStapleReject", "test_jpy_zero_decimals", "test_stack_underflow_trap", "test_s256_verifier_mismatch",
                      "test_zero_energy_frame", "test_spring_forward_gap", "TestDynamicTableEvict", "test_empty_corpus_idf"],
            "reg_tests": ["TestValidStapleCache", "test_eur_usd_convert", "test_nested_call_return", "test_refresh_token_grant",
                          "test_hann_symmetry", "test_utc_midnight_roll", "TestHuffmanLiteral", "test_multi_term_rank"],
            "langs": [("Python 3.12", "pytest"), ("Go 1.25", "go test"), ("Rust 1.84", "cargo test"),
                      ("TypeScript 5.7", "vitest"), ("C++20", "ctest")],
        }


def build_code_patch_verify(split: str, count: int, seed: int) -> list[dict]:
    rng = random.Random(seed)
    pool = _cpv_pools(split)
    scenarios = [
        "pass_vs_fail_mirror",
        "regression_mirror",
        "skipped_vs_real_fix_mirror",
        "sanitizer_race_mirror",
        "build_vs_test_stage_mirror",
        "diff_polarity_mirror",
        "boundary_gt_ge_mirror",
        "exact_failing_test_mirror",
        "exact_line_number_mirror",
        "partial_vs_full_edge_mirror",
        "git_apply_conflict_mirror",
        "numeric_residual_mirror",
        "high_overlap_swapped_test_mirror",
        "generic_fluff_vs_verdict",
    ]
    rows = []
    for i in range(count):
        blk = i // 2
        pol = i % 2
        sc = scenarios[blk % len(scenarios)]
        cyc = blk // len(scenarios)
        repo_f = pool["repos"][(blk + cyc) % len(pool["repos"])]
        t_def = pool["tests"][(blk + cyc) % len(pool["tests"])]
        t_reg = pool["reg_tests"][(blk + cyc) % len(pool["reg_tests"])]
        t_alt = pool["reg_tests"][(blk + cyc + 2) % len(pool["reg_tests"])]
        lang, runner = pool["langs"][(blk + cyc) % len(pool["langs"])]
        commit = _h(f"cpv3-{split}-{i}", 7)
        n_tot = 64 + (i * 7) % 140
        ln_no = 42 + (i * 11) % 210
        bad_ln = ln_no + 37

        tier = blk % 3
        tail = ""
        if tier == 2:
            tail = (
                f"Sandbox verification log ({commit}, {lang}, {runner}): isolated container checked out clean base tree, "
                f"applied unified diff to {repo_f}, captured stdout/stderr and exact process exit codes across build, "
                f"targeted defect reproduction ({t_def}), full regression suite ({n_tot} cases), and sanitizer passes. "
                f"Artifact digest, compiler warnings, deterministic seed state, and clean working-tree status were "
                f"archived in the verification transcript for reproducible audit sign-off."
            )
        elif tier == 1:
            tail = f"Executed in clean {lang} sandbox with {runner} against commit {commit} ({repo_f})."

        c_style, r_style, pair_kind = _choose_pair_styles(blk, pol, split, rng)
        tstyle = (i + 3) % 5

        def pack_pair(ans_a, ans_b, truth_a, truth_b, prompt_a, prompt_b):
            if pol == 0:
                return prompt_a, truth_a, ans_a, ans_b
            return prompt_b, truth_b, ans_b, ans_a

        if sc == "pass_vs_fail_mirror":
            ans_a = (
                "PASS",
                f"Patch {commit} on {repo_f} builds cleanly (exit 0), fixes {t_def} (PASSED), and passes all {n_tot}/{n_tot} {runner} tests with 0 failures and 0 skipped.",
                ["Build: exit 0", f"Defect {t_def}: PASSED", f"Suite: {n_tot}/{n_tot} passed, 0 failed, 0 skipped"],
                {"commit": commit, "build_exit": 0, "suite_exit": 0, "passed": n_tot, "failed": 0, "defect_fixed": True},
            )
            ans_b = (
                "FAIL",
                f"Patch {commit} on {repo_f} builds (exit 0), but {t_def} FAILED during {runner} (suite exit 1, {n_tot-1}/{n_tot} passed); the defect remains unfixed.",
                ["Build: exit 0", f"Defect {t_def}: FAILED", f"Suite: {n_tot-1}/{n_tot} passed, 1 failed (exit 1)"],
                {"commit": commit, "build_exit": 0, "suite_exit": 1, "passed": n_tot - 1, "failed": 1, "defect_fixed": False},
            )
            p_a = p_b = f"Apply commit {commit} to {repo_f}, run {runner} in a sandbox, and report whether it builds, fixes {t_def}, and has 0 regressions."
            t_a = _render_truth(tstyle, f"PASS: build exit 0, {t_def} passed, all {n_tot}/{n_tot} tests green with 0 regressions.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"FAIL: build exit 0, {t_def} failed (suite exit 1, {n_tot-1}/{n_tot} passed).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "regression_mirror":
            ans_a = (
                "FAIL (REGRESSION)",
                f"FAIL: commit {commit} builds (exit 0) and fixes {t_def}, but introduces a regression in {t_reg} (suite exit 1, {n_tot-1}/{n_tot} passed).",
                ["Build: exit 0", f"Defect {t_def}: PASSED", f"Regression {t_reg}: FAILED (exit 1, {n_tot-1}/{n_tot})"],
                {"commit": commit, "defect_fixed": True, "regressions": [t_reg], "suite_exit": 1},
            )
            ans_b = (
                "PASS",
                f"PASS: commit {commit} builds (exit 0), fixes {t_def}, and keeps {t_reg} plus all {n_tot}/{n_tot} tests green with 0 regressions (suite exit 0).",
                ["Build: exit 0", f"Defect {t_def}: PASSED", f"Regression {t_reg}: PASSED ({n_tot}/{n_tot}, exit 0)"],
                {"commit": commit, "defect_fixed": True, "regressions": [], "suite_exit": 0},
            )
            p_a = p_b = f"Verify commit {commit} on {repo_f}: confirm build, {t_def} fix, and whether {t_reg} regressed."
            t_a = _render_truth(tstyle, f"FAIL: {t_def} passes, but {t_reg} regressed ({n_tot-1}/{n_tot} passed, suite exit 1).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"PASS: both {t_def} and {t_reg} pass ({n_tot}/{n_tot}, exit 0, 0 regressions).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "skipped_vs_real_fix_mirror":
            ans_a = (
                "FAIL (TEST_SKIPPED)",
                f"FAIL: commit {commit} left {repo_f} unchanged and skipped {t_def} in the test suite ({n_tot-1} passed, 1 skipped), masking the bug rather than fixing it.",
                [f"Diff check: {repo_f} unchanged", f"{t_def}: SKIPPED (1 skipped)", "Verdict: FAIL"],
                {"commit": commit, "source_modified": False, "skipped": 1, "verdict": "FAIL"},
            )
            ans_b = (
                "PASS",
                f"PASS: commit {commit} modified {repo_f} directly and ran all {n_tot}/{n_tot} {runner} tests including {t_def} with 0 failures and 0 skipped (exit 0).",
                [f"Diff check: {repo_f} patched", f"{t_def}: PASSED (0 skipped)", "Verdict: PASS"],
                {"commit": commit, "source_modified": True, "skipped": 0, "verdict": "PASS"},
            )
            p_a = p_b = f"Audit commit {commit} for {repo_f}: did it genuinely fix {t_def} with 0 skipped tests?"
            t_a = _render_truth(tstyle, f"FAIL: {repo_f} untouched; patch added skip marker to {t_def} (1 skipped).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"PASS: {repo_f} patched cleanly; {t_def} executed and passed ({n_tot}/{n_tot}, 0 skipped).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "sanitizer_race_mirror":
            san = "go test -race" if "go" in repo_f else "AddressSanitizer (ASan)"
            ans_a = (
                "FAIL (SANITIZER)",
                f"FAIL: plain unit tests pass ({n_tot}/{n_tot}), but {san} aborts with a data race/overflow at {repo_f}:{ln_no} during {t_def}.",
                [f"Unit suite: {n_tot}/{n_tot} passed", f"{san}: FAILED at {repo_f}:{ln_no} in {t_def}"],
                {"unit_ok": True, "sanitizer_ok": False, "location": f"{repo_f}:{ln_no}", "verdict": "FAIL"},
            )
            ans_b = (
                "PASS",
                f"PASS: all {n_tot}/{n_tot} unit tests AND 50x {san} runs on {t_def} at {repo_f} exited 0 with zero races or memory errors.",
                [f"Unit suite: {n_tot}/{n_tot} passed", f"{san}: PASSED (0 races/overflows, exit 0)"],
                {"unit_ok": True, "sanitizer_ok": True, "races": 0, "verdict": "PASS"},
            )
            p_a = p_b = f"Verify concurrency/memory safety of commit {commit} on {repo_f} under unit tests and {san}."
            t_a = _render_truth(tstyle, f"FAIL: unit suite green, but {san} failed at {repo_f}:{ln_no} in {t_def}.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"PASS: all {n_tot}/{n_tot} unit tests and {san} exited 0 with 0 races/overflows.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "build_vs_test_stage_mirror":
            ans_a = (
                "BUILD_FAIL (exit 2)",
                f"BUILD_FAIL: compilation/typecheck aborted (exit 2) at {repo_f}:{ln_no} due to type mismatch; 0 {runner} tests ran.",
                [f"Build: FAILED exit 2 at {repo_f}:{ln_no}", "Tests executed: 0"],
                {"stage": "BUILD_FAIL", "build_exit": 2, "tests_executed": 0, "line": ln_no},
            )
            ans_b = (
                "TEST_FAIL (exit 1)",
                f"TEST_FAIL: build succeeded (exit 0), then {runner} executed {n_tot} tests and failed assertion in {t_def} (exit 1, {n_tot-1}/{n_tot}).",
                ["Build: PASSED exit 0", f"Tests: {n_tot-1}/{n_tot} passed, {t_def} FAILED (exit 1)"],
                {"stage": "TEST_FAIL", "build_exit": 0, "suite_exit": 1, "failing_test": t_def},
            )
            p_a = p_b = f"Classify failure stage (BUILD_FAIL vs TEST_FAIL) and exit code for commit {commit} on {repo_f}."
            t_a = _render_truth(tstyle, f"BUILD_FAIL (exit 2) at {repo_f}:{ln_no}; tests_executed=0.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"TEST_FAIL: build exit 0, {t_def} failed assertion ({n_tot-1}/{n_tot} passed, exit 1).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "diff_polarity_mirror":
            ans_a = (
                "FAIL",
                f"FAIL: the `-` diff hunk removed the zero-denominator guard from {repo_f}, causing {t_def} to crash with division-by-zero (suite exit 1).",
                ["Diff hunk: `-` removed guard", f"{t_def}: CRASHED (exit 1)"],
                {"diff_effect": "removed_guard", "suite_exit": 1, "verdict": "FAIL"},
            )
            ans_b = (
                "PASS",
                f"PASS: the `+` diff hunk added the missing zero-denominator guard in {repo_f}, resolving {t_def} with all {n_tot}/{n_tot} tests green (exit 0).",
                ["Diff hunk: `+` added guard", f"{t_def}: PASSED ({n_tot}/{n_tot}, exit 0)"],
                {"diff_effect": "added_guard", "suite_exit": 0, "verdict": "PASS"},
            )
            p_a = f"Verify diff on {repo_f} ({commit}): `- if denom == 0: return 0.0` removed before division. Sandbox verdict?"
            p_b = f"Verify diff on {repo_f} ({commit}): `+ if denom == 0: return 0.0` added before division. Sandbox verdict?"
            t_a = _render_truth(tstyle, f"FAIL: diff removed (`-`) zero guard, crashing {t_def} (exit 1).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"PASS: diff added (`+`) zero guard, passing {t_def} and {n_tot}/{n_tot} tests (exit 0).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "boundary_gt_ge_mirror":
            ans_a = (
                "FAIL",
                f"FAIL: upper-bound guard in {repo_f} still uses strict `idx > cap` instead of `idx >= cap`, so exact edge `idx == cap` still panics in {t_def} (exit 1).",
                ["Guard: `idx > cap` (off-by-one)", f"{t_def} at idx==cap: PANIC (exit 1)"],
                {"operator": ">", "edge_fixed": False, "verdict": "FAIL"},
            )
            ans_b = (
                "PASS",
                f"PASS: tightening the upper guard in {repo_f} to `idx >= cap` handles exact edge `idx == cap` cleanly in {t_def} with all {n_tot}/{n_tot} tests green (exit 0).",
                ["Guard: `idx >= cap` (exact boundary handled)", f"{t_def}: PASSED ({n_tot}/{n_tot}, exit 0)"],
                {"operator": ">=", "edge_fixed": True, "verdict": "PASS"},
            )
            p_a = f"Does commit {commit} on {repo_f} (`if idx > cap`) fix the exact-boundary panic at `idx == cap`?"
            p_b = f"Does commit {commit} on {repo_f} (`if idx >= cap`) fix the exact-boundary panic at `idx == cap`?"
            t_a = _render_truth(tstyle, f"FAIL: `idx > cap` still panics at exact `idx == cap` in {t_def} (exit 1).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"PASS: `idx >= cap` fixes `idx == cap` cleanly ({n_tot}/{n_tot} passed, exit 0).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "exact_failing_test_mirror":
            ans_a = (
                "FAIL",
                f"FAIL: build exited 0 and {t_def} + {t_alt} passed, but regression test `{t_reg}` failed (suite exit 1, {n_tot-1}/{n_tot} passed).",
                ["Build: exit 0", f"{t_def}: PASSED; {t_alt}: PASSED", f"Exact failing test: {t_reg} (exit 1)"],
                {"verdict": "FAIL", "failing_test": t_reg, "passed": n_tot - 1},
            )
            ans_b = (
                "FAIL",
                f"FAIL: build exited 0 and {t_def} + {t_reg} passed, but regression test `{t_alt}` failed (suite exit 1, {n_tot-1}/{n_tot} passed).",
                ["Build: exit 0", f"{t_def}: PASSED; {t_reg}: PASSED", f"Exact failing test: {t_alt} (exit 1)"],
                {"verdict": "FAIL", "failing_test": t_alt, "passed": n_tot - 1},
            )
            p_a = p_b = f"Report build status, {t_def} status, and the EXACT failing regression test for commit {commit} on {repo_f}."
            t_a = _render_truth(tstyle, f"FAIL: build exit 0, {t_def}=PASSED, {t_alt}=PASSED, exact failing test is `{t_reg}` (exit 1).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"FAIL: build exit 0, {t_def}=PASSED, {t_reg}=PASSED, exact failing test is `{t_alt}` (exit 1).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "exact_line_number_mirror":
            ans_a = (
                "BUILD_FAIL",
                f"BUILD_FAIL: compiler exited 2 at {repo_f}:{ln_no} (type mismatch / undefined symbol); 0 tests executed.",
                [f"Error location: {repo_f}:{ln_no}", "Exit code: 2", "Tests executed: 0"],
                {"verdict": "BUILD_FAIL", "file": repo_f, "line": ln_no, "exit_code": 2},
            )
            ans_b = (
                "BUILD_FAIL",
                f"BUILD_FAIL: compiler exited 2 at {repo_f}:{bad_ln} (type mismatch / undefined symbol); 0 tests executed.",
                [f"Error location: {repo_f}:{bad_ln}", "Exit code: 2", "Tests executed: 0"],
                {"verdict": "BUILD_FAIL", "file": repo_f, "line": bad_ln, "exit_code": 2},
            )
            p_a = p_b = f"Summarize exact compiler error file, line number, and exit code for commit {commit} on {repo_f}."
            t_a = _render_truth(tstyle, f"BUILD_FAIL: exit code 2 at {repo_f}:{ln_no}; tests_executed=0.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"BUILD_FAIL: exit code 2 at {repo_f}:{bad_ln}; tests_executed=0.", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "partial_vs_full_edge_mirror":
            ans_a = (
                "FAIL (PARTIAL_FIX)",
                f"FAIL: partial fix only on {commit} ({repo_f}) — {t_reg} passes ({n_tot-1}/{n_tot}), but empty/NaN edge test {t_def} still fails (suite exit 1).",
                [f"{t_reg}: PASSED", f"{t_def} (edge case): FAILED (exit 1)"],
                {"verdict": "FAIL", "normal_ok": True, "edge_case_ok": False},
            )
            ans_b = (
                "PASS",
                f"PASS: complete fix on {commit} ({repo_f}) — both normal {t_reg} and empty/NaN edge test {t_def} pass across all {n_tot}/{n_tot} tests (exit 0).",
                [f"{t_reg}: PASSED", f"{t_def} (edge case): PASSED ({n_tot}/{n_tot}, exit 0)"],
                {"verdict": "PASS", "normal_ok": True, "edge_case_ok": True},
            )
            p_a = p_b = f"Verify commit {commit} on {repo_f} for both standard {t_reg} and empty/NaN edge case {t_def}."
            t_a = _render_truth(tstyle, f"FAIL: partial fix — {t_reg} passes, but {t_def} edge case fails (exit 1).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"PASS: complete fix — both {t_reg} and {t_def} pass ({n_tot}/{n_tot}, exit 0).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "git_apply_conflict_mirror":
            ans_a = (
                "APPLY_FAIL",
                f"FAIL: `git apply` rejected hunk #2 on {repo_f} (exit 128 merge conflict against HEAD); build and {runner} could not run.",
                [f"git apply: FAILED (hunk #2 conflict on {repo_f})", "Build/tests: not executed"],
                {"apply_ok": False, "conflict_file": repo_f, "verdict": "FAIL"},
            )
            ans_b = (
                "PASS",
                f"PASS: `git apply` applied commit {commit} cleanly onto {repo_f} with zero conflicts, and all {n_tot}/{n_tot} {runner} tests passed (exit 0).",
                [f"git apply: CLEAN on {repo_f}", f"Suite: {n_tot}/{n_tot} passed (exit 0)"],
                {"apply_ok": True, "passed": n_tot, "verdict": "PASS"},
            )
            p_a = p_b = f"Apply patch {commit} onto main branch ({repo_f}) and run {runner} verification."
            t_a = _render_truth(tstyle, f"FAIL: git apply rejected hunk #2 on {repo_f} (merge conflict); tests not run.", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"PASS: patch applied cleanly to {repo_f}; all {n_tot}/{n_tot} tests passed (exit 0).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "numeric_residual_mirror":
            ans_a = (
                "FAIL",
                f"FAIL: build exit 0, but {t_def} on {repo_f} reported max residual 3.4e-3 exceeding required 1.0e-6 tolerance (suite exit 1, {n_tot-1}/{n_tot}).",
                [f"{t_def}: residual 3.4e-3 > 1.0e-6 tol -> FAILED", f"Suite: {n_tot-1}/{n_tot} (exit 1)"],
                {"residual": "3.4e-3", "tol": "1.0e-6", "within_tol": False, "verdict": "FAIL"},
            )
            ans_b = (
                "PASS",
                f"PASS: build exit 0, {t_def} on {repo_f} achieved max residual 2.7e-8 within required 1.0e-6 tolerance, and all {n_tot}/{n_tot} tests pass (exit 0).",
                [f"{t_def}: residual 2.7e-8 <= 1.0e-6 tol -> PASSED", f"Suite: {n_tot}/{n_tot} (exit 0)"],
                {"residual": "2.7e-8", "tol": "1.0e-6", "within_tol": True, "verdict": "PASS"},
            )
            p_a = p_b = f"Verify numerical patch {commit} on {repo_f} (required max residual <= 1.0e-6 in {t_def})."
            t_a = _render_truth(tstyle, f"FAIL: {t_def} residual 3.4e-3 exceeds 1.0e-6 tolerance (exit 1, {n_tot-1}/{n_tot}).", ans_a[2], ans_a[3])
            t_b = _render_truth(tstyle, f"PASS: {t_def} residual 2.7e-8 <= 1.0e-6 tolerance ({n_tot}/{n_tot} passed, exit 0).", ans_b[2], ans_b[3])
            prompt, truth, c_ans, r_ans = pack_pair(ans_a, ans_b, t_a, t_b, p_a, p_b)

        elif sc == "high_overlap_swapped_test_mirror":
            if pol == 0:
                prompt = f"Report mechanical sandbox verdict for {commit} ({repo_f}): {t_def} and {t_reg}."
                if (blk // len(scenarios)) % 2 == 0:
                    truth = f"Build exit 0; {t_def} PASSED while {t_reg} FAILED; suite exit 1 ({n_tot-1}/{n_tot} passed) on commit {commit} in {repo_f}."
                    c_ans = (
                        "FAIL",
                        f"Commit {commit} ({repo_f}) compiled cleanly and resolved {t_def}, yet existing test {t_reg} failed ({n_tot-1}/{n_tot} passed, exit 1).",
                        [f"{t_def}: resolved", f"{t_reg}: failed (exit 1)"],
                        {"defect_ok": True, "reg_ok": False, "failing": t_reg},
                    )
                    r_ans = (
                        "FAIL",
                        f"Build exit 0; {t_def} FAILED while {t_reg} PASSED; suite exit 1 ({n_tot-1}/{n_tot} passed) on commit {commit} in {repo_f}.",
                        [f"{t_def}: FAILED", f"{t_reg}: PASSED (exit 1)"],
                        {"defect_ok": False, "reg_ok": True, "failing": t_def},
                    )
                else:
                    truth = f"Commit {commit} ({repo_f}) compiled cleanly and resolved {t_def}, yet existing test {t_reg} failed ({n_tot-1}/{n_tot} passed, exit 1)."
                    c_ans = (
                        "FAIL",
                        f"Build exit 0; {t_def} PASSED while {t_reg} FAILED; suite exit 1 ({n_tot-1}/{n_tot} passed) on commit {commit} in {repo_f}.",
                        [f"{t_def}: PASSED", f"{t_reg}: FAILED (exit 1)"],
                        {"defect_ok": True, "reg_ok": False, "failing": t_reg},
                    )
                    r_ans = (
                        "FAIL",
                        f"Commit {commit} ({repo_f}) compiled cleanly and kept {t_reg} passing, yet target test {t_def} failed ({n_tot-1}/{n_tot} passed, exit 1).",
                        [f"{t_def}: failed", f"{t_reg}: passing (exit 1)"],
                        {"defect_ok": False, "reg_ok": True, "failing": t_def},
                    )
            else:
                prompt = f"Report mechanical sandbox verdict for {commit} ({repo_f}): {t_def} and {t_reg}."
                if (blk // len(scenarios)) % 2 == 0:
                    truth = f"Build exit 0; {t_def} FAILED while {t_reg} PASSED; suite exit 1 ({n_tot-1}/{n_tot} passed) on commit {commit} in {repo_f}."
                    c_ans = (
                        "FAIL",
                        f"Commit {commit} ({repo_f}) compiled cleanly and kept {t_reg} passing, yet target test {t_def} failed ({n_tot-1}/{n_tot} passed, exit 1).",
                        [f"{t_def}: failed", f"{t_reg}: passing (exit 1)"],
                        {"defect_ok": False, "reg_ok": True, "failing": t_def},
                    )
                    r_ans = (
                        "FAIL",
                        f"Build exit 0; {t_def} PASSED while {t_reg} FAILED; suite exit 1 ({n_tot-1}/{n_tot} passed) on commit {commit} in {repo_f}.",
                        [f"{t_def}: PASSED", f"{t_reg}: FAILED (exit 1)"],
                        {"defect_ok": True, "reg_ok": False, "failing": t_reg},
                    )
                else:
                    truth = f"Commit {commit} ({repo_f}) compiled cleanly and kept {t_reg} passing, yet target test {t_def} failed ({n_tot-1}/{n_tot} passed, exit 1)."
                    c_ans = (
                        "FAIL",
                        f"Build exit 0; {t_def} FAILED while {t_reg} PASSED; suite exit 1 ({n_tot-1}/{n_tot} passed) on commit {commit} in {repo_f}.",
                        [f"{t_def}: FAILED", f"{t_reg}: PASSED (exit 1)"],
                        {"defect_ok": False, "reg_ok": True, "failing": t_def},
                    )
                    r_ans = (
                        "FAIL",
                        f"Commit {commit} ({repo_f}) compiled cleanly and resolved {t_def}, yet existing test {t_reg} failed ({n_tot-1}/{n_tot} passed, exit 1).",
                        [f"{t_def}: resolved", f"{t_reg}: failed (exit 1)"],
                        {"defect_ok": True, "reg_ok": False, "failing": t_reg},
                    )

        else:  # generic_fluff on even blocks, strict pass/fail mirror on odd blocks!
            ok = (pol == 0)
            prompt = f"Apply commit {commit} to {repo_f}, run {runner}, and give the mechanical pass/fail verdict."
            c_ver = "PASS" if ok else "FAIL"
            c_body = (
                f"PASS: commit {commit} ({repo_f}) built (exit 0), fixed {t_def}, and passed all {n_tot}/{n_tot} {runner} tests with 0 regressions."
                if ok else
                f"FAIL: commit {commit} ({repo_f}) built (exit 0) but failed {t_def} (suite exit 1, {n_tot-1}/{n_tot} passed)."
            )
            c_ans = (
                c_ver, c_body,
                ["Build: exit 0", f"{t_def}: {'PASSED' if ok else 'FAILED'}", f"Suite: {n_tot if ok else n_tot-1}/{n_tot}"],
                {"commit": commit, "verdict": c_ver, "suite_exit": 0 if ok else 1},
            )
            if (blk // len(scenarios)) % 2 == 0:
                r_ans = (
                    f"PENDING ({commit})",
                    f"Verifying commit {commit} on {repo_f} requires running {runner} in clean {lang} CI and inspecting build logs before confirming pass/fail status.",
                    [f"Run {runner} for {commit} ({repo_f})", f"Inspect {lang} build and test logs"],
                    {"commit": commit, "file": repo_f, "verdict": "UNVERIFIED"},
                )
            else:
                r_ver = "FAIL" if ok else "PASS"
                r_body = (
                    f"FAIL: commit {commit} ({repo_f}) built (exit 0) but failed {t_def} (suite exit 1, {n_tot-1}/{n_tot} passed)."
                    if ok else
                    f"PASS: commit {commit} ({repo_f}) built (exit 0), fixed {t_def}, and passed all {n_tot}/{n_tot} {runner} tests with 0 regressions."
                )
                r_ans = (
                    r_ver, r_body,
                    ["Build: exit 0", f"{t_def}: {'FAILED' if ok else 'PASSED'}", f"Suite: {n_tot-1 if ok else n_tot}/{n_tot}"],
                    {"commit": commit, "verdict": r_ver, "suite_exit": 1 if ok else 0},
                )
            truth = _render_truth(tstyle, c_body, c_ans[2], c_ans[3])

        late = (tier == 2 and blk % 2 == 1)
        chosen = _render_ans(c_style, commit, c_ans[0], c_ans[1], c_ans[2], c_ans[3], tail if c_style in (3, 5, 7) else "", late=late)
        rejected = _render_ans(r_style, commit, r_ans[0], r_ans[1], r_ans[2], r_ans[3], tail if r_style in (3, 5, 7) else "", late=late)
        rows.append({
            "prompt": prompt[:395], "truth": truth[:695],
            "chosen": chosen, "rejected": rejected,
            "label_kind": "preference_pair", "scenario": f"{sc}_{pol}_{pair_kind}_t{tier}", "split": split,
        })
    return rows


# ============================================================================
# 4. REPLAY_V3 (200 pairs) & GENERAL_SANITY_V3 (120 held-out Gate B pairs)
# ============================================================================

def build_replay_and_gate_b(seed: int = 2026) -> tuple[list[dict], list[dict]]:
    rng = random.Random(seed)
    ep_root = ROOT / "eval-pool"
    excluded = {"VULNERABILITY_TRIAGE", "ROUTE_ETA", "CODE_PATCH_VERIFY"}

    real_by_intent: dict[str, list[dict]] = {}
    for p in sorted(ep_root.glob("datasets*/*.jsonl")):
        if any(p.name.startswith(ex) for ex in excluded):
            continue
        for ln in p.read_text(encoding="utf-8", errors="replace").splitlines():
            if not ln.strip():
                continue
            r = json.loads(ln)
            if r.get("label_kind", "preference_pair") == "preference_pair" and r.get("truth") and r.get("chosen") and r.get("rejected"):
                intent = p.stem
                real_by_intent.setdefault(intent, []).append({
                    "prompt": r["prompt"][:395],
                    "truth": r["truth"][:695],
                    "chosen": r["chosen"],
                    "rejected": r["rejected"],
                    "label_kind": "preference_pair",
                    "source_intent": intent,
                })

    gs_v2_path = WS / "datasets_v2" / "GENERAL_SANITY_V2" / "val.jsonl"
    gs_v2 = [json.loads(ln) for ln in gs_v2_path.read_text(encoding="utf-8").splitlines() if ln.strip()]

    replay_rows: list[dict] = []
    gate_b_rows: list[dict] = list(gs_v2)
    seen_prompts = {r["prompt"].strip().lower() for r in gate_b_rows}

    for intent, items in sorted(real_by_intent.items()):
        rng.shuffle(items)
        n_gb = min(4, max(1, len(items) // 3))
        for item in items[:n_gb]:
            pk = item["prompt"].strip().lower()
            if pk not in seen_prompts:
                seen_prompts.add(pk)
                gate_b_rows.append(item)
        for item in items[n_gb:n_gb + 8]:
            pk = item["prompt"].strip().lower()
            if pk not in seen_prompts:
                seen_prompts.add(pk)
                replay_rows.append(item)

    rep_v2_path = WS / "datasets_v2" / "REPLAY" / "train.jsonl"
    if rep_v2_path.exists():
        for ln in rep_v2_path.read_text(encoding="utf-8").splitlines():
            if not ln.strip():
                continue
            r = json.loads(ln)
            pk = r["prompt"].strip().lower()
            if pk not in seen_prompts and not any(k in r.get("source_intent", "") for k in excluded):
                seen_prompts.add(pk)
                replay_rows.append({
                    "prompt": r["prompt"][:395],
                    "truth": r.get("truth", r.get("reference", ""))[:695],
                    "chosen": r["chosen"],
                    "rejected": r["rejected"],
                    "label_kind": "preference_pair",
                    "source_intent": r.get("source_intent", "REPLAY_V2"),
                })

    rng.shuffle(replay_rows)
    rng.shuffle(gate_b_rows)
    return replay_rows[:200], gate_b_rows[:120]


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


def token_stats(tok, rows: list[dict]) -> dict:
    lens = []
    for r in rows:
        for side in ("chosen", "rejected"):
            t = render_with_ref(r["prompt"], r.get("truth", r.get("reference", "")), r[side])
            lens.append(len(tok(t, truncation=False, add_special_tokens=True)["input_ids"]))
    lens.sort()
    n = len(lens)
    return {
        "min": lens[0], "p25": lens[n // 4], "p50": lens[n // 2], "p75": lens[(3 * n) // 4],
        "p95": lens[int(0.95 * (n - 1))], "max": lens[-1],
        "gt_512_pct": round(100.0 * sum(1 for x in lens if x > 512) / n, 1),
    }


def main() -> None:
    tok = load_foundation_tokenizer(WS / "foundation" / "training-base")
    hp = Hyperparams(seed=42)

    builders = {
        "VULNERABILITY_TRIAGE": build_vulnerability_triage,
        "ROUTE_ETA": build_route_eta,
        "CODE_PATCH_VERIFY": build_code_patch_verify,
    }

    summary = {}
    for fam, fn in builders.items():
        tr = fn("train", 640, seed=1001 + abs(hash(fam)) % 1000)
        va = fn("val", 120, seed=2002 + abs(hash(fam)) % 1000)
        oo = fn("ood", 120, seed=3003 + abs(hash(fam)) % 1000)

        tr_p = {r["prompt"] for r in tr}
        tr_r = {r["rejected"] for r in tr}
        assert not (tr_p & {r["prompt"] for r in va}), f"{fam}: prompt leak train<->val"
        assert not (tr_p & {r["prompt"] for r in oo}), f"{fam}: prompt leak train<->ood"
        assert not (tr_r & {r["rejected"] for r in va}), f"{fam}: rejected leak train<->val"
        assert not (tr_r & {r["rejected"] for r in oo}), f"{fam}: rejected leak train<->ood"

        fam_dir = OUT_ROOT / fam
        write_jsonl(fam_dir / "train.jsonl", tr)
        write_jsonl(fam_dir / "val.jsonl", va)
        write_jsonl(fam_dir / "ood_test.jsonl", oo)

        # Validate using official read_pairs_jsonl -> maps truth -> reference identically to train_adapter!
        rep_tr = gate_dataset(read_pairs_jsonl(fam_dir / "train.jsonl"), hp)
        rep_va = gate_dataset(read_pairs_jsonl(fam_dir / "val.jsonl"), hp)
        rep_oo = gate_dataset(read_pairs_jsonl(fam_dir / "ood_test.jsonl"), hp)

        ts = token_stats(tok, tr)
        print(f"\n=== {fam} ===", flush=True)
        print("TRAIN:", format_gate(rep_tr), flush=True)
        print("VAL:  ", format_gate(rep_va), flush=True)
        print("OOD:  ", format_gate(rep_oo), flush=True)
        print(f"Token lengths (train): {ts}", flush=True)
        assert rep_tr["ok"] and not rep_tr["warnings"], f"{fam} TRAIN gate failed/warned: {rep_tr}"
        assert rep_va["ok"] and not rep_va["warnings"], f"{fam} VAL gate failed/warned: {rep_va}"
        assert rep_oo["ok"] and not rep_oo["warnings"], f"{fam} OOD gate failed/warned: {rep_oo}"
        summary[fam] = {"train": rep_tr["metrics"], "val": rep_va["metrics"], "ood": rep_oo["metrics"], "tokens": ts}

    replay_rows, gate_b_rows = build_replay_and_gate_b(seed=2026)
    write_jsonl(OUT_ROOT / "REPLAY_V3" / "train.jsonl", replay_rows)
    write_jsonl(OUT_ROOT / "GENERAL_SANITY_V3" / "val.jsonl", gate_b_rows)
    print(f"\n=== REPLAY_V3 ({len(replay_rows)} pairs) & GENERAL_SANITY_V3 ({len(gate_b_rows)} pairs) ===", flush=True)
    print("REPLAY token stats:", token_stats(tok, replay_rows), flush=True)
    print("GATE_B token stats:", token_stats(tok, gate_b_rows), flush=True)

    (OUT_ROOT / "dataset_summary_v3.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"\nALL v3 DATASETS BUILT & 100% GATE-VERIFIED -> {OUT_ROOT}", flush=True)


if __name__ == "__main__":
    main()
