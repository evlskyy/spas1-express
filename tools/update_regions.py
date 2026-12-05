#!/usr/bin/env python3
"""Build the bundled Indonesia region dataset from @nusawilayah/data."""
import base64
import csv
import hashlib
import io
import json
import os
import tarfile
import urllib.request

VERSION = "2025.2.5"
URL = f"https://registry.npmjs.org/@nusawilayah/data/-/data-{VERSION}.tgz"
SHA512 = "aixcCoYxdtXIC+8J+NHOHYpRHJG0u+Rl8d3+PyfJhUSizwHeEgdCwEifBFqpiC9mTWVWLef3AMyFhZqOkiiHWg=="
OUTPUT = os.path.join(os.path.dirname(__file__), "..", "data", "regions.js")


def read_csv(archive, name):
    member = archive.extractfile(f"package/export/csv/{name}.csv")
    if member is None:
        raise FileNotFoundError(f"Dataset tidak berisi {name}.csv")
    text = io.TextIOWrapper(member, encoding="utf-8-sig", newline="")
    return list(csv.DictReader(text))


def group_rows(rows, parent_key, fields):
    grouped = {}
    for row in rows:
        grouped.setdefault(row[parent_key], []).append([row[key] for key in fields])
    return grouped


def main():
    request = urllib.request.Request(URL, headers={"User-Agent": "spas1-express-region-builder"})
    with urllib.request.urlopen(request, timeout=60) as response:
        archive_bytes = response.read()

    digest = base64.b64encode(hashlib.sha512(archive_bytes).digest()).decode("ascii")
    if digest != SHA512:
        raise ValueError("Integritas arsip dataset tidak cocok dengan SHA-512 yang dipatok.")

    with tarfile.open(fileobj=io.BytesIO(archive_bytes), mode="r:gz") as archive:
        provinces = [[row["kode"], row["nama"]] for row in read_csv(archive, "provinsi")]
        regencies = group_rows(read_csv(archive, "kabupaten"), "induk", ["kode", "nama", "tipe"])
        districts = group_rows(read_csv(archive, "kecamatan"), "induk", ["kode", "nama"])
        villages = group_rows(read_csv(archive, "desa"), "induk", ["kode", "nama", "tipe", "kode_pos"])

    counts = {
        "provinces": len(provinces),
        "regencies": sum(map(len, regencies.values())),
        "districts": sum(map(len, districts.values())),
        "villages": sum(map(len, villages.values())),
    }
    expected = {"provinces": 38, "regencies": 514, "districts": 7285, "villages": 83762}
    if counts != expected:
        raise ValueError(f"Jumlah data tidak sesuai. Diharapkan {expected}, didapat {counts}.")

    payload = {
        "version": VERSION,
        "counts": counts,
        "provinces": provinces,
        "regencies": regencies,
        "districts": districts,
        "villages": villages,
    }
    os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
    with open(OUTPUT, "w", encoding="utf-8", newline="\n") as output:
        output.write("globalThis.SPAS1_REGION_DATA=")
        json.dump(payload, output, ensure_ascii=False, separators=(",", ":"))
        output.write(";\n")
    print(f"Dataset wilayah {counts} dibuat: {os.path.getsize(OUTPUT):,} byte → {OUTPUT}")


if __name__ == "__main__":
    main()
