import { useEffect, useState } from 'react';
import { DEVICE_IP_FALLBACK, getLastKnownDeviceIp, resolveDeviceIp } from '../lib/deviceIp';

/**
 * Returns the device/caller IP for print/export footers.
 * First paint uses the last-known cached IP (or `N/A`) so the footer slot
 * already has stable single-line content; resolution then refreshes it in
 * the background without ever blocking print/export.
 */
export function useDeviceIp(): string {
  const [deviceIp, setDeviceIp] = useState<string>(() => getLastKnownDeviceIp() ?? DEVICE_IP_FALLBACK);

  useEffect(() => {
    let alive = true;
    void resolveDeviceIp().then((ip) => {
      if (alive) setDeviceIp(ip);
    });
    return () => {
      alive = false;
    };
  }, []);

  return deviceIp;
}
