import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

export interface MockTag {
  key: string;
  value: string;
}

export interface MockObject {
  body: Buffer;
  contentType: string;
  etag: string;
  lastModified: Date;
  tags: MockTag[];
}

interface MockMultipartUpload {
  bucket: string;
  key: string;
  contentType: string;
  parts: Map<number, { etag: string; data: Buffer }>;
}

export interface MockS3Handle {
  port: number;
  endpoint: string;
  buckets: Map<string, Map<string, MockObject>>;
  putObject: (bucket: string, key: string, body: Buffer | string, contentType?: string) => void;
  close: () => Promise<void>;
}

export async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close(() => reject(new Error('Failed to obtain free TCP port')));
        return;
      }
      const { port } = addr;
      server.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

export function createTestPngBytes(color = '0x3b82f6'): Buffer {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3nav-png-'));
  try {
    const outPath = path.join(dir, 'sample.png');
    execFileSync(
      'ffmpeg',
      ['-y', '-f', 'lavfi', '-i', `color=c=${color}:s=320x240:d=1`, '-frames:v', '1', outPath],
      { stdio: 'ignore' },
    );
    return fs.readFileSync(outPath);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export function createExifJpegBytes(): Buffer {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3nav-jpg-'));
  try {
    const outPath = path.join(dir, 'portrait.jpg');
    execFileSync(
      'ffmpeg',
      ['-y', '-f', 'lavfi', '-i', 'color=c=0x10b981:s=320x240:d=1', '-frames:v', '1', outPath],
      { stdio: 'ignore' },
    );
    const baseJpg = fs.readFileSync(outPath);
    if (baseJpg.length < 2 || baseJpg[0] !== 0xff || baseJpg[1] !== 0xd8) {
      throw new Error('ffmpeg did not produce a valid JPEG SOI header');
    }

    const make = Buffer.from('Sony\0', 'ascii');
    const model = Buffer.from('A7IV\0', 'ascii');

    const ifd0Offset = 8;
    const entryCount = 3;
    const ifd0Size = 2 + entryCount * 12 + 4;
    const heapStart = ifd0Offset + ifd0Size;
    const tiff = Buffer.alloc(heapStart + make.length + model.length);

    // Little-endian TIFF header ("II", 42, IFD0 offset)
    tiff.write('II', 0, 'ascii');
    tiff.writeUInt16LE(42, 2);
    tiff.writeUInt32LE(ifd0Offset, 4);

    // IFD0 entry count
    tiff.writeUInt16LE(entryCount, ifd0Offset);

    let heapCursor = heapStart;
    // 0x010F Make (ASCII)
    const e0 = ifd0Offset + 2;
    tiff.writeUInt16LE(0x010f, e0);
    tiff.writeUInt16LE(2, e0 + 2);
    tiff.writeUInt32LE(make.length, e0 + 4);
    tiff.writeUInt32LE(heapCursor, e0 + 8);
    make.copy(tiff, heapCursor);
    heapCursor += make.length;

    // 0x0110 Model (ASCII)
    const e1 = ifd0Offset + 2 + 12;
    tiff.writeUInt16LE(0x0110, e1);
    tiff.writeUInt16LE(2, e1 + 2);
    tiff.writeUInt32LE(model.length, e1 + 4);
    tiff.writeUInt32LE(heapCursor, e1 + 8);
    model.copy(tiff, heapCursor);

    // 0x0112 Orientation = 6 (SHORT, count=1, inline)
    const e2 = ifd0Offset + 2 + 24;
    tiff.writeUInt16LE(0x0112, e2);
    tiff.writeUInt16LE(3, e2 + 2);
    tiff.writeUInt32LE(1, e2 + 4);
    tiff.writeUInt16LE(6, e2 + 8);
    tiff.writeUInt16LE(0, e2 + 10);

    // Next IFD offset = 0
    tiff.writeUInt32LE(0, ifd0Offset + 2 + entryCount * 12);

    const exifPrefix = Buffer.from('Exif\0\0', 'ascii');
    const app1Payload = Buffer.concat([exifPrefix, tiff]);
    const segHeader = Buffer.alloc(4);
    segHeader[0] = 0xff;
    segHeader[1] = 0xe1;
    segHeader.writeUInt16BE(app1Payload.length + 2, 2);

    return Buffer.concat([baseJpg.subarray(0, 2), segHeader, app1Payload, baseJpg.subarray(2)]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function xmlEscape(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function xmlUnescape(input: string): string {
  return input
    .replaceAll('&apos;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

function sendXml(res: http.ServerResponse, status: number, xml: string): void {
  const payload = Buffer.from(xml, 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/xml',
    'Content-Length': String(payload.length),
  });
  res.end(payload);
}

function sendS3Error(
  res: http.ServerResponse,
  status: number,
  code: string,
  message: string,
): void {
  sendXml(
    res,
    status,
    `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${xmlEscape(code)}</Code><Message>${xmlEscape(message)}</Message></Error>`,
  );
}

async function readBody(req: http.IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

function parseXmlTags(xml: string): MockTag[] {
  const tags: MockTag[] = [];
  const tagRegex = /<Tag>[\s\S]*?<Key>([\s\S]*?)<\/Key>[\s\S]*?<Value>([\s\S]*?)<\/Value>[\s\S]*?<\/Tag>/g;
  let match: RegExpExecArray | null = tagRegex.exec(xml);
  while (match) {
    tags.push({
      key: xmlUnescape(match[1].trim()),
      value: xmlUnescape(match[2].trim()),
    });
    match = tagRegex.exec(xml);
  }
  return tags;
}

function parseDeleteKeys(xml: string): string[] {
  const keys: string[] = [];
  const keyRegex = /<Key>([\s\S]*?)<\/Key>/g;
  let match: RegExpExecArray | null = keyRegex.exec(xml);
  while (match) {
    keys.push(xmlUnescape(match[1]));
    match = keyRegex.exec(xml);
  }
  return keys;
}

function parseByteRange(headerVal: string | undefined, total: number): [number, number] | null {
  if (!headerVal) return null;
  const trimmed = headerVal.trim();
  if (!trimmed.startsWith('bytes=')) return null;
  const spec = trimmed.slice('bytes='.length);
  const dashIdx = spec.indexOf('-');
  if (dashIdx < 0) return null;
  const startRaw = spec.slice(0, dashIdx).trim();
  const endRaw = spec.slice(dashIdx + 1).trim();
  if (total === 0) return null;

  if (startRaw === '') {
    const suffixLen = Number(endRaw);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) return null;
    const start = Math.max(0, total - suffixLen);
    return [start, total - 1];
  }

  const start = Number(startRaw);
  const end = endRaw === '' ? total - 1 : Math.min(total - 1, Number(endRaw));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= total) {
    return null;
  }
  return [start, end];
}

export async function startMockS3(): Promise<MockS3Handle> {
  const buckets = new Map<string, Map<string, MockObject>>();
  const multiparts = new Map<string, MockMultipartUpload>();
  let seq = 0;

  const nextEtag = (prefix: string) => {
    seq += 1;
    return `${prefix}-${seq}`;
  };

  const putObject = (
    bucket: string,
    key: string,
    body: Buffer | string,
    contentType = 'application/octet-stream',
  ) => {
    let bucketMap = buckets.get(bucket);
    if (!bucketMap) {
      bucketMap = new Map<string, MockObject>();
      buckets.set(bucket, bucketMap);
    }
    const buf = typeof body === 'string' ? Buffer.from(body) : body;
    bucketMap.set(key, {
      body: buf,
      contentType,
      etag: nextEtag('seed'),
      lastModified: new Date(),
      tags: [],
    });
  };

  const server = http.createServer(async (req, res) => {
    try {
      const method = (req.method ?? 'GET').toUpperCase();
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const query = url.searchParams;
      const body = await readBody(req);

      if (url.pathname === '/' && method === 'GET') {
        const items = [...buckets.keys()]
          .sort()
          .map(
            (name) =>
              `<Bucket><Name>${xmlEscape(name)}</Name><CreationDate>2025-01-01T00:00:00.000Z</CreationDate></Bucket>`,
          )
          .join('');
        sendXml(
          res,
          200,
          `<?xml version="1.0" encoding="UTF-8"?><ListAllMyBucketsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Owner><ID>e2e-owner</ID><DisplayName>e2e</DisplayName></Owner><Buckets>${items}</Buckets></ListAllMyBucketsResult>`,
        );
        return;
      }

      const trimmedPath = url.pathname.replace(/^\/+/, '');
      const slashIdx = trimmedPath.indexOf('/');
      const bucketName = decodeURIComponent(slashIdx < 0 ? trimmedPath : trimmedPath.slice(0, slashIdx));
      const objectKey =
        slashIdx < 0 || slashIdx === trimmedPath.length - 1
          ? undefined
          : decodeURIComponent(trimmedPath.slice(slashIdx + 1));

      if (!bucketName) {
        sendS3Error(res, 404, 'NoSuchBucket', 'Missing bucket');
        return;
      }

      if (objectKey === undefined && method === 'PUT') {
        if (!buckets.has(bucketName)) {
          buckets.set(bucketName, new Map());
        }
        res.writeHead(200);
        res.end();
        return;
      }

      const bucketMap = buckets.get(bucketName);
      if (!bucketMap) {
        sendS3Error(res, 404, 'NoSuchBucket', `Bucket ${bucketName} does not exist`);
        return;
      }

      // Object-level endpoints
      if (objectKey !== undefined) {
        if (query.has('tagging')) {
          const existing = bucketMap.get(objectKey);
          if (!existing) {
            sendS3Error(res, 404, 'NoSuchKey', 'Key does not exist');
            return;
          }
          if (method === 'GET') {
            const tagXml = existing.tags
              .map(
                (t) =>
                  `<Tag><Key>${xmlEscape(t.key)}</Key><Value>${xmlEscape(t.value)}</Value></Tag>`,
              )
              .join('');
            sendXml(
              res,
              200,
              `<?xml version="1.0" encoding="UTF-8"?><Tagging xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><TagSet>${tagXml}</TagSet></Tagging>`,
            );
            return;
          }
          if (method === 'PUT') {
            existing.tags = parseXmlTags(body.toString('utf8'));
            res.writeHead(200);
            res.end();
            return;
          }
        }

        if (query.has('acl') && method === 'GET') {
          sendS3Error(res, 501, 'NotImplemented', 'ACL unsupported');
          return;
        }

        if (query.has('uploads') && method === 'POST') {
          const uploadId = nextEtag('mpu');
          const contentTypeHeader = req.headers['content-type'];
          multiparts.set(uploadId, {
            bucket: bucketName,
            key: objectKey,
            contentType:
              typeof contentTypeHeader === 'string'
                ? contentTypeHeader
                : 'application/octet-stream',
            parts: new Map(),
          });
          sendXml(
            res,
            200,
            `<?xml version="1.0" encoding="UTF-8"?><InitiateMultipartUploadResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Bucket>${xmlEscape(bucketName)}</Bucket><Key>${xmlEscape(objectKey)}</Key><UploadId>${xmlEscape(uploadId)}</UploadId></InitiateMultipartUploadResult>`,
          );
          return;
        }

        const uploadId = query.get('uploadId');
        const partNumber = query.get('partNumber');
        if (uploadId && partNumber && method === 'PUT') {
          const mpu = multiparts.get(uploadId);
          if (!mpu) {
            sendS3Error(res, 404, 'NoSuchUpload', 'Multipart upload does not exist');
            return;
          }
          const etag = nextEtag('part');
          mpu.parts.set(Number(partNumber), { etag, data: body });
          res.writeHead(200, { ETag: `"${etag}"` });
          res.end();
          return;
        }

        if (uploadId && method === 'POST') {
          const mpu = multiparts.get(uploadId);
          if (!mpu) {
            sendS3Error(res, 404, 'NoSuchUpload', 'Multipart upload does not exist');
            return;
          }
          multiparts.delete(uploadId);
          const ordered = [...mpu.parts.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([, p]) => p.data);
          const combined = Buffer.concat(ordered);
          const etag = nextEtag('mpu-final');
          bucketMap.set(objectKey, {
            body: combined,
            contentType: mpu.contentType,
            etag,
            lastModified: new Date(),
            tags: [],
          });
          sendXml(
            res,
            200,
            `<?xml version="1.0" encoding="UTF-8"?><CompleteMultipartUploadResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Bucket>${xmlEscape(bucketName)}</Bucket><Key>${xmlEscape(objectKey)}</Key><ETag>"${xmlEscape(etag)}"</ETag></CompleteMultipartUploadResult>`,
          );
          return;
        }

        if (uploadId && method === 'DELETE') {
          multiparts.delete(uploadId);
          res.writeHead(204);
          res.end();
          return;
        }

        if (method === 'PUT') {
          const copySourceRaw = req.headers['x-amz-copy-source'];
          if (typeof copySourceRaw === 'string') {
            const decoded = decodeURIComponent(copySourceRaw.replace(/^\/+/, ''));
            const firstSlash = decoded.indexOf('/');
            if (firstSlash < 0) {
              sendS3Error(res, 400, 'InvalidArgument', 'Malformed x-amz-copy-source');
              return;
            }
            const srcBucket = decoded.slice(0, firstSlash);
            const srcKey = decoded.slice(firstSlash + 1);
            const srcObj = buckets.get(srcBucket)?.get(srcKey);
            if (!srcObj) {
              sendS3Error(res, 404, 'NoSuchKey', 'Source key does not exist');
              return;
            }
            const etag = nextEtag('copy');
            const now = new Date();
            bucketMap.set(objectKey, {
              body: Buffer.from(srcObj.body),
              contentType: srcObj.contentType,
              etag,
              lastModified: now,
              tags: srcObj.tags.map((t) => ({ ...t })),
            });
            sendXml(
              res,
              200,
              `<?xml version="1.0" encoding="UTF-8"?><CopyObjectResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><LastModified>${now.toISOString()}</LastModified><ETag>"${xmlEscape(etag)}"</ETag></CopyObjectResult>`,
            );
            return;
          }

          const ct =
            typeof req.headers['content-type'] === 'string'
              ? req.headers['content-type']
              : 'application/octet-stream';
          const etag = nextEtag('put');
          bucketMap.set(objectKey, {
            body,
            contentType: ct,
            etag,
            lastModified: new Date(),
            tags: [],
          });
          res.writeHead(200, { ETag: `"${etag}"` });
          res.end();
          return;
        }

        if (method === 'DELETE') {
          bucketMap.delete(objectKey);
          res.writeHead(204);
          res.end();
          return;
        }

        const obj = bucketMap.get(objectKey);
        if (!obj) {
          sendS3Error(res, 404, 'NoSuchKey', `Key ${objectKey} does not exist`);
          return;
        }

        if (method === 'HEAD') {
          res.writeHead(200, {
            'Content-Length': String(obj.body.length),
            'Content-Type': obj.contentType,
            ETag: `"${obj.etag}"`,
            'Last-Modified': obj.lastModified.toUTCString(),
            'Accept-Ranges': 'bytes',
          });
          res.end();
          return;
        }

        if (method === 'GET') {
          const rangeHeader =
            typeof req.headers.range === 'string' ? req.headers.range : undefined;
          if (rangeHeader) {
            const parsedRange = parseByteRange(rangeHeader, obj.body.length);
            if (!parsedRange) {
              res.writeHead(416, { 'Content-Range': `bytes */${obj.body.length}` });
              res.end();
              return;
            }
            const [start, end] = parsedRange;
            const slice = obj.body.subarray(start, end + 1);
            res.writeHead(206, {
              'Content-Length': String(slice.length),
              'Content-Range': `bytes ${start}-${end}/${obj.body.length}`,
              'Accept-Ranges': 'bytes',
              'Content-Type': obj.contentType,
              ETag: `"${obj.etag}"`,
              'Last-Modified': obj.lastModified.toUTCString(),
            });
            res.end(slice);
            return;
          }

          res.writeHead(200, {
            'Content-Length': String(obj.body.length),
            'Accept-Ranges': 'bytes',
            'Content-Type': obj.contentType,
            ETag: `"${obj.etag}"`,
            'Last-Modified': obj.lastModified.toUTCString(),
          });
          res.end(obj.body);
          return;
        }
      }

      // Bucket-level endpoints
      if (method === 'HEAD') {
        res.writeHead(200);
        res.end();
        return;
      }

      if (method === 'POST' && query.has('delete')) {
        const keysToDelete = parseDeleteKeys(body.toString('utf8'));
        const deletedXml = keysToDelete
          .map((k) => {
            bucketMap.delete(k);
            return `<Deleted><Key>${xmlEscape(k)}</Key></Deleted>`;
          })
          .join('');
        sendXml(
          res,
          200,
          `<?xml version="1.0" encoding="UTF-8"?><DeleteResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">${deletedXml}</DeleteResult>`,
        );
        return;
      }

      if (method === 'GET') {
        if (query.has('policy')) {
          sendS3Error(res, 404, 'NoSuchBucketPolicy', 'The bucket policy does not exist');
          return;
        }
        if (query.has('acl')) {
          sendS3Error(res, 501, 'NotImplemented', 'ACL unsupported');
          return;
        }
        if (query.has('location')) {
          sendXml(
            res,
            200,
            '<?xml version="1.0" encoding="UTF-8"?><LocationConstraint xmlns="http://s3.amazonaws.com/doc/2006-03-01/">us-east-1</LocationConstraint>',
          );
          return;
        }
        if (query.has('versioning')) {
          sendXml(
            res,
            200,
            '<?xml version="1.0" encoding="UTF-8"?><VersioningConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/"/>',
          );
          return;
        }
        if (query.has('cors')) {
          sendS3Error(res, 404, 'NoSuchCORSConfiguration', 'The CORS configuration does not exist');
          return;
        }
        if (query.has('uploads')) {
          sendXml(
            res,
            200,
            `<?xml version="1.0" encoding="UTF-8"?><ListMultipartUploadsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Bucket>${xmlEscape(bucketName)}</Bucket><IsTruncated>false</IsTruncated></ListMultipartUploadsResult>`,
          );
          return;
        }

        // ListObjectsV2
        const prefix = query.get('prefix') ?? '';
        const delimiter = query.get('delimiter') ?? '';
        const maxKeysRaw = Number(query.get('max-keys') ?? '1000');
        const maxKeys = Number.isFinite(maxKeysRaw) && maxKeysRaw > 0 ? maxKeysRaw : 1000;
        const offsetRaw = Number(query.get('continuation-token') ?? '0');
        const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? offsetRaw : 0;

        const matching = [...bucketMap.entries()]
          .filter(([k]) => k.startsWith(prefix))
          .sort((a, b) => a[0].localeCompare(b[0]));

        const contentsAll: Array<{ key: string; obj: MockObject }> = [];
        const commonPrefixesSet = new Set<string>();

        for (const [k, obj] of matching) {
          if (delimiter) {
            const rel = k.slice(prefix.length);
            const delimIdx = rel.indexOf(delimiter);
            if (delimIdx >= 0) {
              commonPrefixesSet.add(prefix + rel.slice(0, delimIdx + delimiter.length));
              continue;
            }
          }
          contentsAll.push({ key: k, obj });
        }

        const sliced = contentsAll.slice(offset, offset + maxKeys);
        const isTruncated = offset + maxKeys < contentsAll.length;
        const nextToken = isTruncated ? String(offset + maxKeys) : '';

        const contentsXml = sliced
          .map(
            ({ key, obj }) =>
              `<Contents><Key>${xmlEscape(key)}</Key><LastModified>${obj.lastModified.toISOString()}</LastModified><ETag>"${xmlEscape(obj.etag)}"</ETag><Size>${obj.body.length}</Size><StorageClass>STANDARD</StorageClass></Contents>`,
          )
          .join('');

        const prefixesXml =
          offset === 0
            ? [...commonPrefixesSet]
                .sort()
                .map((cp) => `<CommonPrefixes><Prefix>${xmlEscape(cp)}</Prefix></CommonPrefixes>`)
                .join('')
            : '';

        sendXml(
          res,
          200,
          `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>${xmlEscape(bucketName)}</Name><Prefix>${xmlEscape(prefix)}</Prefix>${delimiter ? `<Delimiter>${xmlEscape(delimiter)}</Delimiter>` : ''}<KeyCount>${sliced.length}</KeyCount><MaxKeys>${maxKeys}</MaxKeys><IsTruncated>${isTruncated ? 'true' : 'false'}</IsTruncated>${isTruncated ? `<NextContinuationToken>${nextToken}</NextContinuationToken>` : ''}${contentsXml}${prefixesXml}</ListBucketResult>`,
        );
        return;
      }

      sendS3Error(res, 405, 'MethodNotAllowed', `Unsupported ${method}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sendS3Error(res, 500, 'InternalError', msg);
    }
  });

  const port = await getFreePort();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
  });

  return {
    port,
    endpoint: `http://127.0.0.1:${port}`,
    buckets,
    putObject,
    close: async () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      }),
  };
}
