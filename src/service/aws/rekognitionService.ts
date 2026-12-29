import AWS from 'aws-sdk';
import ffmpeg from 'fluent-ffmpeg';
import path from 'path';
import fs from 'fs';
import os from 'os';

// Detect environment and set appropriate FFmpeg paths
// Vercel/AWS Lambda has FFmpeg pre-installed at /opt/bin/
// For local development, use npm packages
const isVercel = !!process.env.VERCEL || !!process.env.AWS_LAMBDA_FUNCTION_NAME;

let ffmpegBinaryPath: string;
let ffprobeBinaryPath: string;

if (isVercel) {
  // Production: Use Vercel's built-in FFmpeg binaries
  ffmpegBinaryPath = '/opt/bin/ffmpeg';
  ffprobeBinaryPath = '/opt/bin/ffprobe';
  console.log('[FFmpeg] Using Vercel/Lambda built-in binaries');
} else {
  // Local development: Use npm packages
  const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg');
  const ffprobeInstaller = require('@ffprobe-installer/ffprobe');
  ffmpegBinaryPath = ffmpegInstaller.path;
  ffprobeBinaryPath = ffprobeInstaller.path;
  console.log('[FFmpeg] Using npm package binaries for local development');
}

// Set ffmpeg paths
ffmpeg.setFfmpegPath(ffmpegBinaryPath);
ffmpeg.setFfprobePath(ffprobeBinaryPath);

console.log(`[FFmpeg] FFmpeg path: ${ffmpegBinaryPath}`);
console.log(`[FFmpeg] FFprobe path: ${ffprobeBinaryPath}`);

// Initialize AWS Rekognition
const rekognition = new AWS.Rekognition({
  accessKeyId: process.env.AWS__ACCESS__KEY,
  secretAccessKey: process.env.AWS__SECRET__KEY,
  region: process.env.REGION || 'us-west-2',
});


/**
 * Get image description using AWS Rekognition
 * Detects labels, text, and other features in the image
 */
