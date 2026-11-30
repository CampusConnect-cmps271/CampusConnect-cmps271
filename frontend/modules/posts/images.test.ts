import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  allowed: vi.fn(),
  list: vi.fn(),
  upload: vi.fn(),
  adminRemove: vi.fn(),
  studentRemove: vi.fn(),
  sign: vi.fn(),
  insert: vi.fn(),
  rpc: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/modules/auth", () => ({ requireUser: async () => ({ id: userId }) }));
vi.mock("@/modules/logging", () => ({ log: { error: mocks.error, warn: mocks.warn } }));
vi.mock("@/modules/moderation", () => ({ checkContentRestrictions: mocks.allowed }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ storage: { from: () => ({ list: mocks.list, upload: mocks.upload, remove: mocks.adminRemove }) } }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    storage: { from: () => ({ remove: mocks.studentRemove, createSignedUrls: mocks.sign }) },
    rpc: mocks.rpc,
    // insert(row).select("id").single()
    from: () => ({ insert: (row: unknown) => ({ select: () => ({ single: () => mocks.insert(row) }) }) }),
  }),
}));

import { createPost } from "./actions";
import { isOwnPostImage, sniffPostImageType } from "./image-rules";
import { readPostImageFile, signPostImages, storePostImage } from "./images";
import { discardPostImage, uploadPostImage } from "./upload-actions";

const userId = "00000000-0000-4000-8000-000000000001";
const otherId = "00000000-0000-4000-8000-000000000002";
const postId = "00000000-0000-4000-8000-0000000000a1";
const post = { title: "Lost umbrella", body: "Found near Jafet", category: "General" };

const jpeg = (size = 64) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(size - 4).fill(0)]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
const blob = (bytes: Uint8Array) => new Blob([bytes as BlobPart]);
const file = { bytes: jpeg(), type: "image/jpeg" as const };

let imageCount = 0;
/** A stored image pair in a student's folder, as storePostImage names them. */
function stored(owner = userId) {
  const id = `00000000-0000-4000-a000-${String(++imageCount).padStart(12, "0")}`;
  return { path: `${owner}/${id}.jpg`, thumbPath: `${owner}/${id}.thumb.jpg` };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.allowed.mockResolvedValue({ allowed: true });
  mocks.list.mockResolvedValue({ data: [], error: null });
  mocks.upload.mockResolvedValue({ data: {}, error: null });
  mocks.adminRemove.mockResolvedValue({ data: [], error: null });
  mocks.studentRemove.mockResolvedValue({ data: [], error: null });
  mocks.insert.mockResolvedValue({ data: { id: postId }, error: null });
  mocks.rpc.mockResolvedValue({ data: postId, error: null });
});

describe("post image checks", () => {
  it("tells JPEG, PNG and WebP apart by their bytes, and nothing else passes", () => {
    expect(sniffPostImageType(jpeg())).toBe("image/jpeg");
    expect(sniffPostImageType(png)).toBe("image/png");
    expect(sniffPostImageType(webp)).toBe("image/webp");
    expect(sniffPostImageType(new TextEncoder().encode("GIF89a......"))).toBeNull();
    expect(sniffPostImageType(new TextEncoder().encode("<svg xmlns="))).toBeNull();
    expect(sniffPostImageType(new Uint8Array())).toBeNull();
  });

  it("takes an image up to the given size, whatever its name or declared type says", async () => {
    expect(await readPostImageFile(blob(jpeg()), 1024)).toMatchObject({ type: "image/jpeg" });
    expect(await readPostImageFile(new File([new TextEncoder().encode("<script>")], "photo.jpg", { type: "image/jpeg" }), 1024)).toEqual({
      error: "Choose a JPEG, PNG or WebP image.",
    });
    expect(await readPostImageFile(blob(jpeg(1025)), 1024)).toEqual({ error: "The image is too large." });
    expect(await readPostImageFile(new Blob([]), 1024)).toEqual({ error: "Choose an image file." });
    expect(await readPostImageFile("not a file", 1024)).toEqual({ error: "Choose an image file." });
  });

  it("recognises only an image and thumbnail pair from the student's own folder", () => {
    const own = stored();
    expect(isOwnPostImage(userId, own.path, own.thumbPath)).toBe(true);
    const other = stored(otherId);
    expect(isOwnPostImage(userId, other.path, other.thumbPath)).toBe(false);
    expect(isOwnPostImage(userId, own.path, stored().thumbPath)).toBe(false);
    expect(isOwnPostImage(userId, `${userId}/../${otherId}/x.jpg`, own.thumbPath)).toBe(false);
  });
});

