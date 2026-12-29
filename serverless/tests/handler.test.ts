import { S3Event } from 'aws-lambda';
import { watermarkImage } from '../src/handler';
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';

// Mock the AWS SDK
jest.mock('@aws-sdk/client-s3', () => {
    const mockSend = jest.fn();
    return {
        S3Client: jest.fn().mockImplementation(() => ({
            send: mockSend,
        })),
        GetObjectCommand: jest.fn(),
        PutObjectCommand: jest.fn(),
    };
});

// Mock sharp
jest.mock('sharp', () => {
    return jest.fn().mockImplementation(() => ({
        metadata: jest.fn().mockResolvedValue({ width: 1000, height: 800 }),
        composite: jest.fn().mockReturnThis(),
        toBuffer: jest.fn().mockResolvedValue(Buffer.from('mock-watermarked-image')),
        resize: jest.fn().mockReturnThis(),
        ensureAlpha: jest.fn().mockReturnThis(),
    }));
});

describe('Watermark Lambda Function', () => {
    const mockS3Client = S3Client as jest.MockedClass<typeof S3Client>;
    const mockSend = mockS3Client.mock.instances[0]?.send as jest.Mock;

    beforeEach(() => {
        jest.clearAllMocks();

        // Mock environment variables
        process.env.BUCKET_NAME = 'test-bucket';
        process.env.WATERMARK_BUCKET = 'test-bucket';
        process.env.WATERMARK_PREFIX = 'watermarked/';
        process.env.WATERMARK_LOGO_KEY = 'assets/watermark/logo.png';

        // Setup mock response for GetObjectCommand
        mockSend.mockImplementation((command) => {
            if (command instanceof GetObjectCommand) {
                const mockBody = {
                    [Symbol.asyncIterator]: async function* () {
                        yield Buffer.from('mock-image-data');
                    },
                };
                return Promise.resolve({ Body: mockBody });
            }
            if (command instanceof PutObjectCommand) {
                return Promise.resolve({});
            }
            return Promise.resolve({});
        });
    });

    it('should process an S3 event and watermark the image', async () => {
        // Create a mock S3 event
        const mockEvent: S3Event = {
            Records: [
                {
                    eventVersion: '2.1',
                    eventSource: 'aws:s3',
                    awsRegion: 'us-west-2',
                    eventTime: '2023-06-15T00:00:00.000Z',
                    eventName: 'ObjectCreated:Put',
                    userIdentity: {
                        principalId: 'EXAMPLE',
                    },
                    requestParameters: {
                        sourceIPAddress: '127.0.0.1',
                    },
                    responseElements: {
                        'x-amz-request-id': 'EXAMPLE123456789',
                        'x-amz-id-2': 'EXAMPLE123/abcdefghijklmno',
                    },
                    s3: {
                        s3SchemaVersion: '1.0',
                        configurationId: 'testConfigRule',
                        bucket: {
                            name: 'test-bucket',
                            ownerIdentity: {
                                principalId: 'EXAMPLE',
                            },
                            arn: 'arn:aws:s3:::test-bucket',
                        },
                        object: {
                            key: 'test-image.jpg',
                            size: 1024,
                            eTag: 'abcdef123456789',
                            sequencer: '0A1B2C3D4E5F678901',
                            contentType: 'image/jpeg',
                        },
                    },
                },
            ],
        };

        // Call the handler
        await watermarkImage(mockEvent, {} as any, () => { });

        // Verify S3 client was called correctly
        expect(mockS3Client).toHaveBeenCalled();

        // Verify GetObjectCommand was called for both source image and watermark logo
        expect(GetObjectCommand).toHaveBeenCalledTimes(2);
        expect(GetObjectCommand).toHaveBeenCalledWith({
            Bucket: 'test-bucket',
            Key: 'test-image.jpg',
        });
        expect(GetObjectCommand).toHaveBeenCalledWith({
            Bucket: 'test-bucket',
            Key: 'assets/watermark/logo.png',
        });

        // Verify sharp was called to process the image
        expect(sharp).toHaveBeenCalledTimes(2);

        // Verify PutObjectCommand was called to upload the watermarked image
        expect(PutObjectCommand).toHaveBeenCalledWith(expect.objectContaining({
            Bucket: 'test-bucket',
            Key: 'watermarked/test-image.jpg',
            ContentType: 'image/jpeg',
        }));
    });

    it('should skip processing for already watermarked images', async () => {
        // Create a mock S3 event with a watermarked image
        const mockEvent: S3Event = {
            Records: [
                {
                    eventVersion: '2.1',
                    eventSource: 'aws:s3',
                    awsRegion: 'us-west-2',
                    eventTime: '2023-06-15T00:00:00.000Z',
                    eventName: 'ObjectCreated:Put',
                    userIdentity: {
                        principalId: 'EXAMPLE',
                    },
                    requestParameters: {
                        sourceIPAddress: '127.0.0.1',
                    },
                    responseElements: {
                        'x-amz-request-id': 'EXAMPLE123456789',
                        'x-amz-id-2': 'EXAMPLE123/abcdefghijklmno',
                    },
                    s3: {
                        s3SchemaVersion: '1.0',
                        configurationId: 'testConfigRule',
                        bucket: {
                            name: 'test-bucket',
                            ownerIdentity: {
                                principalId: 'EXAMPLE',
                            },
                            arn: 'arn:aws:s3:::test-bucket',
                        },
                        object: {
                            key: 'watermarked/test-image.jpg',
                            size: 1024,
                            eTag: 'abcdef123456789',
                            sequencer: '0A1B2C3D4E5F678901',
                            contentType: 'image/jpeg',
                        },
                    },
                },
            ],
        };

        // Call the handler
        await watermarkImage(mockEvent, {} as any, () => { });

        // Verify GetObjectCommand was not called
        expect(GetObjectCommand).not.toHaveBeenCalled();

        // Verify PutObjectCommand was not called
        expect(PutObjectCommand).not.toHaveBeenCalled();
    });
});
