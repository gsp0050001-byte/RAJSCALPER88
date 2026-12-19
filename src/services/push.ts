import * as Notifications from "expo-notifications";

import * as Secure from "expo-secure-store";
import { db, result } from "./db";
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});
async function prepareChannel() {
  await Notifications.setNotificationChannelAsync("updates", {
    name: "Updates",
    importance: Notifications.AndroidImportance.HIGH,
  });
}
export async function requestAlerts() {
  await prepareChannel();
  return (await Notifications.requestPermissionsAsync()).granted;
}
export async function registrationStatus() {
  const permission = await Notifications.getPermissionsAsync();
  const token = await Secure.getItemAsync("push-device");
  const registered = token
    ? await result(db.rpc("device_registered", { device: token }))
    : false;
  return { registered, allowed: permission.granted };
}
export async function register(enable: boolean, ask = true) {
  if (!enable) {
    const old = await Secure.getItemAsync("push-device");
    if (old && !old.includes("["))
      await result(db.rpc("register_device", { device: old, remove: true }));
    await Secure.deleteItemAsync("push-device");
    return;
  }
  await prepareChannel();
  if (!ask && !(await Notifications.getPermissionsAsync()).granted) return;
  if (ask && !(await Notifications.requestPermissionsAsync()).granted)
    throw Error("Notification permission required");
  const device = (await Notifications.getDevicePushTokenAsync()).data;
  const old = await Secure.getItemAsync("push-device");
  if (old && !old.includes("[") && old !== device)
    await result(db.rpc("register_device", { device: old, remove: true }));
  await result(db.rpc("register_device", { device }));
  await Secure.setItemAsync("push-device", device);
}

export function observeNotifications(
  uid: string,
  open: (postId?: string, notificationId?: string) => void,
) {
  let active = true;
  async function sync(ask: boolean) {
    const { data } = await db
      .from("profiles")
      .select("alerts")
      .eq("id", uid)
      .single();
    if (!active || !data?.alerts) return;
    await register(true, ask);
  }
  const refresh = () => void sync(false).catch(() => {});
  const handled = new Set<string>();
  const respond = (r: Notifications.NotificationResponse | null) => {
    if (!active || !r) return;
    const request = r.notification.request;
    const key = request.identifier;
    if (key && handled.has(key)) return;
    const trigger = request.trigger;
    const native =
      trigger && "remoteMessage" in trigger
        ? trigger.remoteMessage?.data
        : undefined;
    let payload = request.content.data;
    const body = payload?.body ?? native?.body;
    if (typeof body === "string") {
      try {
        payload = { ...JSON.parse(body), ...payload };
      } catch {
        /* plain notification text */
      }
    }
    if ((payload?.screen ?? native?.screen) !== "inbox") return;
    const id = payload?.postId ?? native?.postId;
    if (key) handled.add(key);
    const alertId = payload?.notificationId ?? native?.notificationId;
    open(
      typeof id === "string" && id ? id : undefined,
      typeof alertId === "string" && alertId ? alertId : undefined,
    );
    void Notifications.clearLastNotificationResponseAsync().catch(() => {});
  };
  const received =
    Notifications.addNotificationResponseReceivedListener(respond);
  const updated = Notifications.addPushTokenListener(refresh);
  void Notifications.getLastNotificationResponseAsync()
    .then(respond)
    .catch(() => {});
  void sync(Secure.getItem("setup-complete") !== "yes").catch(() => {});
  return () => {
    active = false;
    updated.remove();
    received.remove();
  };
}
