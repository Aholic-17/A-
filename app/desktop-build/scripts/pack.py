# -*- coding: utf-8 -*-
"""用 WinRAR 把 runtime/app 压成自解压安装程序 exe。"""
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(HERE, "runtime", "app")
CONF = os.environ.get("PACK_CONF") or os.path.join(HERE, "sfx.conf")
RELEASE = os.path.join(HERE, "release")

CANDIDATES = [
    r"C:\Program Files\WinRAR\Rar.exe",
    r"C:\Program Files (x86)\WinRAR\Rar.exe",
    r"C:\Program Files\WinRAR\WinRAR.exe",
]


def find_rar() -> str:
    for c in CANDIDATES:
        if os.path.isfile(c):
            return c
    raise SystemExit("未找到 WinRAR，无法生成自解压安装包")


def main() -> None:
    rar = find_rar()
    os.makedirs(RELEASE, exist_ok=True)
    default_out = os.path.join(RELEASE, "旅行足迹-1.0.0-安装版.exe")
    out = os.environ.get("PACK_OUT") or default_out
    if os.path.isfile(out):
        os.remove(out)

    # WinRAR 出来的图形自解压模块
    cmd = [
        rar, "a", "-sfx", f"-z{CONF}", "-r", "-ep1", "-m3", "-s", "-ibck", "-cfg-",
        "--", out, "*",
    ]
    print("运行:", " ".join(cmd[:6]), "...", flush=True)
    t0 = time.time()
    proc = subprocess.run(cmd, cwd=APP, capture_output=True)
    # Rar 的输出是本地代码页
    print(proc.stdout.decode("mbcs", errors="replace")[-1500:])
    print(proc.stderr.decode("mbcs", errors="replace")[-800:])
    took = time.time() - t0

    if proc.returncode != 0 or not os.path.isfile(out):
        print(f"失败 returncode={proc.returncode}")
        sys.exit(1)

    size_mb = os.path.getsize(out) / 1024 / 1024
    print(f"完成 {out}  {size_mb:.1f} MB  用时 {took / 60:.1f} 分钟")


if __name__ == "__main__":
    main()
