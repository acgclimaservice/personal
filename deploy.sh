#!/bin/bash

# Firebase deploy script for unified-inbox

echo "🚀 Starting Firebase deployment..."

# Check if Firebase CLI is installed
if ! command -v firebase &> /dev/null; then
    echo "❌ Firebase CLI is not installed. Please install with: npm install -g firebase-tools"
    exit 1
fi

# Check if logged in to Firebase
echo "🔐 Checking Firebase authentication..."
if ! firebase projects:list &> /dev/null; then
    echo "🔓 Please login to Firebase first:"
    firebase login
fi

# Build frontend if needed (optional step since we're serving static files)
echo "📦 Preparing frontend files..."

# Deploy to Firebase Hosting
echo "🌐 Deploying to Firebase Hosting..."
firebase deploy --only hosting

echo "✅ Deployment completed!"
echo "🔗 Your app is available at: https://personal-2685e.web.app/"