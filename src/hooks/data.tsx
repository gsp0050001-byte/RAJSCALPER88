import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { db, result } from "../services/db";
import { Field, B, T } from "../components/ui";
export function useRows(
  table: string,
  select = "*",
  filters?: Record<string, string | null>,
) {
  const cache = useQueryClient();
  const paged = ["posts", "search_members", "payment_requests"].includes(table);
  const q = useInfiniteQuery({
    queryKey: [table, select, filters],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const rpc = ["list_groups", "dashboard", "search_members"].includes(
        table,
      );
      let request = rpc
        ? db.rpc(table, filters)
        : db.from(table).select(select);
      if (table === "posts")
        request = request
          .eq("deleted", false)
          .order("pinned", { ascending: false });
      if (!rpc)
        request = request.order("created_at", { ascending: false }).order("id");
      if (paged) request = request.range(pageParam, pageParam + 49);
      return (await result(request)) as any[];
    },
    getNextPageParam: (last, pages) =>
      paged && last.length === 50 ? pages.length * 50 : undefined,
    refetchInterval: 20000,
  });
  const rows: any[] = q.error ? [] : q.data?.pages.flat() || [];
  const more = q.hasNextPage ? (
    <B label="Load more" on={() => q.fetchNextPage()} />
  ) : null;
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
  return { rows, run, state, more };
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
