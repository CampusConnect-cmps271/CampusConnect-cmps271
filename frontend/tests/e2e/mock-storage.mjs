import { randomBytes, randomUUID } from "node:crypto";

// Test-only stand-in for Supabase Storage's private "post-images" bucket
// (20261130140000_post_images.sql): uploading, signed links, opening a signed
// link and removing. It mirrors the bucket's limits and its RLS: a student
// writes and removes only in their own folder, and reads their own uploads or
// the image of a published post. It never talks to a real project.
const BUCKET = "post-images";
const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** name -> { bytes, contentType, owner } */
const objects = new Map();
/** token -> name, for signed links */
const tokens = new Map();

const folderOf = (name) => name.split("/")[0];

function sendJson(response, status, body) {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json");
  response.end(JSON.stringify(body));
  return true;
}

// Storage answers a refused request with 400 and its own status code inside.
const refuse = (response, statusCode, message) => sendJson(response, 400, { statusCode, error: message, message });

async function readBytes(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

/**
 * Returns true when the request was handled here. `publishedImage(name)` says
 * whether a published post uses that image (the posts live in mock-community).
 */
export async function handleStorage(request, response, url, claims, publishedImage) {
  const path = decodeURIComponent(url.pathname);
  // What the bucket holds, for tests to check what was kept or removed.
  if (path === "/test/storage/objects") return sendJson(response, 200, [...objects.keys()]);
  if (!path.startsWith("/storage/v1/")) return false;
  const caller = claims.sub ?? null;
  const readable = (name) => objects.has(name) && caller && (folderOf(name) === caller || publishedImage(name));

  // A signed link, opened by the browser without signing in.
  const signed = path.match(new RegExp(`^/storage/v1/object/sign/${BUCKET}/(.+)$`));
  if (signed && request.method === "GET") {
    const name = tokens.get(url.searchParams.get("token") ?? "");
    const object = name === signed[1] ? objects.get(name) : undefined;
    if (!object) return refuse(response, "400", "InvalidSignature");
    response.statusCode = 200;
    response.setHeader("Content-Type", object.contentType);
    response.end(object.bytes);
    return true;
  }

  const sign = (name) => {
    if (!readable(name)) return { path: name, signedURL: null, error: "Either the object does not exist or you do not have access to it" };
    const token = randomBytes(12).toString("hex");
    tokens.set(token, name);
    return { path: name, signedURL: `/object/sign/${BUCKET}/${name}?token=${token}`, error: null };
  };

  if (path === `/storage/v1/object/sign/${BUCKET}` && request.method === "POST") {
    const { paths = [] } = JSON.parse((await readBytes(request)).toString() || "{}");
    return sendJson(response, 200, paths.map(sign));
  }
  if (signed && request.method === "POST") {
    await readBytes(request);
    const result = sign(signed[1]);
    return result.signedURL ? sendJson(response, 200, { signedURL: result.signedURL }) : refuse(response, "404", "not_found");
  }

  const upload = path.match(new RegExp(`^/storage/v1/object/${BUCKET}/(.+)$`));
  if (upload && request.method === "POST") {
    const name = upload[1];
    const bytes = await readBytes(request);
    const contentType = String(request.headers["content-type"] ?? "").split(";")[0];
    if (!caller || folderOf(name) !== caller) return refuse(response, "403", "new row violates row-level security policy");
    if (!TYPES.has(contentType)) return refuse(response, "415", "invalid_mime_type");
    if (bytes.length > MAX_BYTES) return refuse(response, "413", "Payload too large");
    if (objects.has(name)) return refuse(response, "409", "Duplicate");
    objects.set(name, { bytes, contentType, owner: caller });
    return sendJson(response, 200, { Key: `${BUCKET}/${name}`, Id: randomUUID() });
  }

  if (path === `/storage/v1/object/${BUCKET}` && request.method === "DELETE") {
    const { prefixes = [] } = JSON.parse((await readBytes(request)).toString() || "{}");
    const removed = prefixes.filter((name) => caller && folderOf(name) === caller && objects.delete(name));
    return sendJson(response, 200, removed.map((name) => ({ name, bucket_id: BUCKET })));
  }

  return refuse(response, "404", "not_found");
}
