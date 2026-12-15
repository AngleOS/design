#!/usr/bin/env python3
"""Push and pull static site bundles as single-layer OCI v1.1 images on the LAN deploy registry.

Used by deploy.yml to build on ca-server-2's CI VM (192.168.0.80:5004) and let ca-server's deploy
runner pull the verified bundle by content-addressed @sha256: digest from 127.0.0.1:5004 without
running builds, npm installs, or Docker image loads on ca-server's worn SSD (AngleOS/infra#835).
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import http.client
import json
import os
import re
import sys
import tarfile
import tempfile
import urllib.parse
from pathlib import Path

OCI_MANIFEST_MEDIA_TYPE = "application/vnd.oci.image.manifest.v1+json"
OCI_CONFIG_MEDIA_TYPE = "application/vnd.oci.image.config.v1+json"
OCI_LAYER_MEDIA_TYPE = "application/vnd.oci.image.layer.v1.tar+gzip"
DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
CHUNK_SIZE = 65536


class HashingWriter:
    """Forwards writes to an underlying binary stream while computing SHA-256 and byte count."""

    def __init__(self, stream):
        self._stream = stream
        self.hasher = hashlib.sha256()
        self.size = 0

    def write(self, data: bytes) -> int:
        self.hasher.update(data)
        self.size += len(data)
        return self._stream.write(data)

    def flush(self) -> None:
        self._stream.flush()


def _connect(url: urllib.parse.SplitResult) -> http.client.HTTPConnection:
    host = url.hostname or "127.0.0.1"
    if url.scheme == "https":
        return http.client.HTTPSConnection(host, url.port or 443, timeout=120)
    if url.scheme == "http":
        return http.client.HTTPConnection(host, url.port or 80, timeout=120)
    raise ValueError(f"unsupported registry scheme: {url.scheme!r}")


def _request(
    registry: str,
    method: str,
    path_or_url: str,
    *,
    headers: dict[str, str] | None = None,
    body: bytes | None = None,
    body_path: Path | None = None,
    body_size: int | None = None,
) -> tuple[int, dict[str, str], bytes]:
    full = urllib.parse.urljoin(registry.rstrip("/") + "/", path_or_url.lstrip("/"))
    if path_or_url.startswith(("http://", "https://")):
        full = path_or_url
    parsed = urllib.parse.urlsplit(full)
    req_path = parsed.path + (f"?{parsed.query}" if parsed.query else "")
    hdrs = dict(headers or {})
    if body is not None:
        hdrs.setdefault("Content-Length", str(len(body)))
    elif body_size is not None:
        hdrs.setdefault("Content-Length", str(body_size))

    conn = _connect(parsed)
    try:
        conn.putrequest(method, req_path)
        for k, v in hdrs.items():
            conn.putheader(k, v)
        conn.endheaders()
        if body is not None:
            conn.send(body)
        elif body_path is not None:
            with body_path.open("rb") as fh:
                while chunk := fh.read(CHUNK_SIZE):
                    conn.send(chunk)
        resp = conn.getresponse()
        resp_body = resp.read()
        resp_headers = {k.lower(): v for k, v in resp.getheaders()}
        return resp.status, resp_headers, resp_body
    finally:
        conn.close()


def _blob_exists(registry: str, repo: str, digest: str) -> bool:
    status, _, _ = _request(registry, "HEAD", f"/v2/{repo}/blobs/{digest}")
    return status == 200


def _upload_blob(
    registry: str,
    repo: str,
    digest: str,
    *,
    data: bytes | None = None,
    file_path: Path | None = None,
    size: int | None = None,
) -> None:
    if _blob_exists(registry, repo, digest):
        return
    status, hdrs, resp_body = _request(
        registry, "POST", f"/v2/{repo}/blobs/uploads/", headers={"Content-Length": "0"}
    )
    if status != 202:
        raise RuntimeError(
            f"blob upload start failed ({status}): {resp_body.decode('utf-8', 'replace')[:300]}"
        )
    location = hdrs.get("location")
    if not location:
        raise RuntimeError("blob upload start returned no Location header")
    sep = "&" if "?" in location else "?"
    put_url = f"{location}{sep}digest={urllib.parse.quote(digest, safe=':')}"
    if data is not None:
        status, _, resp_body = _request(
            registry,
            "PUT",
            put_url,
            headers={"Content-Type": "application/octet-stream"},
            body=data,
        )
    else:
        assert file_path is not None and size is not None
        status, _, resp_body = _request(
            registry,
            "PUT",
            put_url,
            headers={"Content-Type": "application/octet-stream"},
            body_path=file_path,
            body_size=size,
        )
    if status not in (200, 201):
        raise RuntimeError(
            f"blob upload PUT failed ({status}): {resp_body.decode('utf-8', 'replace')[:300]}"
        )


def _normalize_tarinfo(info: tarfile.TarInfo) -> tarfile.TarInfo:
    info.uid = 0
    info.gid = 0
    info.uname = ""
    info.gname = ""
    info.mtime = 0
    return info


def _build_layer_tarball(paths: list[str], out_path: Path) -> tuple[str, int, str]:
    """Pack relative paths into a deterministic tar.gz. Returns (gz_digest, gz_size, tar_diff_id)."""
    base = Path.cwd().resolve()
    resolved: list[tuple[Path, str]] = []
    for raw in paths:
        rel = Path(raw)
        if rel.is_absolute() or ".." in rel.parts:
            raise ValueError(f"path must be relative inside workspace: {raw}")
        full = (base / rel).resolve()
        full.relative_to(base)
        if not full.exists():
            raise FileNotFoundError(f"bundle input missing: {raw}")
        resolved.append((full, rel.as_posix()))

    with out_path.open("wb") as raw_fh:
        gz_hasher = HashingWriter(raw_fh)
        with gzip.GzipFile(filename="", mode="wb", fileobj=gz_hasher, mtime=0) as gz_fh:
            tar_hasher = HashingWriter(gz_fh)
            with tarfile.open(fileobj=tar_hasher, mode="w|") as tf:
                for full, arcname in resolved:
                    tf.add(full, arcname=arcname, recursive=True, filter=_normalize_tarinfo)
            tar_hasher.flush()
        gz_hasher.flush()

    return (
        f"sha256:{gz_hasher.hasher.hexdigest()}",
        gz_hasher.size,
        f"sha256:{tar_hasher.hasher.hexdigest()}",
    )


def cmd_push(args: argparse.Namespace) -> int:
    with tempfile.TemporaryDirectory(prefix="oci-bundle-") as tmp:
        layer_path = Path(tmp) / "layer.tar.gz"
        layer_digest, layer_size, diff_id = _build_layer_tarball(args.paths, layer_path)

        config_bytes = json.dumps(
            {
                "architecture": "amd64",
                "os": "linux",
                "rootfs": {"type": "layers", "diff_ids": [diff_id]},
            },
            separators=(",", ":"),
        ).encode("utf-8")
        config_digest = f"sha256:{hashlib.sha256(config_bytes).hexdigest()}"

        _upload_blob(args.registry, args.repo, config_digest, data=config_bytes)
        _upload_blob(
            args.registry, args.repo, layer_digest, file_path=layer_path, size=layer_size
        )

        manifest_bytes = json.dumps(
            {
                "schemaVersion": 2,
                "mediaType": OCI_MANIFEST_MEDIA_TYPE,
                "config": {
                    "mediaType": OCI_CONFIG_MEDIA_TYPE,
                    "digest": config_digest,
                    "size": len(config_bytes),
                },
                "layers": [
                    {
                        "mediaType": OCI_LAYER_MEDIA_TYPE,
                        "digest": layer_digest,
                        "size": layer_size,
                    }
                ],
            },
            separators=(",", ":"),
        ).encode("utf-8")
        expected_digest = f"sha256:{hashlib.sha256(manifest_bytes).hexdigest()}"

        tag = args.tag
        for attempt in range(2):
            cur_tag = tag if attempt == 0 else f"{tag}-r2"
            status, hdrs, resp_body = _request(
                args.registry,
                "PUT",
                f"/v2/{args.repo}/manifests/{cur_tag}",
                headers={"Content-Type": OCI_MANIFEST_MEDIA_TYPE},
                body=manifest_bytes,
            )
            if status in (200, 201):
                got = hdrs.get("docker-content-digest")
                if got and got != expected_digest:
                    raise RuntimeError(
                        f"registry returned digest {got}, expected {expected_digest}"
                    )
                break
            if attempt == 0 and status in (401, 403, 409):
                print(
                    f"oci-bundle: tag {cur_tag} refused ({status}), retrying with {tag}-r2",
                    file=sys.stderr,
                )
                continue
            raise RuntimeError(
                f"manifest PUT failed ({status}): {resp_body.decode('utf-8', 'replace')[:300]}"
            )

    print(expected_digest)
    if args.github_output:
        with open(args.github_output, "a", encoding="utf-8") as fh:
            fh.write(f"digest={expected_digest}\n")
    return 0


def _extract_tar_safely(tar_path: Path, dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    with tarfile.open(tar_path, "r:gz") as tf:
        tf.extractall(dest, filter="data")


def cmd_pull(args: argparse.Namespace) -> int:
    digest = args.digest
    if not DIGEST_RE.match(digest):
        raise ValueError(f"digest must match sha256:<64 hex chars> (got {digest!r})")

    status, _, raw_manifest = _request(
        args.registry,
        "GET",
        f"/v2/{args.repo}/manifests/{digest}",
        headers={"Accept": OCI_MANIFEST_MEDIA_TYPE},
    )
    if status != 200:
        raise RuntimeError(
            f"manifest GET failed ({status}): {raw_manifest.decode('utf-8', 'replace')[:300]}"
        )
    actual_manifest_digest = f"sha256:{hashlib.sha256(raw_manifest).hexdigest()}"
    if actual_manifest_digest != digest:
        raise RuntimeError(
            f"manifest digest mismatch: expected {digest}, got {actual_manifest_digest}"
        )

    manifest = json.loads(raw_manifest.decode("utf-8"))
    layers = manifest.get("layers")
    if not isinstance(layers, list) or len(layers) != 1:
        raise RuntimeError(f"expected exactly 1 layer in manifest, got {len(layers) if isinstance(layers, list) else type(layers).__name__}")
    layer = layers[0]
    layer_digest = layer.get("digest", "")
    layer_size = layer.get("size")
    if not DIGEST_RE.match(layer_digest):
        raise RuntimeError(f"invalid layer digest: {layer_digest!r}")

    parsed = urllib.parse.urlsplit(
        urllib.parse.urljoin(args.registry.rstrip("/") + "/", f"v2/{args.repo}/blobs/{layer_digest}")
    )
    req_path = parsed.path + (f"?{parsed.query}" if parsed.query else "")

    with tempfile.TemporaryDirectory(prefix="oci-bundle-pull-") as tmp:
        blob_path = Path(tmp) / "layer.tar.gz"
        conn = _connect(parsed)
        try:
            conn.request("GET", req_path)
            resp = conn.getresponse()
            if resp.status != 200:
                err_body = resp.read().decode("utf-8", "replace")[:300]
                raise RuntimeError(f"blob GET failed ({resp.status}): {err_body}")
            h = hashlib.sha256()
            got_size = 0
            with blob_path.open("wb") as fh:
                while chunk := resp.read(CHUNK_SIZE):
                    h.update(chunk)
                    got_size += len(chunk)
                    fh.write(chunk)
        finally:
            conn.close()

        actual_layer_digest = f"sha256:{h.hexdigest()}"
        if actual_layer_digest != layer_digest:
            raise RuntimeError(
                f"layer digest mismatch: expected {layer_digest}, got {actual_layer_digest}"
            )
        if isinstance(layer_size, int) and got_size != layer_size:
            raise RuntimeError(
                f"layer size mismatch: expected {layer_size}, got {got_size}"
            )

        _extract_tar_safely(blob_path, Path(args.dest))

    print(f"oci-bundle: extracted {args.repo}@{digest} ({got_size} bytes) to {args.dest}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Push/pull single-layer OCI static bundles")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_push = sub.add_parser("push", help="Pack relative paths and push a single-layer OCI bundle")
    p_push.add_argument("--registry", required=True, help="Base HTTP(S) URL of the OCI registry (e.g. http://192.168.0.80:5004)")
    p_push.add_argument("--repo", required=True, help="Repository name inside the registry (e.g. design/site)")
    p_push.add_argument("--tag", required=True, help="Unique tag for this push (retries with -r2 on tag overwrite refusal)")
    p_push.add_argument("--github-output", help="Optional GITHUB_OUTPUT path to append digest=sha256:...")
    p_push.add_argument("paths", nargs="+", help="Workspace-relative files or directories to include in the bundle")
    p_push.set_defaults(func=cmd_push)

    p_pull = sub.add_parser("pull", help="Pull, SHA-256 verify, and extract a single-layer OCI bundle")
    p_pull.add_argument("--registry", required=True, help="Base HTTP(S) URL of the OCI registry (e.g. http://127.0.0.1:5004)")
    p_pull.add_argument("--repo", required=True, help="Repository name inside the registry (e.g. design/site)")
    p_pull.add_argument("--digest", required=True, help="Content-addressed manifest digest (sha256:<64 hex chars>)")
    p_pull.add_argument("--dest", required=True, help="Destination directory to extract the verified bundle into")
    p_pull.set_defaults(func=cmd_pull)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