export async function getImageDescription(imageBuffer: Buffer): Promise<string> {
  try {
    // Validate image buffer
    if (!imageBuffer || imageBuffer.length === 0) {
      throw new Error('Invalid or empty image buffer');
    }

    console.log(`[AWS Rekognition] Processing image, size: ${imageBuffer.length} bytes`);

    const imageParams = {
      Image: {
        Bytes: imageBuffer,
      },
    };

    // Detect labels with more details (objects, scenes, activities, concepts, etc.)
    const labelsParams = {
      ...imageParams,
      MaxLabels: 30,
      MinConfidence: 75, // Higher confidence for better accuracy
      Features: ['GENERAL_LABELS', 'IMAGE_PROPERTIES']
    };

    const labelsResponse = await rekognition.detectLabels(labelsParams).promise();
    const labels = labelsResponse.Labels || [];
    console.log(`[AWS Rekognition] Detected ${labels.length} labels`);

    // Detect text in the image
    const textResponse = await rekognition.detectText(imageParams).promise();
    const textDetections = textResponse.TextDetections || [];

    // Build accurate and detailed description
    let description = '';

    if (labels.length > 0) {
      // Separate labels by type
      const objects: any[] = [];
      const people: any[] = [];
      const activities: any[] = [];
      const scenes: any[] = [];
      const other: any[] = [];

      labels.forEach(label => {
        const name = label.Name || '';
        const confidence = label.Confidence || 0;
        const instances = label.Instances?.length || 0;
        const boundingBoxes = label.Instances?.map(inst => inst.BoundingBox) || [];

        // Categorize labels more accurately
        if (name.match(/Person|People|Human|Man|Woman|Child|Baby|Boy|Girl|Adult|Teen/i)) {
          people.push({ name, confidence, instances, boundingBoxes });
        } else if (label.Parents?.some(p => p.Name === 'Vehicle' || p.Name === 'Transportation')) {
          objects.push({ name, confidence, instances, boundingBoxes, category: 'Vehicle' });
        } else if (label.Parents?.some(p => p.Name === 'Animal' || p.Name === 'Pet')) {
          objects.push({ name, confidence, instances, boundingBoxes, category: 'Animal' });
        } else if (label.Parents?.some(p => p.Name === 'Plant' || p.Name === 'Flora')) {
          objects.push({ name, confidence, instances, boundingBoxes, category: 'Plant' });
        } else if (label.Parents?.some(p => p.Name === 'Food' || p.Name === 'Beverage')) {
          objects.push({ name, confidence, instances, boundingBoxes, category: 'Food/Drink' });
        } else if (label.Parents?.some(p => p.Name === 'Furniture')) {
          objects.push({ name, confidence, instances, boundingBoxes, category: 'Furniture' });
        } else if (label.Parents?.some(p => p.Name === 'Electronics' || p.Name === 'Device')) {
          objects.push({ name, confidence, instances, boundingBoxes, category: 'Electronics' });
        } else if (name.match(/Walking|Running|Sitting|Standing|Playing|Eating|Drinking|Jumping|Dancing|Swimming/i)) {
          activities.push({ name, confidence });
        } else if (name.match(/Indoor|Outdoor|Room|Building|Street|Beach|Forest|Mountain|Sky|Nature|Urban|City/i)) {
          scenes.push({ name, confidence });
        } else if (instances > 0) {
          // Actual objects with detected instances
          objects.push({ name, confidence, instances, boundingBoxes });
        } else if (label.Parents?.length === 0 && confidence > 85) {
          // High confidence root-level labels (likely main objects)
          objects.push({ name, confidence, instances: 0 });
        } else {
          other.push({ name, confidence });
        }
      });

      // Build comprehensive description
      description = '📸 **Image Analysis:**\n\n';

      // Create a quick summary first
      const summaryParts: string[] = [];
      if (scenes.length > 0) summaryParts.push(scenes[0].name.toLowerCase());
      if (people.length > 0) {
        const totalPeople = people.reduce((sum, p) => sum + (p.instances || 1), 0);
        summaryParts.push(`${totalPeople} ${totalPeople === 1 ? 'person' : 'people'}`);
      }
      if (objects.length > 0) {
        const topObjects = objects.slice(0, 3).map(o => o.name.toLowerCase());
        summaryParts.push(...topObjects);
      }

      if (summaryParts.length > 0) {
        description += `**Quick Summary:** This image shows ${summaryParts.slice(0, 5).join(', ')}.\n\n`;
      }

      // Describe the scene/environment
      if (scenes.length > 0) {
        const topScene = scenes[0];
        description += `**Scene Type:** ${topScene.name} (${topScene.confidence.toFixed(1)}% confidence)\n\n`;
      }

      // Describe people if present
      if (people.length > 0) {
        description += `**People Detected:**\n`;
        people.slice(0, 3).forEach(p => {
          description += `  • ${p.name}`;
          if (p.instances > 0) {
            description += ` (${p.instances} ${p.instances === 1 ? 'person' : 'people'})`;
          }
          description += ` - ${p.confidence.toFixed(1)}% confident\n`;
        });
        description += '\n';
      }

      // Describe objects with detailed information
      if (objects.length > 0) {
        description += `**Objects Found:**\n`;

        // Sort by confidence and instances
        objects.sort((a, b) => {
          if (a.instances !== b.instances) {
            return b.instances - a.instances; // More instances first
          }
          return b.confidence - a.confidence; // Higher confidence first
        });

        objects.slice(0, 15).forEach(obj => {
          description += `  • **${obj.name}**`;

          if (obj.instances > 0) {
            description += ` - ${obj.instances} ${obj.instances === 1 ? 'item' : 'items'} detected`;
          }

          if (obj.category) {
            description += ` (${obj.category})`;
          }

          description += `\n    Accuracy: ${obj.confidence.toFixed(1)}%`;

          // Add position information if bounding boxes are available
          if (obj.boundingBoxes && obj.boundingBoxes.length > 0) {
            const positions: string[] = [];
            obj.boundingBoxes.forEach((box: any) => {
              if (box.Left !== undefined) {
                const left = box.Left * 100;
                const top = box.Top * 100;
                let position = '';

                // Determine horizontal position
                if (left < 33) position = 'left';
                else if (left < 66) position = 'center';
                else position = 'right';

                // Determine vertical position
                if (top < 33) position = 'top-' + position;
                else if (top < 66) position = 'middle-' + position;
                else position = 'bottom-' + position;

                positions.push(position);
              }
            });

            if (positions.length > 0) {
              const uniquePositions = [...new Set(positions)];
              description += `, Location: ${uniquePositions.join(', ')}`;
            }
          }

          description += '\n';
        });
        description += '\n';
      }

      // Describe activities
      if (activities.length > 0) {
        description += `**Activities/Actions:**\n`;
        activities.slice(0, 3).forEach(a => {
          description += `  • ${a.name} - ${a.confidence.toFixed(1)}% confident\n`;
        });
        description += '\n';
      }

      // Add other relevant details
      if (other.length > 0) {
        const topOther = other.slice(0, 5).map(o => o.name);
        description += `**Additional Details:** ${topOther.join(', ')}\n\n`;
      }

      // Overall confidence
      const avgConfidence = labels.slice(0, 5).reduce((sum, l) => sum + (l.Confidence || 0), 0) / Math.min(5, labels.length);
      description += `**Overall Accuracy:** ${avgConfidence.toFixed(1)}% confident in this analysis\n`;

    } else {
      description = 'I could not identify clear objects in this image. The image might be too dark, blurry, or abstract.\n';
    }

    // Add text if detected
    const detectedText = textDetections
      .filter(text => text.Type === 'LINE' && text.DetectedText)
      .map(text => text.DetectedText)
      .slice(0, 10);

    if (detectedText.length > 0) {
      description += `\n**Text Found in Image:**\n`;
      detectedText.forEach(text => {
        description += `  • "${text}"\n`;
      });
    }

    return description || 'I analyzed the image but could not generate a detailed description.';
  } catch (error: any) {
    console.error('[AWS Rekognition Error]', error);

    // Provide more specific error messages
    if (error.code === 'InvalidImageFormatException') {
      throw new Error('Invalid image format. Please upload a valid image file (JPEG, PNG, etc.)');
    } else if (error.code === 'ImageTooLargeException') {
      throw new Error('Image is too large. Please upload an image smaller than 5MB');
    } else if (error.code === 'InvalidS3ObjectException') {
      throw new Error('Invalid image data. Please try uploading a different image');
    } else if (error.code === 'AccessDeniedException') {
      throw new Error('AWS access denied. Please check your credentials');
    } else {
      throw new Error(`Image analysis failed: ${error.message || 'Unknown error'}`);
    }
  }
}

