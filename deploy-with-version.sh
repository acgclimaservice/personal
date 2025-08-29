#!/bin/bash

echo "🔄 Updating version and deploying..."

# Update version (default: patch increment)
node update-version.js $1

# Deploy to Firebase
echo "🌐 Deploying to Firebase..."
firebase deploy --only hosting

if [ $? -eq 0 ]; then
    echo "✅ Deployment completed!"
    echo "🔗 App available at: https://personal-2685e.web.app/"
else
    echo "❌ Deployment failed!"
fi