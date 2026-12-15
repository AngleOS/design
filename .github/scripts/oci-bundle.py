#!/usr/bin/env python3
"""Push static site bundles as single-layer OCI v1.1 images on the LAN deploy registry.

Used by deploy.yml to build on ca-server-2's CI VM (192.168.0.80:5004) so ca-server's deploy
runner can pull the verified bundle by content-addressed @sha256: digest from 127.0.0.1:5004 without
running builds, npm installs, or Docker image loads on ca-server's worn SSD (AngleOS/infra#835).
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import http.client
import json
import sys
import tarfile
import tempfile
import urllib.parse
from pathlib import Path

OCI_MANIFEST_MEDIA_TYPE = "application/vnd.oci.image.manifest.v1+json"
OCI_CONFIG_MEDIA_TYPE = "application/vnd.oci.image.config.v1+json"
OCI_LAYER_MEDIA_TYPE = "application/vnd.oci.image.layer.v1.tar+gzip"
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


def _validate_registry(registry: str) -> None:
    parsed = urllib.parse.urlsplit(registry)
    if parsed.scheme not in ("http", "https"):
        raise ValueError(f"unsupported registry scheme: {parsed.scheme!r}")
    if not parsed.hostname:
        raise ValueError(f"registry URL missing hostname: {registry!r}")


def _connect(url: urllib.parse.SplitResult) -> http.client.HTTPConnection:
    if url.scheme not in ("http", "https"):
        raise ValueError(f"unsupported registry scheme: {url.scheme!r}")
    if not url.hostname:
        raise ValueError(f"registry URL missing hostname: {url.geturl()!r}")
    if url.scheme == "https":
        return http.client.HTTPSConnection(url.hostname, url.port or 443, timeout=120)
    return http.client.HTTPConnection(url.hostname, url.port or 80, timeout=120)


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
    if not paths:
        raise ValueError("at least one bundle input path is required")
    base = Path.cwd().resolve()
    resolved: list[tuple[Path, str]] = []
    for raw in paths:
        if not raw or not raw.strip():
            raise ValueError(f"bundle input path must not be empty: {raw!r}")
        rel = Path(raw)
        if rel.is_absolute() or ".." in rel.parts:
            raise ValueError(f"path must be relative inside workspace: {raw}")
        full = (base / rel).resolve()
        full.relative_to(base)
        if full == base:
            raise ValueError(f"bundle input must not be workspace root: {raw!r}")
        if not full.exists():
            raise FileNotFoundError(f"bundle input missing: {raw}")
        resolved.append((full, rel.as_posix()))

    total_files = 0
    with out_path.open("wb") as raw_fh:
        gz_hasher = HashingWriter(raw_fh)
        with gzip.GzipFile(filename="", mode="wb", fileobj=gz_hasher, mtime=0) as gz_fh:
            tar_hasher = HashingWriter(gz_fh)
            with tarfile.open(fileobj=tar_hasher, mode="w|") as tf:
                for full, arcname in resolved:
                    input_files = 0

                    def _track(info: tarfile.TarInfo) -> tarfile.TarInfo:
                        nonlocal input_files, total_files
                        if info.isreg():
                            input_files += 1
                            total_files += 1
                        return _normalize_tarinfo(info)

                    tf.add(full, arcname=arcname, recursive=True, filter=_track)
                    if input_files == 0:
                        raise ValueError(f"bundle input contains no regular files: {arcname}")
            tar_hasher.flush()
        gz_hasher.flush()

    if total_files == 0:
        raise ValueError("bundle contains no regular files")

    return (
        f"sha256:{gz_hasher.hasher.hexdigest()}",
        gz_hasher.size,
        f"sha256:{tar_hasher.hasher.hexdigest()}",
    )


def cmd_push(args: argparse.Namespace) -> int:
    _validate_registry(args.registry)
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


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Push single-layer OCI static bundles")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_push = sub.add_parser("push", help="Pack relative paths and push a single-layer OCI bundle")
    p_push.add_argument("--registry", required=True, help="Base HTTP(S) URL of the OCI registry (e.g. http://192.168.0.80:5004)")
    p_push.add_argument("--repo", required=True, help="Repository name inside the registry (e.g. design/site)")
    p_push.add_argument("--tag", required=True, help="Unique tag for this push (retries with -r2 on tag overwrite refusal)")
    p_push.add_argument("--github-output", help="Optional GITHUB_OUTPUT path to append digest=sha256:...")
    p_push.add_argument("paths", nargs="+", help="Workspace-relative files or directories to include in the bundle")
    p_push.set_defaults(func=cmd_push)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
