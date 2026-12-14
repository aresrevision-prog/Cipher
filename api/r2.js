// Cipher video storage on Cloudflare R2 (free egress).
// Returns a presigned PUT URL so the browser uploads straight to R2
// (bypasses Vercel's 4.5MB function body limit — needed for big videos).
// Set these in Vercel env: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
// R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL (the bucket's public base URL).
// Until they're set, the endpoint reports {configured:false} and the app
// falls back to Supabase storage automatically.
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !R2_PUBLIC_URL) {
    res.status(200).json({ configured: false });
    return;
  }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (_) { body = {}; } }
  const { action, key, contentType } = body || {};
  if (!key || typeof key !== 'string' || key.length > 300 || key.includes('..')) {
    res.status(400).json({ error: 'bad key' }); return;
  }
  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY }
  });
  try {
    if (action === 'delete') {
      await s3.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: key }));
      res.status(200).json({ ok: true });
      return;
    }
    const cmd = new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, ContentType: contentType || 'application/octet-stream' });
    const uploadUrl = await getSignedUrl(s3, cmd, { expiresIn: 600 });
    const publicUrl = R2_PUBLIC_URL.replace(/\/$/, '') + '/' + key;
    res.status(200).json({ configured: true, uploadUrl, publicUrl });
  } catch (e) {
    res.status(500).json({ error: String((e && e.message) || e) });
  }
};
