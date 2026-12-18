import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { db, result } from "../services/db";
import { Field, B, T } from "../components/ui";
export function useRows(table: string, select = "*") {
  const cache = useQueryClient();
  const q = useQuery({
    queryKey: [table, select],
    queryFn: async () =>
      result(
        ["list_groups", "dashboard", "admin_directory"].includes(table)
          ? db.rpc(table)
          : db
              .from(table)
              .select(select)
              .order("created_at", { ascending: false })
              .limit(500),
      ),
    refetchInterval: 20000,
  });
  const rows: any[] = q.error ? [] : q.data || [];
  const run = async (p: PromiseLike<any>) => {
    const data = await result(p);
    await cache.invalidateQueries();
    return data;
  };
  const state = q.error ? (
    <B label={"Retry " + table.replaceAll("_", " ")} on={() => q.refetch()} />
  ) : q.isLoading ? (
    <T>Loading…</T>
  ) : !rows.length ? (
    <T>No records yet</T>
  ) : null;
  return { rows, run, state };
}
export function useFields() {
  const [v, set] = useState<Record<string, string>>({});
  const field = (k: string, label = k, number = false) => (
    <Field
      key={k}
      label={label}
      number={number}
      value={v[k]}
      on={(x) => set((old) => ({ ...old, [k]: x }))}
    />
  );
  return { v, set, field };
}
export const cash = (n: number) =>
  "₹" + (n / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const confirmAction = (message: string, action: () => any) =>
  new Promise<void>((resolve, reject) => {
    require("react-native").Alert.alert("Please confirm", message, [
      { text: "Cancel", onPress: resolve },
      {
        text: "Confirm",
        onPress: () =>
          Promise.resolve()
            .then(action)
            .then(() => resolve(), reject),
      },
    ]);
  });
