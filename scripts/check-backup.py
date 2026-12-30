"""Check a HartaOS ZIP locally, without extracting files or connecting to a database."""
import json
import re
import sys
from zipfile import ZipFile


def check(path):
    with ZipFile(path) as archive:
        if archive.testzip() is not None:
            raise ValueError("Damaged file inside archive")
        records = json.loads(archive.read("records.json"))
        tables = records["tables"]
        if records["app"] != "HartaOS" or records["version"] != 1 or len(tables["users"]) != 1:
            raise ValueError("Expected a single HartaOS v1 account")
        if records["records"] != sum(len(rows) for rows in tables.values()):
            raise ValueError("Wrong record count")
        owner = tables["users"][0]["id"]
        if not re.fullmatch(r"[0-9a-f-]{36}", owner):
            raise ValueError("Invalid user folder")
        prefix = f"property-images/{owner}/"
        expected = set()
        for table in ("property_images", "master_photos"):
            for row in tables[table]:
                name = "property-images/" + row["storage_path"]
                if not name.startswith(prefix) or not re.fullmatch(r"[0-9a-f-]+/[\w-]+\.jpg", name[len(prefix):]):
                    raise ValueError("Invalid photo path")
                expected.update((name, name[:-4] + ".thumb.jpg"))
        submissions = {row["id"] for row in tables["submissions"]}
        inventory = set()
        for item in json.loads(archive.read("files.json")):
            name = item["name"]
            submission = re.fullmatch(re.escape(prefix) + r"submissions/([a-f0-9-]{36})/[0-9](\.thumb)?\.jpg", name)
            if name not in expected and not (submission and submission[1] in submissions):
                raise ValueError("Unexpected photo in inventory")
            if name in inventory or not item["bytes"] or archive.getinfo(name).file_size != item["bytes"]:
                raise ValueError("Duplicate file or incorrect size")
            inventory.add(name)
        names = archive.namelist()
        if not expected.issubset(inventory) or len(names) != len(inventory) + 2 or set(names) != inventory | {"records.json", "files.json"}:
            raise ValueError("Missing or extra files")
        print(f"Checked {records['records']} records and {len(inventory)} photo files")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 scripts/check-backup.py <backup.zip>")
    check(sys.argv[1])