describe("storing an image", () => {
  it("stores the image and its thumbnail in the student's folder, for browsers to keep", async () => {
    const result = await storePostImage(userId, file, file);
    expect(result).toEqual({ path: expect.stringMatching(new RegExp(`^${userId}/[0-9a-f-]{36}\\.jpg$`)), thumbPath: expect.any(String) });
    const { path, thumbPath } = result as { path: string; thumbPath: string };
    expect(thumbPath).toBe(path.replace(/\.jpg$/, ".thumb.jpg"));
    expect(mocks.upload).toHaveBeenCalledWith(path, file.bytes, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
    expect(mocks.upload).toHaveBeenCalledTimes(2);
  });

  it("refuses more than 60 images in an hour, without uploading", async () => {
    const recent = new Date().toISOString();
    mocks.list.mockResolvedValue({ data: Array.from({ length: 120 }, () => ({ created_at: recent })), error: null });
    expect(await storePostImage(userId, file, file)).toEqual({ error: "You've added a lot of images in the last hour. Try again later." });
    expect(mocks.upload).not.toHaveBeenCalled();

    const old = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    mocks.list.mockResolvedValue({ data: Array.from({ length: 120 }, () => ({ created_at: old })), error: null });
    expect(await storePostImage(userId, file, file)).toHaveProperty("path");
  });

  it("keeps neither file when one of the two fails", async () => {
    mocks.upload.mockResolvedValueOnce({ data: {}, error: null }).mockResolvedValueOnce({ data: null, error: { message: "Payload too large" } });
    expect(await storePostImage(userId, file, file)).toEqual({ error: "Unable to add the image. Please try again." });
    expect(mocks.adminRemove).toHaveBeenCalledWith([expect.stringMatching(/\.jpg$/), expect.stringMatching(/\.thumb\.jpg$/)]);
  });

  it("checks both files the browser sends before storing anything", async () => {
    const form = new FormData();
    form.append("image", blob(new TextEncoder().encode("%PDF-1.7")));
    form.append("thumbnail", blob(jpeg()));
    expect(await uploadPostImage(form)).toEqual({ error: "Choose a JPEG, PNG or WebP image." });

    const tooBigThumbnail = new FormData();
    tooBigThumbnail.append("image", blob(jpeg()));
    tooBigThumbnail.append("thumbnail", blob(jpeg(300 * 1024 + 1)));
    expect(await uploadPostImage(tooBigThumbnail)).toEqual({ error: "Choose a JPEG, PNG or WebP image." });
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("removes only the student's own images when they take one off before posting", async () => {
    const own = stored();
    await discardPostImage(own);
    expect(mocks.studentRemove).toHaveBeenCalledExactlyOnceWith([own.path, own.thumbPath]);

    await discardPostImage(stored(otherId));
    expect(mocks.studentRemove).toHaveBeenCalledTimes(1);
  });
});

describe("createPost with images", () => {
  it("creates a post without images exactly as before", async () => {
    expect(await createPost(post)).toEqual({ postId });
    expect(mocks.insert).toHaveBeenCalledWith({ author_id: userId, ...post });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("creates the post and its images, in order, in one request", async () => {
    const images = [stored(), stored(), stored()];
    expect(await createPost({ ...post, images })).toEqual({ postId });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("create_post_with_images", {
      p_title: post.title,
      p_body: post.body,
      p_category: post.category,
      p_paths: images.map((image) => image.path),
      p_thumb_paths: images.map((image) => image.thumbPath),
    });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("refuses another student's images or more than 10, before asking the database", async () => {
    expect(await createPost({ ...post, images: [stored(otherId)] })).toEqual({ fieldErrors: { images: "Add the images again, then publish." } });
    expect(await createPost({ ...post, images: Array.from({ length: 11 }, () => stored()) })).toEqual({
      fieldErrors: { images: "A post can have up to 10 images." },
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("posts nothing when the post itself is refused (rate limit, blocked words)", async () => {
    mocks.allowed.mockResolvedValue({ allowed: false, message: "Slow down." });
    expect(await createPost({ ...post, images: [stored()] })).toEqual({ error: "Slow down." });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("says plainly when the database refuses it", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await createPost({ ...post, images: [stored()] })).toEqual({ error: "Unable to create post. Please try again." });
  });
});

describe("signPostImages", () => {
  it("signs each image once, as the student, and leaves out any they may not see", async () => {
    const [a, b] = [stored().path, stored().path];
    mocks.sign.mockResolvedValue({
      data: [
        { path: a, signedUrl: `https://storage.test/${a}?token=t` },
        { path: b, signedUrl: null, error: "Either the object does not exist or you do not have access to it" },
      ],
      error: null,
    });
    const links = await signPostImages([a, null, b, a, undefined]);
    expect(mocks.sign).toHaveBeenCalledExactlyOnceWith([a, b], 3600);
    expect([...links]).toEqual([[a, `https://storage.test/${a}?token=t`]]);
  });

  it("hands out the same link again for a while, so browsers can keep the image", async () => {
    const path = stored().path;
    mocks.sign.mockResolvedValue({ data: [{ path, signedUrl: `https://storage.test/${path}?token=first` }], error: null });
    await signPostImages([path]);
    const again = await signPostImages([path]);
    expect(again.get(path)).toBe(`https://storage.test/${path}?token=first`);
    expect(mocks.sign).toHaveBeenCalledTimes(1);
  });

  it("asks nothing when there are no images, and shows none when signing fails", async () => {
    expect((await signPostImages([null, null])).size).toBe(0);
    expect(mocks.sign).not.toHaveBeenCalled();

    mocks.sign.mockResolvedValue({ data: null, error: { message: "unavailable" } });
    expect((await signPostImages([stored().path])).size).toBe(0);
    expect(mocks.warn).toHaveBeenCalledWith("posts.image.sign_failure", { count: 1, message: "unavailable" });
  });
});
