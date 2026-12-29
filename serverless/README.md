# Watermark Lambda functions

Two AWS Lambda functions that watermark media uploaded to the `artworks/` prefix of the S3 bucket:

- `watermarkImage` for images, using sharp
- `watermarkVideo` for videos, using FFmpeg. The result is always MP4.

The result goes to `watermarked/<original key>`, and its URL is saved on the artwork. A file that cannot be watermarked is never published. The function fails instead, and Lambda retries it.

## Structure

```
src/
  handlers/             One entry point per function
  shared/
    process-uploads.ts  Reads S3 events, skips finished files, uploads, reports failures
    watermark.ts        Applies the logo
    ffmpeg.ts           Runs ffprobe and ffmpeg
    s3-utils.ts         S3 access
    database.ts         Saves the URL on the artwork
    config.ts           Settings and file types
tests/
```

## Setup

Node.js 20 or later. Sharp and FFmpeg come from the Lambda layers in `serverless.yml`.

```bash
npm ci
npm test
```

Set these in `.env` before deploying:

| Variable | Purpose |
| --- | --- |
| `BUCKET_NAME` | Bucket with the uploads |
| `WATERMARK_BUCKET` | Bucket for the results. Usually the same. |
| `WATERMARK_PREFIX` | Default `watermarked/` |
| `WATERMARK_LOGO_KEY` | Key of the logo, default `assets/logo.png`. It must exist. |
| `REGION` | Default `us-west-2` |
| `MONGODB_URI` | Database of the API |

## Deploy

```bash
npm run deploy        # dev
npm run deploy:prod
```
