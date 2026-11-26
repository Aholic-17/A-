# -*- coding: utf-8 -*-
"""生成自解压安装程序的配置与安装/卸载脚本。

为什么用 WinRAR SFX：本机环境里 Node 侧的 NSIS 工具链会被安全策略反复清理，
而 WinRAR 是本机已安装的 licensed 软件，生成的 exe 同样是标准安装包形态：
双击→询问安装位置→显示进度→写入开始菜单与桌面快捷方式→自动启动。
"""
import os

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(HERE, "runtime", "app")

SFX_CONF = """;!@Install@!UTF-8!
Title="旅行足迹 1.0.0 安装"
InstallPath="%LOCALAPPDATA%\\Footprint"
Progress="yes"
Overwrite="yes"
Setup="安装.vbs"
;!@InstallEnd@!
"""

INSTALL_VBS = r'''Option Explicit
' 旅行足迹 · 安装后处理：创建快捷方式并启动
Dim fso, ws, base, desktop, programs, menuPath, lnk
Set fso = CreateObject("Scripting.FileSystemObject")
Set ws = CreateObject("WScript.Shell")

base = fso.GetParentFolderName(WScript.ScriptFullName)
desktop = ws.SpecialFolders("Desktop")
programs = ws.SpecialFolders("Programs")
menuPath = programs & "\旅行足迹"
If Not fso.FolderExists(menuPath) Then fso.CreateFolder(menuPath)

Set lnk = ws.CreateShortcut(desktop & "\旅行足迹.lnk")
lnk.TargetPath = base & "\旅行足迹.exe"
lnk.WorkingDirectory = base
lnk.IconLocation = base & "\resources\app\icon.ico,0"
lnk.Description = "旅行足迹 · 走遍世界去发现自己"
lnk.Save

Set lnk = ws.CreateShortcut(menuPath & "\旅行足迹.lnk")
lnk.TargetPath = base & "\旅行足迹.exe"
lnk.WorkingDirectory = base
lnk.IconLocation = base & "\resources\app\icon.ico,0"
lnk.Description = "旅行足迹 · 走遍世界去发现自己"
lnk.Save

Set lnk = ws.CreateShortcut(menuPath & "\卸载 旅行足迹.lnk")
lnk.TargetPath = base & "\卸载.vbs"
lnk.WorkingDirectory = base
lnk.IconLocation = "%SystemRoot%\System32\imageres.dll,1"
lnk.Description = "卸载旅行足迹"
lnk.Save

ws.Run """" & base & "\旅行足迹.exe""", 1, False
'''

UNINSTALL_VBS = r'''Option Explicit
' 旅行足迹 · 卸载：结束进程、清理快捷方式、询问是否删除使用数据
Dim fso, ws, base, desktop, programs, menuPath, ans, dataDir
Set fso = CreateObject("Scripting.FileSystemObject")
Set ws = CreateObject("WScript.Shell")

base = fso.GetParentFolderName(WScript.ScriptFullName)
desktop = ws.SpecialFolders("Desktop")
programs = ws.SpecialFolders("Programs")
menuPath = programs & "\旅行足迹"

ans = MsgBox("确定要卸载「旅行足迹」吗？", vbYesNo + vbQuestion, "卸载旅行足迹")
If ans <> vbYes Then WScript.Quit

ws.Run "taskkill /F /IM ""旅行足迹.exe""", 0, True

If fso.FileExists(desktop & "\旅行足迹.lnk") Then fso.DeleteFile desktop & "\旅行足迹.lnk"
If fso.FolderExists(menuPath) Then fso.DeleteFolder menuPath, True

ans = MsgBox("是否同时删除你的足迹、随笔与照片？" & vbCrLf & vbCrLf & _
    "选择「是」：连同本机保存的全部数据一起删除。" & vbCrLf & _
    "选择「否」：保留数据，下次重新安装后仍能看到。", vbYesNo + vbQuestion, "卸载旅行足迹")
If ans = vbYes Then
    dataDir = ws.ExpandEnvironmentStrings("%APPDATA%") & "\travel-footprints-desktop"
    If fso.FolderExists(dataDir) Then fso.DeleteFolder dataDir, True
End If

ws.Run "cmd /c ping -n 3 127.0.0.1 >nul && rmdir /s /q """ & base & """", 0, False
MsgBox "旅行足迹已卸载。", vbInformation, "卸载旅行足迹"
'''


def write(path: str, content: str, encoding: str) -> None:
    with open(path, "w", encoding=encoding, newline="\r\n") as f:
        f.write(content)
    print("写入", os.path.relpath(path, HERE))


def main() -> None:
    if not os.path.isdir(APP):
        raise SystemExit("请先运行 scripts/assemble.py 生成 runtime/app")

    write(os.path.join(HERE, "sfx.conf"), SFX_CONF, "utf-8-sig")
    # VBS 解释器按 ANSI 读脚本，中文必须落成 GBK，否则会变成乱码
    write(os.path.join(APP, "安装.vbs"), INSTALL_VBS, "gbk")
    write(os.path.join(APP, "卸载.vbs"), UNINSTALL_VBS, "gbk")


if __name__ == "__main__":
    main()
