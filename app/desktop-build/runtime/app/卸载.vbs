Option Explicit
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
    dataDir = ws.ExpandEnvironmentStrings("%APPDATA%") & "\Footprint"
    If fso.FolderExists(dataDir) Then fso.DeleteFolder dataDir, True
End If

ws.Run "cmd /c ping -n 3 127.0.0.1 >nul && rmdir /s /q """ & base & """", 0, False
MsgBox "旅行足迹已卸载。", vbInformation, "卸载旅行足迹"
