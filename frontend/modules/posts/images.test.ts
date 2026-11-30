import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  allowed: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  sign: vi.fn(),
  insert: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/modules/auth", () => ({ requireUser: async () => ({ id: userId }) }));
vi.mock("@/modules/logging", () => ({ log: { error: mocks.error, warn: mocks.warn } }));
vi.mock("@/modules/moderation", () => ({ checkContentRestrictions: mocks.allowed }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    storage: { from: () => ({ upload: mocks.upload, remove: mocks.remove, createSignedUrls: mocks.sign }) },
    // insert(row).select("id").single()
    from: () => ({ insert: (row: unknown) => ({ select: () => ({ single: () => mocks.insert(row) }) }) }),
  }),
}));

import { createClient } from "@/lib/supabase/server";
import { createPost } from "./actions";
import { sniffPostImageType } from "./image-rules";
import { readPostImage, signPostImages } from "./images";

const userId = "00000000-0000-4000-8000-000000000001";
const postId = "00000000-0000-4000-8000-0000000000a1";
const post = { title: "Lost umbrella", body: "Found near Jafet", category: "General" };

const jpeg = (size = 64) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(size - 4).fill(0)]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
const blob = (bytes: Uint8Array) => new Blob([bytes as BlobPart]);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.allowed.mockResolvedValue({ allowed: true });
  mocks.upload.mockResolvedValue({ data: {}, error: null });
  mocks.remove.mockResolvedValue({ data: [], error: null });
  mocks.insert.mockResolvedValue({ data: { id: postId }, error: null });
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

  it("takes an image of at most 2 MB, whatever its name or declared type says", async () => {
    expect(await readPostImage(blob(jpeg()))).toMatchObject({ type: "image/jpeg" });
    expect(await readPostImage(new File([new TextEncoder().encode("<script>")], "photo.jpg", { type: "image/jpeg" }))).toEqual({
      error: "Choose a JPEG, PNG or WebP image.",
    });
    expect(await readPostImage(blob(jpeg(2 * 1024 * 1024 + 1)))).toEqual({ error: "The image is too large. Choose one under 2 MB." });
    expect(await readPostImage(new Blob([]))).toEqual({ error: "Choose an image file." });
    expect(await readPostImage("not a file")).toEqual({ error: "Choose an image file." });
  });
});

describe("createPost with an image", () => {
  it("uploads the image to the author's folder and attaches it with its description", async () => {
    expect(await createPost({ ...post, imageAlt: "  A blue umbrella " }, blob(jpeg()))).toEqual({ postId });

    const [path, bytes, options] = mocks.upload.mock.calls[0];
    expect(path).toMatch(new RegExp(`^${userId}/[0-9a-f-]{36}\\.jpg$`));
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(options).toEqual({ contentType: "image/jpeg", upsert: false });
    expect(mocks.insert).toHaveBeenCalledWith({ author_id: userId, ...post, image_path: path, image_alt: "A blue umbrella" });
  });

  it("creates a post without an image as before, and drops a description with no image", async () => {
    expect(await createPost({ ...post, imageAlt: "Nothing to describe" })).toEqual({ postId });
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.insert).toHaveBeenCalledWith({ author_id: userId, ...post });
  });

  it("refuses a file that isn't an image, or a long description, before uploading anything", async () => {
    expect(await createPost(post, blob(new TextEncoder().encode("%PDF-1.7")))).toEqual({
      fieldErrors: { image: "Choose a JPEG, PNG or WebP image." },
    });
    expect(await createPost({ ...post, imageAlt: "x".repeat(201) }, blob(jpeg()))).toEqual({
      fieldErrors: { imageAlt: "Keep the image description under 200 characters." },
    });
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("uploads nothing when the post itself is refused (rate limit, blocked words)", async () => {
    mocks.allowed.mockResolvedValue({ allowed: false, message: "Slow down." });
    expect(await createPost(post, blob(jpeg()))).toEqual({ error: "Slow down." });
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("creates no post when the upload fails", async () => {
    mocks.upload.mockResolvedValue({ data: null, error: { message: "new row violates row-level security policy" } });
    expect(await createPost(post, blob(jpeg()))).toEqual({ error: "Unable to upload the image. Please try again." });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("removes the uploaded image when the post can't be created", async () => {
    mocks.insert.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await createPost(post, blob(jpeg()))).toEqual({ error: "Unable to create post. Please try again." });
    expect(mocks.remove).toHaveBeenCalledWith([mocks.upload.mock.calls[0][0]]);
  });
});

describe("signPostImages", () => {
  it("signs each image once, as the student, and leaves out any it may not see", async () => {
    mocks.sign.mockResolvedValue({
      data: [
        { path: "a/1.jpg", signedUrl: "https://storage.test/a/1.jpg?token=t" },
        { path: "b/2.jpg", signedUrl: null, error: "Either the object does not exist or you do not have access to it" },
      ],
      error: null,
    });
    const links = await signPostImages(await createClient(), ["a/1.jpg", null, "b/2.jpg", "a/1.jpg", undefined]);
    expect(mocks.sign).toHaveBeenCalledExactlyOnceWith(["a/1.jpg", "b/2.jpg"], 3600);
    expect([...links]).toEqual([["a/1.jpg", "https://storage.test/a/1.jpg?token=t"]]);
  });

  it("asks nothing when there are no images, and shows none when signing fails", async () => {
    expect((await signPostImages(await createClient(), [null, null])).size).toBe(0);
    expect(mocks.sign).not.toHaveBeenCalled();

    mocks.sign.mockResolvedValue({ data: null, error: { message: "unavailable" } });
    expect((await signPostImages(await createClient(), ["a/1.jpg"])).size).toBe(0);
    expect(mocks.warn).toHaveBeenCalledWith("posts.image.sign_failure", { count: 1, message: "unavailable" });
  });
});
