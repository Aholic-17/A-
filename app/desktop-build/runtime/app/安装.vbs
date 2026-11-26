Option Explicit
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
