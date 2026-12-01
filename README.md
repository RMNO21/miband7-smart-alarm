<div align="center">

<img src="docs/screenshots/icon.png" width="90" height="90" alt="Smart Alarm Icon" />

# Mi Band 7 Smart Alarm (Zepp OS 1.0)

**A lightweight, crash-resistant smart alarm mini-app for Xiaomi Smart Band 7.**  
Requires walking **20 steps** (configurable) to unlock the final **30-second STOP** confirmation, includes **1-tap Sleep Alarm** (`+8h` / customizable `4h–12h`), **Temp / Once / Weekly Repeat** modes, **anti-cheat Snooze & Force Stop locks**, and **persistent flash storage**.

![App Showcase](docs/screenshots/showcase.png)

</div>

---

## Key Features

- **1-Tap Quick Sleep Alarm (`+8h Sleep`)**: Instantly schedules a temporary alarm `N` hours from now (configurable `4h–12h` in `0.5h` steps in Settings).
- **Walk-to-Dismiss + Final 30s `STOP` Confirmation**:
  - Tracks steps via `hmSensor.id.STEP` (`data:user.hd.step`), persisting `startSteps` across snoozes and handling midnight rollovers.
  - Once the step goal (`10 / 20 / 30 / 50` steps) is reached, enters a **30-second final `STOP` state** (`Goal Reached!`) to verify you are awake before auto-dismissing.
- **Anti-Cheat Locks**:
  - **Snooze (`1m / 3m / 5m / 10m`)**: Free for the first 5 manual snoozes; from the 5th snooze onward, Snooze is **locked for the first 30 seconds** of ringing.
  - **Force Stop (5-tap)**: Locked for the **first 60 seconds** of ringing (`Force (60s)`), then unlocks for emergencies.
  - **Broken Sensor Fallback**: If `hmSensor.id.STEP` is unavailable, `Dismiss` unlocks automatically.
- **Unattended Band Protection**: Rings for **5 minutes** (`300s`) per cycle and auto-snoozes up to **12 times** (`~77–125 min` total depending on snooze duration) before automatically stopping.
- **Alarm Modes**:
  - `Temp (Del)`: Auto-deletes after dismissal.
  - `Once (Keep)`: Stays in list and toggles `OFF` after dismissal.
  - `Repeat`: Weekly schedules (`Mon–Fri`, `Daily`, `Sat–Sun`, `Mon/Wed/Fri`, `Tue/Thu`).
- **Low-RAM Optimization for Mi Band 7**:
  - Uses `hmApp.reloadPage` so only **one page** is in RAM at a time.
  - Dirty-checked widget updates, 3 alarm slots (`MAX_ALARMS = 3`), and `try/finally` `hmFS.close(fd)` guards.

---

## Ringing & Wake-Up Flow

```mermaid
flowchart TD
    A["Alarm Fires (page/ring)"] --> B["Continuous Vibration (scene=5, 2s re-trigger)"]
    B --> C{"Walked >= Target Steps?"}
    C -- Yes --> D["Final Confirm: STOP (30s)"]
    D -- "Tap STOP or 30s elapsed" --> E["Dismiss & Clean Up"]
    C -- No --> F{"User Action?"}
    F -- "Snooze (locked 30s if >=5 snoozes)" --> G["Schedule Next Ring + Exit"]
    F -- "Force Stop 5x (locked first 60s)" --> E
    F -- "Unattended for 5m (300s)" --> H{"autoSnoozeCount < 12?"}
    H -- Yes --> G
    H -- No --> E
```

---

## Screenshots

| Home | New / Edit Alarm | Settings |
| :---: | :---: | :---: |
| ![Home](docs/screenshots/home.png) | ![Add](docs/screenshots/add.png) | ![Settings](docs/screenshots/settings.png) |

---

## Installation on Mi Band 7

1. Download the pre-built binary: [`app/dist/app.bin`](app/dist/app.bin)
2. Transfer `app.bin` to your Android phone.
3. Install it using **Notify for Xiaomi** (`Tools > Install app`) or **Zepp OS Toolbox**.
4. Open **Smart Alarm** from your Mi Band 7 app list.

---

## Build & Test from Source

### Prerequisites
- Python 3.10+ (`pillow`, `qrcode`)
- `gjs` (GNOME JavaScript / SpiderMonkey) for unit & Zepp OS 1.0 lifecycle mock tests
- [`melianmiko/zmake`](https://github.com/melianmiko/zmake) placed in `tools/zmake`
- Optional: [`melianmiko/ZeppPlayer`](https://github.com/melianmiko/ZeppPlayer) in `tools/ZeppPlayer` + Node.js for headless PNG rendering

### Run Tests & Build `.bin`

```bash
python3 -m venv .venv
.venv/bin/pip install pillow qrcode
.venv/bin/python build.py
```

Output:
- Unit & Zepp OS 1.0 mock tests (`53` assertions in `tests/test_alarm_core.js`)
- Compiled Mi Band 7 package at `app/dist/app.bin`
