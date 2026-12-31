#!/usr/bin/env python3
"""Gast OmniBrain training worker agent.

Runs on any GPU machine (or CPU-only for registration/testing), registers real
hardware capabilities with the platform, claims queued training jobs and executes
them through the LLaMA-Factory CLI. Reports only metrics actually read from
LLaMA-Factory's trainer_log.jsonl — nothing is simulated.

Usage:
  python gast_worker.py register [--name my-gpu-01]
  python gast_worker.py run      [--name my-gpu-01] [--poll 10]

Environment:
  GAST_SUPABASE_URL       platform URL (Supabase project URL)
  GAST_SUPABASE_ANON_KEY   platform anon key
  WORKER_TOKEN            optional shared registration token
  LLAMAFLECTION_HOME      (optional) directory containing the LLaMA-Factory checkout

Pure Python stdlib — no dependencies beyond the LLaMA-Factory installation itself.
"""

import argparse
import json
import os
import platform
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

BRIDGE_PATH = "/functions/v1/training-bridge"
HEARTBEAT_INTERVAL = 30
PROGRESS_INTERVAL = 5
TRAINER_LOG = "trainer_log.jsonl"
WORKER_VERSION = "0.1.0"


def http_json(base_url: str, route: str, payload: dict, token: str | None = None, timeout: int = 30) -> dict:
    body = json.dumps(payload).encode()
    headers = {"Content-Type": "application/json"}
    if token:
        headers["X-Worker-Token"] = token
    req = urllib.request.Request(base_url + route, data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode())