/**
 * Get detailed image analysis including labels, text, and moderation
 */
export async function getDetailedImageAnalysis(imageBuffer: Buffer): Promise<{
  labels: AWS.Rekognition.Label[];
  text: AWS.Rekognition.TextDetection[];
  moderation?: AWS.Rekognition.ModerationLabel[];
  description: string;
}> {
  try {
    const imageParams = {
      Image: {
        Bytes: imageBuffer,
      },
    };

    // Detect labels
    const labelsResponse = await rekognition.detectLabels({
      ...imageParams,
      MaxLabels: 20,
      MinConfidence: 70,
    }).promise();

    // Detect text
    const textResponse = await rekognition.detectText(imageParams).promise();

    // Optional: Detect moderation labels (inappropriate content)
    let moderationLabels: AWS.Rekognition.ModerationLabel[] = [];
    try {
      const moderationResponse = await rekognition.detectModerationLabels({
        ...imageParams,
        MinConfidence: 60,
      }).promise();
      moderationLabels = moderationResponse.ModerationLabels || [];
    } catch (error) {
      console.warn('[Moderation detection skipped]', error);
    }

    // Generate description
    const description = await getImageDescription(imageBuffer);

    return {
      labels: labelsResponse.Labels || [],
      text: textResponse.TextDetections || [],
      moderation: moderationLabels,
      description,
    };
  } catch (error: any) {
    console.error('[AWS Rekognition Detailed Analysis Error]', error);
    throw new Error(`Failed to perform detailed image analysis: ${error.message}`);
  }
}

