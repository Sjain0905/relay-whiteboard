"""Package official Node.js 24 binaries alongside a fresh npm run pack."""
from pathlib import Path
import sys,zipfile,tarfile,hashlib
R=Path(sys.argv[1])
out=Path('build/releases')
out.mkdir(exist_ok=True,parents=True)
win='''@echo off
setlocal
cd /d "%~dp0"
echo Relay Whiteboard
echo 1. This computer only
echo 2. Share on a trusted private network (unencrypted HTTP unless TLS is configured)
choice /C 12 /N /M "Choose 1 or 2: "
if errorlevel 3 exit /b 1
if errorlevel 2 (
  "%~dp0node.exe" relay.mjs --lan --open
) else (
  "%~dp0node.exe" relay.mjs --open
)
if errorlevel 1 pause
'''
unix='''#!/bin/sh
cd "$(dirname "$0")" || exit 1
echo "Relay Whiteboard"
echo "1. This computer only"
echo "2. Share on a trusted private network (unencrypted HTTP unless TLS is configured)"
printf "Choose 1 or 2: "
read -r mode
case "$mode" in
  1) exec ./node relay.mjs --open ;;
  2) exec ./node relay.mjs --open --lan ;;
  *) exit 1 ;;
esac
'''
def add(z,name,body,execute=False):
    entry=zipfile.ZipInfo("Relay/"+name)
    entry.create_system=3
    entry.external_attr=(0o100755 if execute else 0o100644)<<16
    z.writestr(entry,body,compress_type=zipfile.ZIP_DEFLATED,compresslevel=5)
checks=[]
for line in Path("scripts/node-sha256.txt").read_text().splitlines():
    checksum,f=line.split()
    path=R/f
    if hashlib.sha256(path.read_bytes()).hexdigest()!=checksum: raise RuntimeError(f)
    prefix=f.removesuffix(".tar.gz").removesuffix(".tar.xz").removesuffix(".zip")
    platform=prefix.split("-",2)[2]
    windows=platform.startswith("win")
    mac=platform.startswith("darwin")
    name="Relay-"+platform.replace("darwin","macOS").replace("win-","Windows-")+".zip"
    with zipfile.ZipFile(out/name,"w") as z:
        for filename in sorted(Path("build/Relay").rglob("*")):
            if filename.is_file() and filename.name!=".DS_Store":
                add(z,filename.relative_to("build/Relay").as_posix(),filename.read_bytes())
        if windows:
            with zipfile.ZipFile(path) as arc:
                add(z,"node.exe",arc.read(prefix+"/node.exe"),True)
                add(z,"NODE-LICENSE.txt",arc.read(prefix+"/LICENSE"))
            add(z,"Start Relay.cmd",win.replace("\n","\r\n").encode())
        else:
            with tarfile.open(path) as arc:
                for item in arc:
                    if item.name==prefix+"/bin/node":add(z,"node",arc.extractfile(item).read(),True)
                    if item.name==prefix+"/LICENSE":add(z,"NODE-LICENSE.txt",arc.extractfile(item).read())
            add(z,"Start Relay."+("command" if mac else "sh"),unix.encode(),True)
    with zipfile.ZipFile(out/name) as z:
        assert z.testzip() is None and "Relay/NODE-LICENSE.txt" in z.namelist()
        assert "Relay/"+("node.exe" if windows else "node") in z.namelist()
    checks.append(hashlib.sha256((out/name).read_bytes()).hexdigest()+"  "+name)
    print("Verified",name,flush=True)
(out/"SHA256SUMS.txt").write_text("\n".join(checks)+"\n")
