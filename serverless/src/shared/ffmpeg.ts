import { spawn } from 'child_process';

const MAX_ERROR_LENGTH = 2000;

/** Runs a program without a shell and returns its output. */
function run(command: string, args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args);
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', data => { stdout += data; });
        child.stderr.on('data', data => { stderr = (stderr + data).slice(-MAX_ERROR_LENGTH); });
        child.on('error', reject);
        child.on('close', code => {
            if (code === 0) resolve(stdout);
            else reject(new Error(`${command} failed with code ${code}: ${stderr}`));
        });
    });
}

export async function getVideoDimensions(videoPath: string): Promise<{ width: number; height: number }> {
    const output = await run('ffprobe', [
        '-v', 'error',
        '-select_streams', 'v:0',
        '-show_entries', 'stream=width,height',
        '-of', 'json',
        videoPath,
    ]);
    const stream = JSON.parse(output).streams?.[0];
    if (!stream?.width || !stream?.height) throw new Error('Could not determine video dimensions');
    return { width: stream.width, height: stream.height };
}

/** Puts the overlay in the center of the video, keeps the audio and writes an MP4 file. */
export async function overlayVideo(inputPath: string, overlayPath: string, outputPath: string): Promise<void> {
    await run('ffmpeg', [
        '-i', inputPath,
        '-y',
        '-i', overlayPath,
        '-filter_complex', '[0:v][1:v]overlay=(W-w)/2:(H-h)/2',
        '-map', '0:a?',
        '-c:a', 'copy',
        '-c:v', 'libx264',
        '-crf', '23',
        '-preset', 'veryfast',
        '-movflags', '+faststart',
        outputPath,
    ]);
}