/**
 * Analyze image from URL
 */
export async function analyzeImageFromUrl(imageUrl: string): Promise<string> {
  try {
    const axios = require('axios');
    const response = await axios.get(imageUrl, { responseType: 'arraybuffer' });
    const imageBuffer = Buffer.from(response.data, 'binary');
    return await getImageDescription(imageBuffer);
  } catch (error: any) {
    console.error('[Image URL Analysis Error]', error);
    throw new Error(`Failed to analyze image from URL: ${error.message}`);
  }
}

/**
 * Get video description using AWS Rekognition Video
 * Analyzes video content frame by frame and provides comprehensive description
 */
export async function getVideoDescription(videoBuffer: Buffer): Promise<string> {
  console.log('\n========================================');
  console.log('🎬 [AWS REKOGNITION VIDEO] Starting video analysis...');
  console.log('========================================');

  try {
    // Validate video buffer
    if (!videoBuffer || videoBuffer.length === 0) {
      console.error('❌ [Video Analysis] Invalid or empty video buffer');
      throw new Error('Invalid or empty video buffer');
    }

    const videoSizeMB = (videoBuffer.length / (1024 * 1024)).toFixed(2);
    console.log(`📊 [Video Analysis] Video buffer size: ${videoBuffer.length} bytes (${videoSizeMB} MB)`);
    console.log(`📊 [Video Analysis] Buffer type: ${typeof videoBuffer}`);
    console.log(`📊 [Video Analysis] Is Buffer: ${Buffer.isBuffer(videoBuffer)}`);

    // Detect video format
    const format = detectVideoFormat(videoBuffer);
    console.log(`📹 [Video Analysis] Detected format: ${format}`);

    // For video analysis, we need to use S3 bucket as Rekognition Video doesn't support direct buffer
    // However, for chatbot use case, we'll analyze first frame + sample frames from the video

    // Extract first frame and analyze it as an image
    // Note: For full video analysis, you would need to:
    // 1. Upload video to S3
    // 2. Start Rekognition Video job
    // 3. Poll for completion
    // 4. Retrieve results

    console.log('🔄 [Video Analysis] Analyzing video frames...');

    // For now, we'll analyze video as a series of frames
    const description = await analyzeVideoFrames(videoBuffer);

    console.log('✅ [Video Analysis] Video analysis completed successfully');
    console.log(`📝 [Video Analysis] Description length: ${description.length} characters`);
    console.log('========================================\n');

    return description;

  } catch (error: any) {
    console.error('\n❌ ========================================');
    console.error('❌ [AWS Rekognition Video Error] Analysis failed');
    console.error('❌ ========================================');
    console.error('Error details:', error);
    console.error('Error message:', error.message);
    console.error('Error code:', error.code);
    console.error('Error stack:', error.stack);
    console.error('========================================\n');

    if (error.code === 'InvalidVideoFormatException') {
      throw new Error('Invalid video format. Please upload a valid video file (MP4, MOV, etc.)');
    } else if (error.code === 'VideoTooLargeException') {
      throw new Error('Video is too large. Please upload a video smaller than 300MB');
    } else {
      throw new Error(`Video analysis failed: ${error.message || 'Unknown error'}`);
    }
  }
}

/**
 * Analyze video frames to generate description
 * Automatically extracts first frame and analyzes it with AWS Rekognition
 */
