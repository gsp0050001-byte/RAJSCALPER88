import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import * as Secure from "expo-secure-store";
import { db, result } from "./db";
export async function register(enable: boolean) {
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
  if (!(await Notifications.requestPermissionsAsync()).granted)
    throw Error("Notification permission required");
  const device = (await Notifications.getExpoPushTokenAsync({ projectId }))
    .data;
  await result(db.rpc("register_device", { device }));
  await Secure.setItemAsync("push-device", device);
}
