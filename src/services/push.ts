import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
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
export async function register(enable: boolean, ask = true) {
  if (!enable) {
    const old = await Secure.getItemAsync("push-device");
    if (old)
      await result(db.rpc("register_device", { device: old, remove: true }));
    await Secure.deleteItemAsync("push-device");
    return;
  }
  const projectId =
    Constants.easConfig?.projectId ||
    Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId)
    throw Error("Push requires EAS project and Android FCM configuration");
  await Notifications.setNotificationChannelAsync("updates", {
    name: "Updates",
    importance: Notifications.AndroidImportance.HIGH,
  });
  if (!ask && !(await Notifications.getPermissionsAsync()).granted) return;
  if (ask && !(await Notifications.requestPermissionsAsync()).granted)
    throw Error("Notification permission required");
  const device = (await Notifications.getExpoPushTokenAsync({ projectId }))
    .data;
  const old = await Secure.getItemAsync("push-device");
  if (old && old !== device)
    await result(db.rpc("register_device", { device: old, remove: true }));
  await result(db.rpc("register_device", { device }));
  await Secure.setItemAsync("push-device", device);
}

export function observeNotifications(uid: string, open: () => void) {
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
  const respond = (r: Notifications.NotificationResponse | null) => {
    if (
      !active ||
      !r ||
      r.notification.request.content.data?.screen !== "inbox"
    )
      return;
    open();
    void Notifications.clearLastNotificationResponseAsync().catch(() => {});
  };
  const received =
    Notifications.addNotificationResponseReceivedListener(respond);
  const updated = Notifications.addPushTokenListener(refresh);
  void Notifications.getLastNotificationResponseAsync()
    .then(respond)
    .catch(() => {});
  void sync(true).catch(() => {});
  return () => {
    active = false;
    updated.remove();
    received.remove();
  };
}
