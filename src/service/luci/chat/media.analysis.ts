import { getImageDescription, analyzeImageFromUrl, getVideoDescription, analyzeVideoFromUrl } from "../../aws/rekognitionService";

export async function analyzeImageIfPresent(
  imageUrl?: string,
  imageBase64?: string
): Promise<string | null> {
  try {
    if (imageUrl) {
      const description = await analyzeImageFromUrl(imageUrl);
      return description;
    } else if (imageBase64) {
      // Remove data URL prefix if present (e.g., "data:image/jpeg;base64,")
      let base64Data = imageBase64;
      if (imageBase64.includes(',')) {
        const parts = imageBase64.split(',');
        base64Data = parts[1];
      }

      // Analyze image from base64
      const imageBuffer = Buffer.from(base64Data, 'base64');

      const description = await getImageDescription(imageBuffer);
      return description;
    }
    return null;
  } catch (error: any) {
    console.error('[Image Analysis Error]', error);
    throw new Error(error.message || 'Unknown error during image analysis');
  }
}

// ============================================================================
// VIDEO ANALYSIS HELPER
// ============================================================================
export async function analyzeVideoIfPresent(
  videoUrl?: string,
  videoBase64?: string
): Promise<string | null> {
  try {
    if (videoUrl) {
      const description = await analyzeVideoFromUrl(videoUrl);
      return description;
    } else if (videoBase64) {
      // Remove data URL prefix if present (e.g., "data:video/mp4;base64,")
      let base64Data = videoBase64;
      if (videoBase64.includes(',')) {
        const parts = videoBase64.split(',');
        base64Data = parts[1];
      }

      // Analyze video from base64
      const videoBuffer = Buffer.from(base64Data, 'base64');

      const description = await getVideoDescription(videoBuffer);
      return description;
    }
    return null;
  } catch (error: any) {
    console.error('[Video Analysis Error]', error);
    throw new Error(error.message || 'Unknown error during video analysis');
  }
}
