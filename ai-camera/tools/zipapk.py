#!/usr/bin/env python3
"""Упаковка APK: собирает zip с правильным выравниванием (замена zipalign).

Незапакованные (STORED) записи выравниваются по 4 байта, resources.arsc
хранится без сжатия (требование Android 11+ для targetSdk >= 30).
"""
import os
import sys
import zipfile

ALIGN = 4


def add_tree(zf, root, arc_prefix=""):
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort()
        for fn in sorted(filenames):
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            arc = (arc_prefix + rel) if arc_prefix else rel
            zf.write(full, arc)


def main():
    out_apk = sys.argv[1]
    inputs = sys.argv[2:]
    staged = []  # (arcname, data_bytes, compress)

    seen = set()
    for item in inputs:
        if os.path.isdir(item):
            root = item.rstrip("/")
            base = os.path.basename(root)
            prefix = ""
            # каталог assets/ кладётся в корень APK как assets/...
            if base in ("assets", "res", "lib"):
                prefix = base + "/"
            for dirpath, dirnames, filenames in os.walk(root):
                dirnames.sort()
                for fn in sorted(filenames):
                    full = os.path.join(dirpath, fn)
                    rel = os.path.relpath(full, root).replace(os.sep, "/")
                    arc = prefix + rel
                    if arc in seen:
                        continue
                    seen.add(arc)
                    with open(full, "rb") as fh:
                        staged.append((arc, fh.read()))
        elif item.endswith(".apk") or zipfile.is_zipfile(item):
            with zipfile.ZipFile(item) as zin:
                for info in zin.infolist():
                    if info.is_dir() or info.filename in seen:
                        continue
                    if info.filename.startswith("META-INF/"):
                        continue
                    seen.add(info.filename)
                    staged.append((info.filename, zin.read(info)))
        else:
            arc = os.path.basename(item)
            if arc in seen:
                continue
            seen.add(arc)
            with open(item, "rb") as fh:
                staged.append((arc, fh.read()))

    # Порядок: манифест, resources.arsc, res/, assets/, lib/, classes*.dex, прочее
    def order_key(item):
        name = item[0]
        if name == "AndroidManifest.xml":
            return (0, name)
        if name == "resources.arsc":
            return (1, name)
        if name.startswith("res/"):
            return (2, name)
        if name.startswith("assets/"):
            return (3, name)
        if name.startswith("lib/"):
            return (4, name)
        if name.endswith(".dex"):
            return (5, name)
        return (6, name)

    staged.sort(key=order_key)

    with open(out_apk, "wb") as fh:
        zf = zipfile.ZipFile(fh, "w", allowZip64=False)
        for arc, data in staged:
            stored = arc == "resources.arsc" or arc.startswith("res/raw/") or arc.endswith(".so")
            method = zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED
            info = zipfile.ZipInfo(arc, date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = method
            info.external_attr = (0o644 & 0xFFFF) << 16
            if stored:
                info.create_system = 0
            zf.writestr(info, data, compress_type=method,
                        compresslevel=9 if method == zipfile.ZIP_DEFLATED else None)
        zf.close()

    # повторный проход: физическое выравнивание STORED-записей по 4 байта
    align_apk(out_apk)
    print("OK", out_apk, os.path.getsize(out_apk), "bytes", len(staged), "entries")


def align_apk(path):
    with open(path, "rb") as fh:
        src = zipfile.ZipFile(fh)
        items = []
        for info in src.infolist():
            items.append((info, src.read(info)))
    tmp = path + ".aligned"
    with open(tmp, "wb") as fh:
        zf = zipfile.ZipFile(fh, "w", allowZip64=False)
        for info, data in items:
            ni = zipfile.ZipInfo(info.filename, date_time=info.date_time)
            ni.compress_type = info.compress_type
            ni.external_attr = info.external_attr
            ni.create_system = info.create_system
            if ni.compress_type == zipfile.ZIP_STORED:
                # zipfile не умеет padding — делаем его через extra-поле
                pad = (-(_data_offset(zf) + 30 + len(ni.filename.encode())) % ALIGN)
                ni.extra = b"\x00" * pad if pad else b""
            zf.writestr(ni, data)
        zf.close()
    os.replace(tmp, path)


def _data_offset(zf):
    """Текущая позиция записи в файле (для расчёта padding)."""
    return zf.fp.tell()


if __name__ == "__main__":
    main()
