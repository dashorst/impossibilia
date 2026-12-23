#!/bin/bash
# hidden.sh <command…> : runs a command on an invisible Wayland screen with the real graphics card
exec dbus-run-session -- mutter --headless --wayland --no-x11 --virtual-monitor 1920x1080 --wayland-display wl-impossibilia -- env WAYLAND_DISPLAY=wl-impossibilia MOZ_ENABLE_WAYLAND=1 GDK_BACKEND=wayland "$@"
