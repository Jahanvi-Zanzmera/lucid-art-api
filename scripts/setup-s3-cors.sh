#!/bin/bash

# S3 CORS Configuration Setup Script
# This script helps you configure CORS for your S3 bucket

echo "=========================================="
echo "S3 CORS Configuration Setup"
echo "=========================================="
echo ""

# Check if AWS CLI is installed
if ! command -v aws &> /dev/null; then
    echo "❌ AWS CLI is not installed."
    echo "Please install it from: https://aws.amazon.com/cli/"
    exit 1
fi

# Get bucket name
read -p "Enter your S3 bucket name: " BUCKET_NAME

if [ -z "$BUCKET_NAME" ]; then
    echo "❌ Bucket name cannot be empty"
    exit 1
fi

# Get frontend domain
read -p "Enter your frontend domain (e.g., https://yourdomain.com): " FRONTEND_DOMAIN

if [ -z "$FRONTEND_DOMAIN" ]; then
    echo "⚠️  No frontend domain provided. Using wildcard (*) for development only."
    FRONTEND_DOMAIN="*"
fi

# Create CORS config
CORS_CONFIG=$(cat <<EOF
[
    {
        "AllowedHeaders": ["*"],
        "AllowedMethods": ["GET", "PUT", "POST", "HEAD", "DELETE"],
        "AllowedOrigins": [
            "$FRONTEND_DOMAIN",
            "http://localhost:3000",
            "http://localhost:3001",
            "http://127.0.0.1:3000"
        ],
        "ExposeHeaders": [
            "ETag",
            "x-amz-server-side-encryption",
            "x-amz-request-id",
            "x-amz-id-2"
        ],
        "MaxAgeSeconds": 3000
    }
]
EOF
)

# Save to temp file
TEMP_FILE=$(mktemp)
echo "$CORS_CONFIG" > "$TEMP_FILE"

echo ""
echo "Applying CORS configuration to bucket: $BUCKET_NAME"
echo ""

# Apply CORS configuration
if aws s3api put-bucket-cors --bucket "$BUCKET_NAME" --cors-configuration "file://$TEMP_FILE"; then
    echo ""
    echo "✅ CORS configuration applied successfully!"
    echo ""
    echo "Verifying configuration..."
    aws s3api get-bucket-cors --bucket "$BUCKET_NAME"
    echo ""
    echo "✅ Setup complete!"
else
    echo ""
    echo "❌ Failed to apply CORS configuration"
    echo "Please check:"
    echo "  1. AWS credentials are configured"
    echo "  2. You have permissions to modify bucket CORS"
    echo "  3. Bucket name is correct"
    exit 1
fi

# Cleanup
rm "$TEMP_FILE"

