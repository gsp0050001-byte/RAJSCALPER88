import "../../global.css";
import { DialogHost, usePalette } from "../components/ui";
import { Stack } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, gcTime: 0 } },
});
export default function Layout() {
  const c = usePalette();
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={client}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: c.bg },
          }}
        />
        <DialogHost />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
