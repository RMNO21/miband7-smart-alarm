#!/usr/bin/env python3
"""Build and test script for Mi Band 7 Smart Alarm (Zepp OS 1.0)."""

import pathlib
import subprocess
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent
APP_DIR = ROOT / "app"
SRC_CORE = ROOT / "src" / "alarm_core.js"
ZMAKE_DIR = ROOT / "tools" / "zmake"


def generate_icon():
    """Generate a minimal, sleek, lightweight 90x90 Mi Band 7 launcher icon."""
    assets_dir = APP_DIR / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)
    icon_path = assets_dir / "icon.png"

    # Supersample 2x (180x180) and downsample for crisp anti-aliased edges,
    # then quantize to 64 colors to keep TGA-P size minimal.
    s = 180
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Deep slate-navy minimal circle with subtle electric-blue rim
    draw.ellipse((8, 8, s - 9, s - 9), fill=(18, 28, 48, 255), outline=(10, 132, 255, 255), width=6)
    # Minimal inner clock ring
    draw.ellipse((34, 34, s - 35, s - 35), outline=(235, 242, 255, 255), width=7)
    # Minimalist clock hands (10:10-style clean angle: 12 o'clock & 3 o'clock)
    cx, cy = s // 2, s // 2
    draw.line((cx, cy, cx, 50), fill=(255, 255, 255, 255), width=8)
    draw.line((cx, cy, 126, cy), fill=(10, 132, 255, 255), width=8)
    # Center accent dot
    draw.ellipse((cx - 7, cy - 7, cx + 7, cy + 7), fill=(255, 214, 10, 255))

    img = img.resize((90, 90), Image.Resampling.LANCZOS)
    img = img.quantize(colors=128)
    img.save(icon_path, optimize=True)


def generate_app_js():
    core_code = SRC_CORE.read_text(encoding="utf-8")
    app_js = f"""(() => {{
  var __$$app$$__ = __$$hmAppManager$$__.currentApp;
  var globalScope = {{}};

  (function (globalThis, module) {{
{core_code}
  }})(globalScope, undefined);

  var AlarmCore = globalScope.AlarmCore;

  var hmFsStorage = {{
    readText: function (filename) {{
      var fd = -1;
      try {{
        var statRes = hmFS.stat(filename);
        var fsStat = statRes[0];
        var err = statRes[1];
        if (err !== 0 || !fsStat || fsStat.size <= 0) return '';
        fd = hmFS.open(filename, hmFS.O_RDONLY);
        if (fd < 0) return '';
        var buf = new ArrayBuffer(fsStat.size);
        hmFS.read(fd, buf, 0, fsStat.size);
        return AlarmCore.bufferToStr(buf);
      }} catch (e) {{
        return '';
      }} finally {{
        if (fd >= 0) {{
          try {{ hmFS.close(fd); }} catch (e2) {{}}
        }}
      }}
    }},
    writeText: function (filename, text) {{
      var fd = -1;
      try {{
        var buf = AlarmCore.strToBuffer(text);
        fd = hmFS.open(filename, hmFS.O_RDWR | hmFS.O_CREAT | hmFS.O_TRUNC);
        if (fd < 0) return false;
        hmFS.write(fd, buf, 0, buf.byteLength);
        return true;
      }} catch (e) {{
        return false;
      }} finally {{
        if (fd >= 0) {{
          try {{ hmFS.close(fd); }} catch (e2) {{}}
        }}
      }}
    }}
  }};

  var hmTimeAdapter = {{
    now: function () {{
      try {{
        var t = hmSensor.createSensor(hmSensor.id.TIME);
        return {{ hour: t.hour, minute: t.minute, second: t.second, week: t.week || 1, utc: t.utc }};
      }} catch (e) {{
        return {{ hour: 0, minute: 0, second: 0, week: 1, utc: 0 }};
      }}
    }}
  }};

  var hmAlarmAdapter = {{
    alarmNew: function (opts) {{
      return hmApp.alarmNew(opts);
    }},
    alarmCancel: function (id) {{
      return hmApp.alarmCancel(id);
    }}
  }};

  var alarmManager = AlarmCore.createManager({{
    storage: hmFsStorage,
    alarmApi: hmAlarmAdapter,
    timeApi: hmTimeAdapter,
    appId: AlarmCore.APP_ID
  }});

  var sharedCtx = {{
    AlarmCore: AlarmCore,
    alarmManager: alarmManager
  }};

  __$$app$$__._smartAlarmCtx = sharedCtx;
  __$$app$$__.app = DeviceRuntimeCore.App({{
    globalData: sharedCtx,
    onCreate: function (options) {{}},
    onShow: function (options) {{}},
    onHide: function (options) {{}},
    onDestroy: function (options) {{}},
    onError: function (error) {{}},
    onPageNotFound: function (obj) {{}},
    onUnhandledRejection: function (obj) {{}}
  }});
  if (__$$app$$__.app) {{
    __$$app$$__.app.globalData = sharedCtx;
    __$$app$$__.app._options = __$$app$$__.app._options || {{ globalData: sharedCtx }};
  }}
}})();
"""
    (APP_DIR / "app.js").write_text(app_js, encoding="utf-8")


def run_tests():
    print("[1/3] Running GJS unit & syntax tests...")
    subprocess.run(["gjs", str(ROOT / "tests" / "test_alarm_core.js")], cwd=ROOT, check=True)
    subprocess.run(
        [
            "gjs",
            "-c",
            "const GLib=imports.gi.GLib; const [ok,b]=GLib.file_get_contents('app/app.js'); new Function(imports.byteArray.toString(b)); print('app/app.js syntax OK');",
        ],
        cwd=ROOT,
        check=True,
    )


def build_bin():
    print("[2/3] Building .bin package with zmake...")
    py = ROOT / ".venv" / "bin" / "python"
    env = {"PYTHONPATH": str(ZMAKE_DIR), "PATH": "/usr/bin:/bin"}
    subprocess.run([str(py), "-m", "zmake", str(APP_DIR)], cwd=ROOT, env=env, check=True)

    dist_dir = APP_DIR / "dist"
    bins = list(dist_dir.glob("*.bin"))
    if not bins:
        raise RuntimeError("No .bin output found in app/dist")
    for b in bins:
        print(f"[3/3] Built: {b} ({b.stat().st_size} bytes)")


if __name__ == "__main__":
    generate_icon()
    generate_app_js()
    run_tests()
    build_bin()
