@echo off
REM Native Windows build with MSVC (Visual Studio 2022 Developer Command Prompt).
setlocal
if not exist build\msvc mkdir build\msvc
cl /nologo /std:c++17 /EHsc /O2 /DUNICODE /D_UNICODE /DNOMINMAX ^
   /I src /I vendor\webview2\include ^
   src\main.cpp src\core\Util.cpp src\core\Catalog.cpp src\core\AccountStore.cpp ^
   src\core\SteamService.cpp src\core\SteamApp.cpp src\platform\SteamWindow.cpp ^
   /Fe:build\msvc\Steam.exe ^
   /link /SUBSYSTEM:WINDOWS ^
   vendor\webview2\lib\x64\WebView2Loader.dll.lib vendor\webview2\lib\x64\WebView2Guid.lib ^
   ole32.lib oleaut32.lib user32.lib gdi32.lib shell32.lib shlwapi.lib
copy vendor\webview2\lib\x64\WebView2Loader.dll build\msvc\ >nul
xcopy /E /I /Y ui build\msvc\ui >nul
echo Built build\msvc\Steam.exe
endlocal
