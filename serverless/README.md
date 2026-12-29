# Lucid Art Watermark Lambda Functions

This serverless project contains AWS Lambda functions that add AI-resistant watermarks to images and videos uploaded to the Lucid Art platform.

## Overview

The watermarking system uses **two separate Lambda functions** optimized for different media types:

1. **Image Watermarking Lambda** - Fast, lightweight processing for images
2. **Video Watermarking Lambda** - Heavy-duty processing for videos with FFmpeg

Both functions are triggered when media files are uploaded to the S3 bucket's `artworks/` prefix, ensuring only artwork files get watermarked (not profile pictures or other uploads).

### Supported Formats

**Images:** `.jpg`, `.jpeg`, `.png`, `.webp`, `.bmp`, `.tiff`, `.tif`, `.ico`, `.svg`, `.heic`, `.heif`, `.avif`, `.jfif`

**Videos:** `.mp4`, `.mov`, `.avi`, `.mkv`, `.webm`, `.flv`, `.wmv`, `.m4v`, `.3gp`, `.ogv`

## Project Structure

```
serverless/
├── src/
│   ├── handlers/
│   │   ├── image-watermark.ts    # Image Lambda handler
│   │   └── video-watermark.ts    # Video Lambda handler
│   └── shared/
│       ├── s3-utils.ts            # Shared S3 utilities
│       └── config.ts              # Shared configuration
├── assets/
│   └── logo.png                   # Watermark logo
├── serverless.yml                 # Serverless Framework configuration
├── deploy.mjs                     # Custom deployment script
├── package.json                   # Project dependencies
└── tsconfig.json                  # TypeScript configuration
```

## Prerequisites

- Node.js 18.x or later
- AWS CLI configured with appropriate credentials
- Serverless Framework CLI
- **Lambda Layers:**
  - **Sharp Layer** (for image processing) - Already configured: `arn:aws:lambda:us-west-2:147845229256:layer:sharp-layer:2`
  - **FFmpeg Layer** (for video processing) - Using AWS community layer: `arn:aws:lambda:us-west-2:145266761615:layer:ffmpeg:4`
  
  Note: The FFmpeg layer is automatically attached to the video Lambda function. No manual setup required.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Place your watermark logo at `assets/logo.png`

3. Set the required environment variables:

   ```bash
   export BUCKET_NAME=your-s3-bucket-name
   export WATERMARK_BUCKET=your-watermark-bucket-name  # Optional, defaults to BUCKET_NAME
   export WATERMARK_PREFIX=watermarked/  # Optional, defaults to 'watermarked/'
   export WATERMARK_LOGO_KEY=assets/watermark/logo.png  # Optional
   export REGION=us-west-2  # Optional, defaults to 'us-west-2'
   ```

4. Upload the watermark logo to S3:
   ```bash
   npm run upload-logo
   ```

## Deployment

### Development Environment

```bash
npm run deploy
```

### Production Environment

```bash
npm run deploy:prod
```

## Testing

After deployment, you can test the watermarking system by:

1. Uploading an image to the S3 bucket
2. Checking the S3 bucket for a watermarked version in the `watermarked/` prefix
