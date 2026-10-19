// Storage API helpers for OpenView storage rollback and API tests.
//
// Hosted Supabase forbids direct DELETE on storage tables; objects and
// buckets are removed only through the Storage API, which also deletes the
// stored bytes. These helpers call that API with a server key. They never log
// or return the key, and errors carry only the HTTP status and the API message.
//
// CLI (back up the bucket first; this permanently deletes every object):
//   node --env-file=.env.local scripts/supabase/storage-cleanup.mjs \
//     --bucket tenant-media --confirm tenant-media [--delete-bucket]
// Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from the environment.

import { pathToFileURL } from "node:url";

const LIST_PAGE = 1000;
const DELETE_BATCH = 500;

export function storageApi({ url, key, allowRemote = false }) {
  if (!url || !key) throw new Error("A Supabase project URL and server key are required.");
  const base = new URL(url);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
  if (!local && base.protocol !== "https:") throw new Error("Remote Storage API calls require https.");
  if (!local && !allowRemote) throw new Error("Refusing a remote Storage API without an explicit opt-in.");
  const root = new URL("/storage/v1/", base);
  const headers = { apikey: key, authorization: `Bearer ${key}` };

  async function call(method, path, { json, body, contentType } = {}) {
    const response = await fetch(new URL(path, root), {
      method,
      headers: {
        ...headers,
        ...(json !== undefined ? { "content-type": "application/json" } : {}),
        ...(contentType ? { "content-type": contentType, "x-upsert": "false" } : {}),
      },
      body: json !== undefined ? JSON.stringify(json) : body,
    });
    const text = await response.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    if (!response.ok) {
      const message = parsed?.message ?? parsed?.error ?? response.statusText;
      const error = new Error(`Storage API ${method} ${path.split("/")[0]} failed: ${response.status} ${message}`);
      error.status = response.status;
      error.apiMessage = String(message);
      throw error;
    }
    return parsed;
  }

  const objectPath = (bucket, name) =>
    `object/${encodeURIComponent(bucket)}/${name.split("/").map(encodeURIComponent).join("/")}`;

  return {
    getBucket: (bucket) => call("GET", `bucket/${encodeURIComponent(bucket)}`),
    createBucket: (bucket, options) =>
      call("POST", "bucket", {
        json: {
          id: bucket,
          name: bucket,
          public: options.public,
          file_size_limit: options.fileSizeLimit,
          allowed_mime_types: options.allowedMimeTypes,
        },
      }),
    deleteBucket: (bucket) => call("DELETE", `bucket/${encodeURIComponent(bucket)}`),
    upload: (bucket, name, bytes, contentType) =>
      call("POST", objectPath(bucket, name), { body: bytes, contentType }),
    removeObjects: (bucket, names) =>
      call("DELETE", `object/${encodeURIComponent(bucket)}`, { json: { prefixes: names } }),
    async listAll(bucket) {
      const names = [];
      const pending = [""];
      while (pending.length) {
        const prefix = pending.pop();
        for (let offset = 0; ; offset += LIST_PAGE) {
          const page = await call("POST", `object/list/${encodeURIComponent(bucket)}`, {
            json: { prefix, limit: LIST_PAGE, offset, sortBy: { column: "name", order: "asc" } },
          });
          for (const entry of page ?? []) {
            // Folder placeholders have no id; descend into them.
            if (entry.id === null) pending.push(`${prefix}${entry.name}/`);
            else names.push(`${prefix}${entry.name}`);
          }
          if ((page ?? []).length < LIST_PAGE) break;
        }
      }
      return names.sort();
    },
  };
}

// Deletes every object through the API, then confirms the bucket lists empty.
export async function emptyBucket(api, bucket) {
  const names = await api.listAll(bucket);
  for (let i = 0; i < names.length; i += DELETE_BATCH)
    await api.removeObjects(bucket, names.slice(i, i + DELETE_BATCH));
  const left = await api.listAll(bucket);
  if (left.length) throw new Error(`Bucket ${bucket} still lists ${left.length} object(s) after cleanup.`);
  return names.length;
}

async function main(argv) {
  const arg = (flag) => {
    const i = argv.indexOf(flag);
    return i === -1 ? undefined : argv[i + 1];
  };
  const bucket = arg("--bucket");
  if (!bucket || arg("--confirm") !== bucket)
    throw new Error("Pass --bucket <id> and repeat it with --confirm <id>. Back up the bucket first.");
  const api = storageApi({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    key: process.env.SUPABASE_SECRET_KEY,
    allowRemote: true,
  });
  const removed = await emptyBucket(api, bucket);
  console.info(`Removed ${removed} object(s) from ${bucket} through the Storage API.`);
  if (argv.includes("--delete-bucket")) {
    await api.deleteBucket(bucket);
    console.info(`Deleted bucket ${bucket} through the Storage API.`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