async function analyzeVideoFrames(videoBuffer: Buffer): Promise<string> {
  console.log('  📊 [analyzeVideoFrames] Starting automatic frame extraction and analysis...');

  try {
    // Get video metadata
    const videoSizeMB = (videoBuffer.length / (1024 * 1024)).toFixed(2);
    console.log(`  📏 [analyzeVideoFrames] Video size: ${videoSizeMB} MB`);

    // Detect video format
    const videoFormat = detectVideoFormat(videoBuffer);
    console.log(`  🎞️ [analyzeVideoFrames] Video format: ${videoFormat}`);

    // Extract first frame from video
    console.log('  🎬 [analyzeVideoFrames] Extracting first frame from video...');
    const frameBuffer = await extractFirstFrame(videoBuffer);
    console.log(`  ✅ [analyzeVideoFrames] Frame extracted successfully, size: ${frameBuffer.length} bytes`);

    // Analyze the extracted frame with AWS Rekognition
    console.log('  🔍 [analyzeVideoFrames] Analyzing frame with AWS Rekognition...');
    const frameAnalysis = await getImageDescription(frameBuffer);
    console.log('  ✅ [analyzeVideoFrames] Frame analysis completed');

    // Parse and clean the frame analysis
    const cleanedAnalysis = cleanImageAnalysisForVideo(frameAnalysis);

    // Build comprehensive video description
    let description = '🎬 **Video Analysis:**\n\n';

    description += `**Video Details:**\n`;
    description += `  • **File Size:** ${videoSizeMB} MB\n`;
    description += `  • **Format:** ${videoFormat}\n`;
    description += `  • **Status:** Successfully analyzed\n\n`;

    description += cleanedAnalysis;

    console.log('  ✅ [analyzeVideoFrames] Description built successfully');
    console.log('  📄 [analyzeVideoFrames] Description length:', description.length);

    return description;
  } catch (error: any) {
    console.error('  ❌ [analyzeVideoFrames] Frame analysis error:', error);
    console.error('  ❌ Error message:', error.message);
    console.error('  ❌ Error stack:', error.stack);
    throw new Error(`Failed to analyze video: ${error.message}`);
  }
}

/**
 * Clean image analysis output for video display
 * Removes unnecessary headers and formatting
 */
function cleanImageAnalysisForVideo(imageAnalysis: string): string {
  console.log('  🧹 [cleanImageAnalysisForVideo] Cleaning image analysis output...');

  let cleaned = imageAnalysis;

  // Remove "📸 Image Analysis:" header
  cleaned = cleaned.replace(/📸\s*\*\*Image Analysis:\*\*\s*\n\n/g, '');
  cleaned = cleaned.replace(/📸 Image Analysis:\n\n/g, '');

  // Remove "Content Analysis (First Frame):" if present
  cleaned = cleaned.replace(/\*\*Content Analysis \(First Frame\):\*\*\s*\n\n/g, '');

  // Remove "Overall Accuracy:" section
  cleaned = cleaned.replace(/\*\*Overall Accuracy:\*\*[^\n]*\n\n/g, '');
  cleaned = cleaned.replace(/Overall Accuracy:[^\n]*\n\n/g, '');

  // Remove note about first frame analysis
  cleaned = cleaned.replace(/\*\*💡 Note:\*\*[^\n]*\n/g, '');

  console.log('  ✅ [cleanImageAnalysisForVideo] Cleaning completed');

  return cleaned.trim();
}

/**
 * Extract first frame from video buffer using ffmpeg
 */
