# Watermark System Documentation

## Overview

The Lucid Art watermarking system applies AI-resistant watermarks to images uploaded to the platform. The system uses a serverless AWS Lambda function that is triggered automatically when images are uploaded to S3, ensuring watermarks are applied efficiently without delaying the user experience.

## Architecture

The watermarking system consists of the following components:

1. **Serverless Lambda Function**: Triggered by S3 ObjectCreated events, processes images to add watermarks
2. **S3 Service Integration**: Handles checking for and updating watermarked image information
3. **Artwork Model**: Stores references to both original and watermarked versions of assets
4. **API Integration**: Updates the createArtwork controller to work with watermarked images

## Workflow

1. When a user uploads an image through the createArtwork API:

   - The original image is uploaded to S3
   - The artwork is created in the database with references to the original image
   - The system prepares the watermarked version metadata (key and null URL)
   - The S3 event triggers the Lambda function

2. The Lambda function:

   - Detects the new image upload
   - Downloads the original image and watermark logo
   - Applies the watermark with AI-resistant techniques
   - Uploads the watermarked version to the specified location

3. Subsequent API requests:
   - Check for and include watermarked URLs when available
   - A utility script can be run to update watermarked URLs for existing artworks

## Implementation Details

### Serverless Lambda Function

The Lambda function is defined in the `backend/serverless` directory and deployed using the Serverless Framework. Key features:

- Processes images in parallel for better performance
- Uses Sharp for efficient image manipulation
- Applies watermarks with 50% opacity in the center of images
- Sizes watermarks to 30% of the smaller image dimension
- Maintains full path structure when creating watermarked images
- Stores watermarked images in the `watermarked/` prefix followed by the original path

### S3 Service Integration

The `s3Service.ts` file provides utilities for working with watermarked images:

- `checkAndUpdateWatermarkedImage`: Checks if a watermarked version exists and updates asset metadata
- `checkAndUpdateWatermarkedImages`: Processes multiple assets in batches
- `updateWatermarkedUrls`: Updates URLs for assets that have watermarked keys but no URLs

### API Integration

The `createArtworkController` has been updated to:

- Upload original images to S3
- Prepare assets for watermarking by setting expected watermarked keys
- Attempt to update watermarked URLs immediately if available
- Return both original and watermarked URLs in the API response

## Deployment

The watermarking Lambda function is deployed using the Serverless Framework:

```bash
# Install dependencies
npm run serverless:install

# Deploy to development
npm run serverless:deploy

# Deploy to production
npm run serverless:deploy:prod
```

## Maintenance

To update watermarked URLs for existing artworks:

```bash
npm run update:watermarks
```

## Performance Considerations

- The Lambda function is optimized for parallel processing
- Watermarking happens asynchronously, so it doesn't delay the user experience
- The system uses batched operations to avoid overwhelming S3 with too many concurrent requests
- Sharp image processing is configured for optimal performance with large images

## Monitoring

The Lambda function logs to CloudWatch for monitoring and debugging:

- Processing start/end events
- Successful watermarking operations
- Any errors that occur during processing

## Security

- The Lambda function uses IAM roles with least privilege
- S3 bucket policies restrict access to authorized users
- All watermarked images inherit the security settings of their original images