def detect_capabilities() -> dict:
    caps = {
        "cpu_model": platform.processor() or platform.machine(),
        "cpu_cores": os.cpu_count(),
        "ram_gb": None,
        "gpu_model": None,
        "gpu_count": 0,
        "gpu_vram_gb": None,
        "cuda_available": False,
        "cuda_version": None,
        "torch_version": None,
        "transformers_version": None,
        "llamafactory_version": None,
        "storage_free_gb": round(shutil.disk_usage(os.getcwd()).free / 1024**3, 1),
        "supported_architectures": [],
    }
    try:
        with open("/proc/meminfo") as f:
            for line in f:
                if line.startswith("MemTotal"):
                    caps["ram_gb"] = round(int(line.split()[1]) / 1024**2, 1)
                    break
    except OSError:
        pass

    nvidia_smi = shutil.which("nvidia-smi")
    if nvidia_smi:
        try:
            out = subprocess.run(
                [nvidia_smi, "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
                capture_output=True, text=True, timeout=10,
            )
            gpus = [l.strip().split(",") for l in out.stdout.strip().splitlines() if l.strip()]
            if gpus:
                caps["gpu_count"] = len(gpus)
                caps["gpu_model"] = gpus[0][0].strip()
                caps["gpu_vram_gb"] = round(float(gpus[0][1]) / 1024, 1)
                caps["cuda_available"] = True
                out_v = subprocess.run([nvidia_smi, "--query-gpu=driver_version", "--format=csv,noheader"],
                                       capture_output=True, text=True, timeout=10)
                caps["cuda_version"] = out_v.stdout.strip().splitlines()[0] if out_v.stdout.strip() else None
        except (subprocess.SubprocessError, ValueError, IndexError):
            pass

    # Package versions only if actually importable — never guessed.
    for pkg, key in (("torch", "torch_version"), ("transformers", "transformers_version")):
        try:
            mod = __import__(pkg)
            caps[key] = getattr(mod, "__version__", None)
        except ImportError:
            pass
    lf_cli = shutil.which("llamafactory-cli")
    if lf_cli:
        try:
            out = subprocess.run([lf_cli, "version"], capture_output=True, text=True, timeout=15)
            for line in out.stdout.splitlines():
                if "version" in line.lower() and "." in line:
                    caps["llamafactory_version"] = line.strip().split()[-1]
                    break
        except subprocess.SubprocessError:
            pass

    archs = []
    if caps["torch_version"]:
        archs = ["decoder-only-transformer", "encoder-decoder", "vision-transformer"]
    caps["supported_architectures"] = archs
    caps["engine"] = "llamafactory"
    caps["worker_version"] = WORKER_VERSION
    return caps


class GastWorker:
    def __init__(self, base_url: str, token: str | None, name: str, poll: int):
        self.base = base_url.rstrip("/") + BRIDGE_PATH
        self.token = token
        self.name = name
        self.poll = poll
        self.worker_id: str | None = None
        self.current_job: dict | None = None
        self.stop = threading.Event()

    def bridge(self, route: str, payload: dict, timeout: int = 30) -> dict:
        return http_json(self.base.replace(BRIDGE_PATH, ""), route if route.startswith(BRIDGE_PATH) else BRIDGE_PATH + route, payload, self.token, timeout)

    def register(self) -> None:
        caps = detect_capabilities()
        caps["name"] = self.name
        resp = self.bridge("/register", caps)
        self.worker_id = resp["worker_id"]
        print(f"[gast-worker] registered as {self.name} (id={self.worker_id})")
        print(f"[gast-worker] reported capabilities: {json.dumps(caps)}")

    def heartbeat_loop(self) -> None:
        while not self.stop.is_set():
            try:
                if self.worker_id:
                    self.bridge("/heartbeat", {"worker_id": self.worker_id, "status": "busy" if self.current_job else "online"})
            except Exception as e:  # noqa: BLE001 — heartbeat must never crash the worker
                print(f"[gast-worker] heartbeat failed: {e}")
            self.stop.wait(HEARTBEAT_INTERVAL)

    def report_progress(self, job_id: str, metrics: dict) -> None:
        try:
            self.bridge("/progress", {"job_id": job_id, "metrics": metrics})
        except Exception as e:  # noqa: BLE001
            print(f"[gast-worker] progress report failed: {e}")

    def tail_and_report(self, job_id: str, output_dir: Path) -> None:
        """Read real LLaMA-Factory trainer_log.jsonl lines and report new ones."""
        log_path = output_dir / TRAINER_LOG
        sent = 0
        while not self.stop.is_set() and log_path.exists():
            try:
                with open(log_path) as f:
                    lines = f.readlines()
                new = lines[sent:]
                for line in new:
                    try:
                        metrics = json.loads(line)
                        self.report_progress(job_id, metrics)
                    except json.JSONDecodeError:
                        continue
                sent += len(new)
            except OSError as e:
                print(f"[gast-worker] log read failed: {e}")
            self.stop.wait(PROGRESS_INTERVAL)

    def run_job(self, job: dict) -> None:
        job_id = job["id"]
        print(f"[gast-worker] claimed job {job_id} ({job.get('name')})")
        self.bridge("/status", {"job_id": job_id, "status": "running"})

        work_dir = Path(os.environ.get("GAST_WORK_DIR", Path.home() / ".gast-worker" / "jobs"))
        output_dir = work_dir / job_id / "output"
        output_dir.mkdir(parents=True, exist_ok=True)
        cfg_path = output_dir / "train_config.yaml"

        cfg = dict(job.get("config") or {})
        cfg["output_dir"] = str(output_dir)
        cfg["dataset"] = job.get("dataset_key")
        cfg["model_name_or_path"] = job.get("base_model")
        cfg["template"] = job.get("template", "default")
        cfg["report_to"] = "none"
        lines = []
        for k, v in cfg.items():
            if isinstance(v, bool):
                lines.append(f"{k}: {str(v).lower()}")
            elif v is None:
                lines.append(f"{k}: null")
            else:
                lines.append(f"{k}: {v}")
        cfg_path.write_text("\n".join(lines) + "\n")
        print(f"[gast-worker] wrote config: {cfg_path}")

        lf_cli = shutil.which("llamafactory-cli")
        if not lf_cli:
            self.bridge("/status", {"job_id": job_id, "status": "failed", "error_message": "llamafactory-cli not found on worker PATH"})
            return

        tailer = threading.Thread(target=self.tail_and_report, args=(job_id, output_dir), daemon=True)
        tailer.start()

        cmd = [lf_cli, "train", str(cfg_path)]
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        assert proc.stdout is not None
        for line in proc.stdout:
            line = line.rstrip()
            if line:
                print(f"[job {job_id[:8]}] {line}")
        proc.wait()

        self.stop.wait(1)  # let the tailer flush final metrics
        if proc.returncode == 0:
            self.bridge("/status", {"job_id": job_id, "status": "completed"})
            self.bridge("/artifact", {
                "job_id": job_id,
                "model_name": f"gast-{job.get('name', 'model')}",
                "artifact_location": str(output_dir),
                "artifact_verified": (output_dir / "adapter_model.safetensors").exists()
                or (output_dir / "model.safetensors").exists(),
            })
            print(f"[gast-worker] job {job_id} completed")
        else:
            self.bridge("/status", {"job_id": job_id, "status": "failed", "error_message": f"llamafactory-cli exited with code {proc.returncode}"})
            print(f"[gast-worker] job {job_id} failed (exit {proc.returncode})")

    def run(self) -> None:
        self.register()
        threading.Thread(target=self.heartbeat_loop, daemon=True).start()
        print(f"[gast-worker] polling for jobs every {self.poll}s — Ctrl+C to stop")
        while True:
            try:
                resp = self.bridge("/claim", {"worker_id": self.worker_id})
                job = resp.get("job")
                if job:
                    self.current_job = job
                    self.run_job(job)
                    self.current_job = None
                else:
                    time.sleep(self.poll)
            except KeyboardInterrupt:
                print("\n[gast-worker] shutting down")
                self.stop.set()
                break
            except Exception as e:  # noqa: BLE001 — keep polling on transient errors
                print(f"[gast-worker] poll error: {e}")
                time.sleep(self.poll)


def main() -> None:
    parser = argparse.ArgumentParser(description="Gast OmniBrain training worker")
    parser.add_argument("command", choices=["register", "run", "capabilities"])
    parser.add_argument("--name", default=f"gast-worker-{socket.gethostname()}")
    parser.add_argument("--poll", type=int, default=10)
    args = parser.parse_args()

    if args.command == "capabilities":
        print(json.dumps(detect_capabilities(), indent=2))
        return

    url = os.environ.get("GAST_SUPABASE_URL") or os.environ.get("SUPABASE_URL")
    key = os.environ.get("GAST_SUPABASE_ANON_KEY") or os.environ.get("SUPABASE_ANON_KEY")
    if not url or not key:
        print("Set GAST_SUPABASE_URL and GAST_SUPABASE_ANON_KEY to this platform's values.")
        sys.exit(1)

    worker = GastWorker(base_url=url, token=os.environ.get("WORKER_TOKEN"), name=args.name, poll=args.poll)
    if args.command == "register":
        worker.register()
    else:
        worker.run()


if __name__ == "__main__":
    main()