async function extractFirstFrame(videoBuffer: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    console.log('    🎥 [extractFirstFrame] Creating temporary files...');

    // Create temporary files
    const tempDir = os.tmpdir();
    const tempVideoPath = path.join(tempDir, `video_${Date.now()}.mp4`);
    const tempFramePath = path.join(tempDir, `frame_${Date.now()}.jpg`);

    console.log(`    📁 [extractFirstFrame] Temp video: ${tempVideoPath}`);
    console.log(`    📁 [extractFirstFrame] Temp frame: ${tempFramePath}`);

    try {
      // Write video buffer to temp file
      fs.writeFileSync(tempVideoPath, videoBuffer);
      console.log('    ✅ [extractFirstFrame] Video written to temp file');

      // Extract first frame using ffmpeg
      ffmpeg(tempVideoPath)
        .screenshots({
          timestamps: ['00:00:01'], // Extract frame at 1 second
          filename: path.basename(tempFramePath),
          folder: path.dirname(tempFramePath),
          size: '1920x1080'
        })
        .on('end', () => {
          console.log('    ✅ [extractFirstFrame] Frame extraction completed');

          // Read the extracted frame
          const frameBuffer = fs.readFileSync(tempFramePath);
          console.log(`    ✅ [extractFirstFrame] Frame buffer size: ${frameBuffer.length} bytes`);

          // Cleanup temp files
          try {
            fs.unlinkSync(tempVideoPath);
            fs.unlinkSync(tempFramePath);
            console.log('    🗑️ [extractFirstFrame] Temp files cleaned up');
          } catch (cleanupError) {
            console.warn('    ⚠️ [extractFirstFrame] Failed to cleanup temp files:', cleanupError);
          }

          resolve(frameBuffer);
        })
        .on('error', (err: any) => {
          console.error('    ❌ [extractFirstFrame] FFmpeg error:', err);

          // Cleanup on error
          try {
            if (fs.existsSync(tempVideoPath)) fs.unlinkSync(tempVideoPath);
            if (fs.existsSync(tempFramePath)) fs.unlinkSync(tempFramePath);
          } catch (cleanupError) {
            console.warn('    ⚠️ [extractFirstFrame] Failed to cleanup temp files:', cleanupError);
          }

          reject(new Error(`Failed to extract frame: ${err.message}`));
        });
    } catch (error: any) {
      console.error('    ❌ [extractFirstFrame] Error:', error);

      // Cleanup on error
      try {
        if (fs.existsSync(tempVideoPath)) fs.unlinkSync(tempVideoPath);
        if (fs.existsSync(tempFramePath)) fs.unlinkSync(tempFramePath);
      } catch (cleanupError) {
        console.warn('    ⚠️ [extractFirstFrame] Failed to cleanup temp files:', cleanupError);
      }

      reject(error);
    }
  });
}

/**
 * Detect video format from buffer header
 */
function detectVideoFormat(buffer: Buffer): string {
  console.log('  🔍 [detectVideoFormat] Detecting video format from buffer...');
  console.log(`  📦 [detectVideoFormat] Buffer length: ${buffer.length} bytes`);

  // Check file signature (magic bytes)
  if (buffer.length < 12) {
    console.log('  ⚠️ [detectVideoFormat] Buffer too small (< 12 bytes), returning Unknown');
    return 'Unknown';
  }

  // Log first 12 bytes for debugging
  const headerHex = buffer.slice(0, 12).toString('hex');
  const headerString = buffer.slice(0, 12).toString('binary');
  console.log(`  🔢 [detectVideoFormat] Header (hex): ${headerHex}`);
  console.log(`  🔤 [detectVideoFormat] Header (string): ${headerString.replace(/[^\x20-\x7E]/g, '.')}`);

  // MP4/MOV (ftyp signature)
  const ftypCheck = buffer.slice(4, 8).toString();
  console.log(`  🔍 [detectVideoFormat] Checking ftyp signature: "${ftypCheck}"`);

  if (ftypCheck === 'ftyp') {
    const brand = buffer.slice(8, 12).toString();
    console.log(`  ✅ [detectVideoFormat] Found ftyp! Brand: "${brand}"`);

    if (brand.includes('mp4')) {
      console.log('  🎬 [detectVideoFormat] Format detected: MP4');
      return 'MP4';
    }
    if (brand.includes('qt') || brand.includes('mov')) {
      console.log('  🎬 [detectVideoFormat] Format detected: QuickTime MOV');
      return 'QuickTime MOV';
    }
    if (brand.includes('isom')) {
      console.log('  🎬 [detectVideoFormat] Format detected: MP4 (isom)');
      return 'MP4';
    }
    console.log('  🎬 [detectVideoFormat] Format detected: MP4/MOV (generic)');
    return 'MP4/MOV';
  }

  // AVI (RIFF signature)
  const riffCheck = buffer.slice(0, 4).toString();
  const aviCheck = buffer.slice(8, 12).toString();
  console.log(`  🔍 [detectVideoFormat] Checking RIFF: "${riffCheck}", AVI: "${aviCheck}"`);

  if (riffCheck === 'RIFF' && aviCheck === 'AVI ') {
    console.log('  🎬 [detectVideoFormat] Format detected: AVI');
    return 'AVI';
  }

  // WebM (EBML signature)
  if (buffer[0] === 0x1A && buffer[1] === 0x45 && buffer[2] === 0xDF && buffer[3] === 0xA3) {
    console.log('  🎬 [detectVideoFormat] Format detected: WebM');
    return 'WebM';
  }

  // MKV (EBML signature)
  const mkvCheck = buffer.slice(0, 4).toString('hex');
  console.log(`  🔍 [detectVideoFormat] Checking MKV signature: ${mkvCheck}`);

  if (mkvCheck === '1a45dfa3') {
    console.log('  🎬 [detectVideoFormat] Format detected: Matroska (MKV)');
    return 'Matroska (MKV)';
  }

  console.log('  ⚠️ [detectVideoFormat] Format unknown, using generic "Video File"');
  return 'Video File';
}

