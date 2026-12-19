import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db, result } from "../services/db";

export type OpenedAlert = { id?: string; postId?: string };
export async function markOpened(uid: string, { id, postId }: OpenedAlert) {
  if (!id) {
    if (!postId) return;
    // Legacy pushes only identify the post. Never clear a thread of unrelated alerts.
    const matches = await result(
      db
        .from("notifications")
        .select("id")
        .eq("user_id", uid)
        .eq("post_id", postId)
        .limit(2),
    );
    if (matches.length !== 1) return;
    id = matches[0].id;
  }
  await result(
    db
      .from("notifications")
      .update({ seen: true })
      .eq("user_id", uid)
      .eq("id", id)
      .eq("seen", false),
  );
}

export function useNotificationReads(uid: string) {
  const cache = useQueryClient();
  const count = useQuery({
    queryKey: ["unread", uid],
    queryFn: async () => {
      const { count, error } = await db
        .from("notifications")
        .select("id", { head: true, count: "exact" })
        .eq("user_id", uid)
        .eq("seen", false);
      if (error) throw error;
      return count ?? 0;
    },
    refetchInterval: 30000,
  });
  const sync = () =>
    Promise.all(
      ["unread", "alerts"].map((k) =>
        cache.invalidateQueries({ queryKey: [k, uid] }),
      ),
    );
  const read = useMutation({
    mutationFn: (item: OpenedAlert) => markOpened(uid, item),
    retry: 3,
    onSuccess: sync,
  });
  return {
    unread: count.data,
    mark: read.mutate,
    sync,
    failed: read.isError,
    retry: () => {
      if (read.variables) read.mutate(read.variables);
    },
  };
}
