import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  update: vi.fn(),
  revalidatePath: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/modules/auth", () => ({ requireUser: async () => ({ id: userId }) }));
vi.mock("@/modules/logging", () => ({ log: { error: mocks.error, info: mocks.info } }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({
      // select("id, author_id, status").eq("id").eq("status").maybeSingle()
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: mocks.lookup }) }) }),
      // update({ status }).eq("id").eq("author_id").eq("status")
      update: () => ({ eq: () => ({ eq: () => ({ eq: mocks.update }) }) }),
    }),
  }),
}));

import { deletePost } from "./delete-actions";

const userId = "00000000-0000-4000-8000-000000000001";
const postId = "00000000-0000-4000-8000-0000000000a1";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.lookup.mockResolvedValue({ data: { id: postId, author_id: userId, status: "published" }, error: null });
  mocks.update.mockResolvedValue({ error: null });
});

describe("deletePost", () => {
  it("deletes the author's own post and refreshes the lists it was in", async () => {
    expect(await deletePost(postId)).toEqual({ success: true });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/home");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/skillswap");
    expect(mocks.info).toHaveBeenCalledWith("posts.delete.success", { postId }, { userId });
  });

  it("says plainly that it failed, and keeps the database's message out of it", async () => {
    mocks.update.mockResolvedValue({ error: { code: "42501", message: "new row violates row-level security policy for table \"posts\"" } });

    expect(await deletePost(postId)).toEqual({ error: "We couldn't delete this post. Please try again." });
    expect(mocks.error).toHaveBeenCalledWith("posts.delete.failure", { postId, code: "42501" }, { userId });
  });

  it("says plainly when the post can't be read", async () => {
    mocks.lookup.mockResolvedValue({ data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } });

    expect(await deletePost(postId)).toEqual({ error: "We couldn't load this post. Please try again." });
    expect(mocks.error).toHaveBeenCalledWith("posts.delete.lookup_failure", { postId, code: "57014" }, { userId });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("still refuses someone else's post", async () => {
    mocks.lookup.mockResolvedValue({ data: { id: postId, author_id: "someone-else", status: "published" }, error: null });

    expect(await deletePost(postId)).toEqual({ error: "You cannot delete someone else's post." });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