/**
 * Analyze video from URL
 */
export async function analyzeVideoFromUrl(videoUrl: string): Promise<string> {
  console.log('\n🌐 [Video URL Analysis] Starting video download from URL...');
  console.log(`🔗 [Video URL Analysis] URL: ${videoUrl}`);

  try {
    const axios = require('axios');

    console.log('⬇️ [Video URL Analysis] Downloading video...');

    const response = await axios.get(videoUrl, {
      responseType: 'arraybuffer',
      maxContentLength: 300 * 1024 * 1024, // 300MB max
      timeout: 60000 // 60 seconds timeout
    });

    console.log(`✅ [Video URL Analysis] Video downloaded successfully`);
    console.log(`📊 [Video URL Analysis] Response size: ${response.data.byteLength} bytes`);

    const videoBuffer = Buffer.from(response.data, 'binary');
    console.log(`📦 [Video URL Analysis] Buffer created, size: ${videoBuffer.length} bytes`);

    return await getVideoDescription(videoBuffer);
  } catch (error: any) {
    console.error('\n❌ [Video URL Analysis Error]', error);
    console.error('Error details:', {
      message: error.message,
      code: error.code,
      status: error.response?.status
    });

    if (error.code === 'ECONNABORTED') {
      throw new Error('Video download timed out. Please try a smaller video or direct upload.');
    } else if (error.response?.status === 404) {
      throw new Error('Video not found at the provided URL.');
    } else {
      throw new Error(`Failed to analyze video from URL: ${error.message}`);
    }
  }
}

/**
 * Start video analysis job with S3 (for production use)
 * This requires the video to be uploaded to S3 first
 */
export async function startVideoAnalysisJob(s3Bucket: string, s3Key: string): Promise<string> {
  try {
    const params = {
      Video: {
        S3Object: {
          Bucket: s3Bucket,
          Name: s3Key,
        },
      },
      NotificationChannel: undefined, // Optional: SNS topic for notifications
    };

    const response = await rekognition.startLabelDetection(params).promise();
    console.log('[AWS Rekognition] Video analysis job started:', response.JobId);

    return response.JobId || '';
  } catch (error: any) {
    console.error('[Video Analysis Job Start Error]', error);
    throw new Error(`Failed to start video analysis job: ${error.message}`);
  }
}

/**
 * Get video analysis results
 */
export async function getVideoAnalysisResults(jobId: string): Promise<any> {
  try {
    let nextToken: string | undefined = undefined;
    const allLabels: any[] = [];

    do {
      const params: any = {
        JobId: jobId,
        MaxResults: 100,
      };

      if (nextToken) {
        params.NextToken = nextToken;
      }

      const response = await rekognition.getLabelDetection(params).promise();

      if (response.Labels) {
        allLabels.push(...response.Labels);
      }

      nextToken = response.NextToken;

      // Check job status
      if (response.JobStatus === 'FAILED') {
        throw new Error('Video analysis job failed');
      } else if (response.JobStatus === 'IN_PROGRESS') {
        // Job still running
        await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds
      }

    } while (nextToken);

    return {
      labels: allLabels,
      jobId,
    };
  } catch (error: any) {
    console.error('[Video Analysis Results Error]', error);
    throw new Error(`Failed to get video analysis results: ${error.message}`);
  }
}

export default {
  getImageDescription,
  getDetailedImageAnalysis,
  analyzeImageFromUrl,
  getVideoDescription,
  analyzeVideoFromUrl,
  startVideoAnalysisJob,
  getVideoAnalysisResults,
};
