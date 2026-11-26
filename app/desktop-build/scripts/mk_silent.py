# -*- coding: utf-8 -*-
"""生成一个用于自测的静默安装包：解压到工作区内的目录（不污染 AppData）。"""
import os

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TARGET = (HERE + "/runtime/install-test").replace("/", "\\")

CONF = """;!@Install@!UTF-8!
Title="旅行足迹 自测安装"
InstallPath="%TARGET%"
Silent=1
Progress="yes"
Overwrite="yes"
Setup="安装.vbs"
;!@InstallEnd@!
""".replace("%TARGET%", TARGET)

out = os.path.join(HERE, "sfx-silent.conf")
with open(out, "w", encoding="utf-8-sig", newline="\r\n") as f:
    f.write(CONF)
print(open(out, encoding="utf-8-sig").read())
print("target:", TARGET)
