# A Painful macOS Lesson: Deleting Little Snitch by Dragging It to the Trash and Losing All Wi-Fi

Short version of the story: I uninstalled Little Snitch the way I remove any other app — by dragging `Little Snitch.app` into the Trash. Five minutes later, Wi-Fi still showed full bars, yet every page came up blank, `ping 8.8.8.8` got no reply at all, and Terminal could not `git pull`. The menu bar said "connected"; in reality the machine had lost the internet completely.

No Little Snitch permission dialog ever appeared to click Allow on — because the main UI app was already in the Trash. What kept blocking packets was the rest of it, running silently inside the operating system kernel.

## The symptoms: full Wi-Fi bars, dead internet

Quick signs to check against:

- The Wi-Fi icon in the menu bar still shows connected at full strength.
- The browser cannot load any page — not even local pages that usually open instantly.
- `ping` to the outside world is blocked or times out entirely.
- Other apps (Slack, updaters, `brew`) all report network errors.
- **But** no firewall popup ever asks for permission — because the app that asks is gone.

This is the most confusing kind of breakage: a network-layer tool removed halfway. It does not die; it flips into "block everything and ask nobody" mode.

## Anatomy of the root cause: why the Trash is not enough

On modern macOS, not every app is a simple `.app` bundle. Network-intercepting software (firewalls, VPNs, proxies, filters) ships in three layers:

1. **The UI app** — the thing you see, the thing you drag to the Trash.
2. **A Network / System Extension** — registered with the kernel, sitting on the path of every packet in and out. This is what decides allow versus block.
3. **LaunchDaemons / LaunchAgents** — background processes that auto-start with the system, named `at.obdev.littlesnitch.daemon` and `at.obdev.littlesnitch.agent`, living in `/Library/LaunchDaemons/` and `/Library/LaunchAgents/`.

Dragging the `.app` to the Trash removes layer 1 only. Layers 2 and 3 stay behind. Result: the filter is still enforcing rules, but the app that displayed the permission dialog is gone — so traffic is blocked forever with no path to "Allow".

## Trace it with Terminal: see what is still hanging around

Open Terminal and run two commands to expose the leftovers:

```bash
systemextensionsctl list
sfltool dumpbtm
```

- `systemextensionsctl list` lists every System/Network Extension still registered with the system. Little Snitch sitting there in `activated` state is your culprit.
- `sfltool dumpbtm` dumps the Background Task Management database — the list of auto-starting daemons and agents — so you can see whether `at.obdev.littlesnitch.*` is still allowed to run in the background.

Cross-check the leftover files:

```bash
ls -la /Library/LaunchDaemons/at.obdev.littlesnitch.*
ls -la /Library/LaunchAgents/at.obdev.littlesnitch.*
```

If the plists are still there, macOS will load those network-blocking processes again on the next boot.

## The rescue and full-cleanup procedure

### Step 1: Disable the Network Extension in System Settings

Go to **System Settings → General → Login Items & Extensions → Network Extensions**, find Little Snitch, and toggle it off. This stops the active filtering right now — do it first, everything else second.

### Step 2: Trace background processes and extensions

```bash
systemextensionsctl list
sfltool dumpbtm
```

Note exactly which `at.obdev.littlesnitch.*` entries are still active so Step 3 does not miss any.

### Step 3: Remove the daemon/agent files and reset the background-task list

```bash
sudo rm -f /Library/LaunchDaemons/at.obdev.littlesnitch.*
sudo rm -f /Library/LaunchAgents/at.obdev.littlesnitch.*
sudo sfltool resetbtm
```

What the three commands do:

- The two `rm -f` commands delete the daemon and agent plists, preventing macOS from loading the traffic-blocking processes again on the next boot.
- `sudo sfltool resetbtm` resets the whole Background Task Management database, clearing stale permission state still hanging in the system.

### Step 4: Restart your Mac

A **restart is mandatory**. The active extension and the processes holding connections were loaded into the kernel at boot — only after rebooting does macOS fully release the network filter and restore normal traffic. Without a restart, leftovers still resident in memory can keep blocking.

After the reboot, verify:

```bash
ping -c 4 8.8.8.8
```

Replies mean the network is back.

## Takeaways for Mac users

- **Never drag system software to the Trash.** Firewalls, VPNs, proxies, network filters — anything that touches the network layer — must be removed with the official uninstaller shipped inside the `.dmg`. The vendor wrote that uninstaller because they know exactly which extensions and daemons their app registers.
- **Guard your auto-start list.** Do not let your background tasks fill up with harmless-looking junk until one old daemon comes back and blocks your network. Check regularly with `sfltool dumpbtm` and audit `/Library/LaunchDaemons/` plus `~/Library/LaunchAgents/`.
- **Understand the three layers of a macOS app.** UI, Extension, and Daemon are separate things. Deleting the UI is not deleting the system — that is exactly what goes wrong with every drag-and-drop uninstall of a network tool.
- **When the internet dies but Wi-Fi shows full bars, suspect the filter before the router.** One `systemextensionsctl list` is enough to name the culprit in 10 seconds.

Normal traffic returned about 10 minutes after cleanup — from toggling the extension off to the first successful `ping`. This is a lesson you remember for a long time, because the price was half a day offline exactly when I needed it most.

Explore more tools, macOS tricks, and engineering write-ups at [shday.app](https://shday.app/) and [shday.app/blog](https://shday.app/blog/).
