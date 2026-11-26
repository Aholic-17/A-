# -*- coding: utf-8 -*-
"""把 Web 产物 + 桌面运行时组装成一个可直接运行的 Windows 应用目录。

目录结构（Electron 支持直接从 resources/app 目录加载，不必打成 asar）：
    app/
      electron.exe -> 旅行足迹.exe
      resources/
        app/
          package.json  main.js  preload.js  icon.ico  app-dist/
"""
import os
import shutil
import zipfile

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RUNTIME = os.path.join(HERE, "runtime")
PKG = os.path.join(RUNTIME, "pkg")
APP = os.path.join(RUNTIME, "app")
DIST = os.path.join(HERE, "app-dist")


def clean():
    for d in (PKG, APP):
        if os.path.isdir(d):
            shutil.rmtree(d, ignore_errors=True)
    os.makedirs(APP, exist_ok=True)


def unzip():
    with zipfile.ZipFile(os.path.join(RUNTIME, "electron.zip")) as z:
        z.extractall(PKG)
    print("已解压运行时 ->", PKG)


def assemble():
    shutil.copytree(PKG, APP, dirs_exist_ok=True)

    # 主程序改名
    src_exe = os.path.join(APP, "electron.exe")
    dst_exe = os.path.join(APP, "旅行足迹.exe")
    if os.path.isfile(src_exe):
        os.rename(src_exe, dst_exe)

    # Electron 自带的示例应用在 apare librepor resources
    res = os.path.join(APP, "resources")
    os.makedirs(res, exist_ok=True)
    for junk in ("default_app.asar", "electron.asar"):
        p = os.path.join(res, junk)
        if os.path.isfile(p):
            os.remove(p)

    app_dir = os.path.join(res, "app")
    os.makedirs(app_dir, exist_ok=True)
    for item in ("main.js", "preload.js", "data-store.js"):
        shutil.copy2(os.path.join(HERE, item), os.path.join(app_dir, item))
    shutil.copy2(os.path.join(HERE, "icon.ico"), os.path.join(app_dir, "icon.ico"))

    if os.path.isdir(os.path.join(app_dir, "app-dist")):
        shutil.rmtree(os.path.join(app_dir, "app-dist"))
    shutil.copytree(DIST, os.path.join(app_dir, "app-dist"))

    pkg = {
        "name": "travel-footprints-desktop",
        "version": "1.0.0",
        "description": "旅行足迹 · 走遍世界去发现自己",
        "main": "main.js",
        "private": True,
    }
    import json
    with open(os.path.join(app_dir, "package.json"), "w", encoding="utf-8") as f:
        json.dump(pkg, f, ensure_ascii=False, indent=2)

    size = 0
    for dp, _, fs in os.walk(APP):
        for f in fs:
            size += os.path.getsize(os.path.join(dp, f))
    print("已组装", APP, f"{size / 1024 / 1024:.1f} MB")
    print("主程序:", dst_exe, os.path.isfile(dst_exe))


if __name__ == "__main__":
    clean()
    unzip()
    assemble()
