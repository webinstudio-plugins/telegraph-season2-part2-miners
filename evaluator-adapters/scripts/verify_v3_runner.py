#!/usr/bin/env python3
"""End-to-end Stage-1 wire-protocol, accuracy, bit-determinism, and <45s latency verifier
for the sharded v3 runner (5 workers x 3 OOM-safe Wasmtime lanes = 15 lanes).
"""

from __future__ import annotations

import argparse
import json
import struct
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

WS = Path(r"c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters")
sys.path.insert(0, str(WS / "telegraph-wasm-baseline"))

from float_runtime.train_adapter import (  # noqa: E402
    load_foundation_tokenizer,
    read_pairs_jsonl,
    render_with_ref,
)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise urllib.error.HTTPError(req.full_url, code, f"Unexpected redirect -> {newurl}", headers, fp)


OPENER = urllib.request.build_opener(NoRedirect())


def http_json(url: str, payload: dict | None = None, method: str = "GET", timeout: float = 120.0) -> tuple[int, dict, float]:
    t0 = time.perf_counter()
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with OPENER.open(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, json.loads(raw), time.perf_counter() - t0
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            body = json.loads(raw)
        except Exception:
            body = {"raw": raw}
        return e.code, body, time.perf_counter() - t0


def bits_to_f32(bits: int) -> float:
    return struct.unpack("<f", struct.pack("<I", int(bits)))[0]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://127.0.0.1:7860")
    ap.add_argument("--pairs", type=int, default=15)
    ap.add_argument("--max-batch-sec", type=float, default=45.0)
    args = ap.parse_args()

    base = args.base_url.rstrip("/")
    tok = load_foundation_tokenizer(WS / "foundation" / "training-base")
    intents = ["VULNERABILITY_TRIAGE", "ROUTE_ETA", "CODE_PATCH_VERIFY"]

    code, health, h_sec = http_json(f"{base}/health", method="GET", timeout=15.0)
    assert code == 200 and health.get("ready") is True, f"/health failed: {code} {health}"
    f_hash = health["foundation_hash"]
    t_hash = health["tokenizer_hash"]
    print(f"[HEALTH] 200 OK ({h_sec:.2f}s) | workers={health.get('workers')} total_lanes={health.get('total_lanes')} foundation={f_hash[:12]}...", flush=True)

    summary = {"base_url": base, "health": health, "routes": {}}

    for intent in intents:
        rep = json.loads((WS / "runs_v3" / intent / "benchmark_report_v3.json").read_text(encoding="utf-8"))
        exp_kec = rep["package_validation"]["keccak256"].removeprefix("0x").lower()
        srv_kec = health["adapters"][intent]["adapter_hash"].lower()
        assert srv_kec == exp_kec, f"{intent} adapter hash mismatch: server={srv_kec} vs report={exp_kec}"

        # Verify GET returns 405 Method Not Allowed with zero redirects
        c405, _, _ = http_json(f"{base}/{intent}", method="GET", timeout=10.0)
        assert c405 == 405, f"GET /{intent} expected 405, got {c405}"

        # Build 15 unseen pairs = 30 items (for VULNERABILITY_TRIAGE use the 10 real EvalPool pairs + 5 cross-format probes!)
        if intent == "VULNERABILITY_TRIAGE":
            sys.path.insert(0, str(WS / "scripts"))
            from train_and_export_adapter_v3 import load_extra_external_eval
            batch_source, eval_pairs = load_extra_external_eval("VULNERABILITY_TRIAGE")
            eval_pairs = eval_pairs[:args.pairs]
        else:
            batch_source = "ood_test_15"
            eval_pairs = read_pairs_jsonl(WS / "datasets_v3" / intent / "ood_test.jsonl")[:args.pairs]
        batch_items = []
        tok_lens = []
        for p in eval_pairs:
            for side in ("chosen", "rejected"):
                txt = render_with_ref(p["prompt"], p.get("reference", ""), p[side])
                ids = tok(txt, truncation=True, max_length=512, add_special_tokens=True)["input_ids"]
                tok_lens.append(len(ids))
                batch_items.append({"tokens": ids})

        req_body = {
            "batch": batch_items,
            "foundation_hash": f_hash,
            "adapter_hash": exp_kec,
            "tokenizer_hash": t_hash,
            "input_root": "probe-request",
        }
        code, resp, elapsed = http_json(f"{base}/{intent}", payload=req_body, method="POST", timeout=120.0)
        assert code == 200, f"POST /{intent} failed HTTP {code}: {resp}"
        assert resp.get("foundation_hash", "").lower() == f_hash.lower(), "foundation_hash echo mismatch"
        assert resp.get("adapter_hash", "").lower() == exp_kec, "adapter_hash echo mismatch"
        assert resp.get("tokenizer_hash", "").lower() == t_hash.lower(), "tokenizer_hash echo mismatch"
        assert isinstance(resp.get("input_root"), str) and len(resp["input_root"]) >= 32, f"missing input_root: {resp.get('input_root')}"

        res_list = resp["results"]
        assert len(res_list) == len(batch_items), f"result len mismatch: {len(res_list)} vs {len(batch_items)}"
        errs = [r for r in res_list if "error" in r or "score" not in r]
        assert not errs, f"{intent} returned scoring errors: {errs[:3]}"

        bits = [int(r["score"]) for r in res_list]
        scores = [bits_to_f32(b) for b in bits]
        wins = sum(1 for k in range(args.pairs) if scores[2 * k] > scores[2 * k + 1])
        margins = [scores[2 * k] - scores[2 * k + 1] for k in range(args.pairs)]
        acc = wins / args.pairs

        # Determinism check: re-score first 4 items (2 pairs) via /<intent>/runnable and assert BIT-EXACT uint32 equality!
        det_req = {
            "batch": batch_items[:4],
            "foundation_hash": f_hash,
            "adapter_hash": exp_kec,
            "tokenizer_hash": t_hash,
            "input_root": "det-probe",
        }
        c_det, r_det, det_sec = http_json(f"{base}/{intent}/runnable", payload=det_req, method="POST", timeout=60.0)
        assert c_det == 200, f"POST /{intent}/runnable failed: {c_det}"
        det_bits = [int(x["score"]) for x in r_det["results"]]
        assert det_bits == bits[:4], f"{intent} NON-DETERMINISTIC BITS: {det_bits} vs {bits[:4]}"

        print(
            f"[{intent}] 200 OK | 30 items ({min(tok_lens)}-{max(tok_lens)} tok, mean={sum(tok_lens)/len(tok_lens):.0f}) "
            f"in {elapsed:.2f}s (target <{args.max_batch_sec:.0f}s) | pairs={wins}/{args.pairs} ({acc:.1%}) "
            f"| margin={sum(margins)/len(margins):+.2f} | bit-exact=PASS | input_root={resp['input_root'][:14]}...",
            flush=True,
        )
        assert acc >= 0.90, f"{intent} Stage-1 OOD batch accuracy too low: {acc:.1%}"

        summary["routes"][intent] = {
            "status": code,
            "batch_source": batch_source,
            "items": len(batch_items),
            "token_min": min(tok_lens),
            "token_mean": round(sum(tok_lens) / len(tok_lens), 1),
            "token_max": max(tok_lens),
            "elapsed_seconds": round(elapsed, 2),
            "pairs_correct": wins,
            "pairs_total": args.pairs,
            "pair_accuracy": round(acc, 4),
            "mean_margin": round(sum(margins) / len(margins), 4),
            "bit_exact_determinism": True,
            "runnable_alias_seconds": round(det_sec, 2),
            "identity_echo_exact": True,
            "input_root": resp["input_root"],
            "sample_u32_bits": bits[:4],
        }

    # Worst-case stress test: 30 items ALL at exact 512 tokens on /VULNERABILITY_TRIAGE!
    stress_ids = [1] + [1000 + (k % 500) for k in range(510)] + [2]
    assert len(stress_ids) == 512
    vt_kec = health["adapters"]["VULNERABILITY_TRIAGE"]["adapter_hash"].lower()
    stress_req = {
        "batch": [{"tokens": stress_ids} for _ in range(30)],
        "foundation_hash": f_hash,
        "adapter_hash": vt_kec,
        "tokenizer_hash": t_hash,
        "input_root": "stress-512",
    }
    c_st, r_st, st_sec = http_json(f"{base}/VULNERABILITY_TRIAGE", payload=stress_req, method="POST", timeout=120.0)
    assert c_st == 200, f"512-tok stress batch failed HTTP {c_st}: {r_st}"
    st_errs = [x for x in r_st["results"] if "error" in x or "score" not in x]
    assert not st_errs, f"512-tok stress batch had errors (OOM?): {st_errs[:3]}"
    st_bits = {int(x["score"]) for x in r_st["results"]}
    assert len(st_bits) == 1, f"Identical 512-tok inputs produced divergent scores across workers: {st_bits}"
    print(
        f"[STRESS 30x512-tok] 200 OK | 30/30 OOM-free in {st_sec:.2f}s (<< 100s Cloudflare 524 limit!) "
        f"| cross-worker bit-identical score={next(iter(st_bits))}",
        flush=True,
    )
    summary["stress_30x512"] = {
        "status": c_st,
        "items": 30,
        "tokens_per_item": 512,
        "elapsed_seconds": round(st_sec, 2),
        "errors": 0,
        "cross_worker_bit_identical": True,
        "score_u32": next(iter(st_bits)),
    }

    out_path = WS / "runs_v3" / "runner_verification_v3.json"
    out_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    slow = [(k, v["elapsed_seconds"]) for k, v in summary["routes"].items() if v["elapsed_seconds"] >= args.max_batch_sec]
    print(f"\nRUNNER VERIFICATION SAVED -> {out_path} (slow_over_{args.max_batch_sec:.0f}s={slow})", flush=True)
    assert not slow, f"Routes exceeded {args.max_batch_sec}s target: {slow}"


if __name__ == "__main__":
    main()
