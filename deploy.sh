#!/bin/bash
set -e

echo "🚀 Starting Blueberry Brigade Deployment Pipeline..."

# Run vulnerability audit for IT compliance
echo "🔒 Running npm security audit..."
npm audit --production || true

# Build Next.js application
echo "📦 Building production bundle..."
npm run build

# Build Docker container image
echo "🐳 Building Docker container..."
docker build -t blueberry-usna:latest .

echo "✅ Blueberry deployment package is built and ready for USNA IT server deployment!"